import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { StudentBST, compareIds, normalizeStudentId } from '../server/bst.ts';
import { SEED_STUDENTS, generateDeterministicEmail } from '../server/seedData.ts';
import {
  RISK_WEIGHTS,
  buildCohortAnalytics,
  computeBaselineRisk,
  computeDescriptiveStats,
  inspectStudentId,
  validateAcademicBounds,
} from '../server/analytics.ts';
import {
  COLLEGE_METADATA,
  SEM3_TIMETABLE,
  canUserEditCourse,
  getAssignedCourseCodes,
} from '../src/lib/timetable.ts';
import type { MarkRecord, StudentSummary } from '../src/types/index.ts';

function makeStudent(overrides: Partial<StudentSummary> & { id: number; rollNo: string }): StudentSummary {
  return {
    name: `Student ${overrides.rollNo}`,
    dob: '2005-05-01',
    gender: 'Male',
    email: `${overrides.rollNo.toLowerCase()}@university.edu`,
    phone: '+1 (415) 555-0100',
    departmentId: 1,
    departmentCode: 'CSE',
    departmentName: 'Computer Science & Engineering',
    batch: '2025-2029',
    currentSemester: 3,
    photoUrl: null,
    address: null,
    cgpa: 8.0,
    avgAttendance: 90,
    backlogCount: 0,
    overallStatus: 'Pass',
    highestGrade: 'A+',
    coursesCompleted: 4,
    ...overrides,
  };
}

function makeMark(overrides: Partial<MarkRecord> & { studentId: number; courseCode: string; total: number }): MarkRecord {
  const internal = Math.min(40, Math.round(overrides.total * 0.4));
  const external = Math.min(60, overrides.total - internal);
  const status: 'Pass' | 'Fail' = overrides.total < 40 || external < 21 ? 'Fail' : 'Pass';
  return {
    id: Math.floor(Math.random() * 100000),
    courseId: 1,
    courseName: `Course ${overrides.courseCode}`,
    credits: 4,
    semester: 3,
    internal,
    external,
    grade: status === 'Fail' ? 'F' : 'A',
    gradePoint: status === 'Fail' ? 0 : 8,
    status,
    ...overrides,
  };
}

describe('ID normalization & hygiene checks', () => {
  it('normalizes whitespace and casing consistently', () => {
    assert.equal(normalizeStudentId('  25ic 041 '), '25IC041');
    assert.equal(compareIds('25IC041', '25IC042'), -1);
    assert.equal(compareIds('25IC043', '25IC042'), 1);
    assert.equal(compareIds('25IC042', '25IC042'), 0);

    const check = inspectStudentId(' 25ic 041 ');
    assert.equal(check.normalized, '25IC041');
    assert.equal(check.wasNormalized, true);
    assert.equal(check.valid, true);
  });

  it('rejects empty or invalid IDs', () => {
    assert.equal(inspectStudentId('   ').valid, false);
    assert.equal(inspectStudentId('25IC@041!').valid, false);
  });

  it('validates CGPA, marks, and attendance numeric bounds', () => {
    assert.equal(validateAcademicBounds({ cgpa: 8.5, internal: 32, external: 48, classesAttended: 40, classesTotal: 50 }).length, 0);
    assert.ok(validateAcademicBounds({ cgpa: 10.5 }).length > 0);
    assert.ok(validateAcademicBounds({ internal: 45 }).length > 0);
    assert.ok(validateAcademicBounds({ external: -1 }).length > 0);
    assert.ok(validateAcademicBounds({ classesAttended: 51, classesTotal: 50 }).length > 0);
    assert.ok(validateAcademicBounds({ classesAttended: 0, classesTotal: 0 }).length > 0);
  });
});

describe('StudentBST operations & telemetry', () => {
  it('inserts, rejects duplicate normalized IDs, and searches with exact telemetry', () => {
    const bst = new StudentBST<string>();
    const r1 = bst.insert('25IC042', 'Kabir');
    const r2 = bst.insert('25IC041', 'Riya');
    const r3 = bst.insert('25IC043', 'Devika');
    const dup = bst.insert(' 25ic 042 ', 'Duplicate');

    assert.equal(r1.inserted, true);
    assert.equal(r2.inserted, true);
    assert.equal(r3.inserted, true);
    assert.equal(dup.inserted, false);
    assert.equal(dup.duplicate, true);
    assert.equal(bst.size, 3);

    const hit = bst.search('25ic 043');
    assert.equal(hit.found, true);
    assert.equal(hit.record, 'Devika');
    assert.equal(hit.comparisons, 2);
    assert.equal(hit.hops, 1);
    assert.deepEqual(hit.visitedKeys, ['25IC042', '25IC043']);

    const miss = bst.search('25IC099');
    assert.equal(miss.found, false);
    assert.equal(miss.comparisons, 2);
    assert.deepEqual(bst.inOrderKeys(), ['25IC041', '25IC042', '25IC043']);
  });

  it('deletes leaf, one-child, and two-children nodes via inorder successor', () => {
    const bst = new StudentBST<string>();
    // Shape:
    //       M
    //      / \
    //     E   T
    //    / \   \
    //   C   G   Z
    for (const key of ['M', 'E', 'T', 'C', 'G', 'Z']) {
      bst.insert(key, key);
    }

    // 1. Leaf delete: C
    const leaf = bst.delete('C');
    assert.equal(leaf.deleted, true);
    assert.equal(leaf.caseType, 'leaf');
    assert.deepEqual(bst.inOrderKeys(), ['E', 'G', 'M', 'T', 'Z']);

    // 2. One-child delete: T (only right child Z)
    const oneChild = bst.delete('T');
    assert.equal(oneChild.deleted, true);
    assert.equal(oneChild.caseType, 'one-child');
    assert.equal(oneChild.replacedByKey, 'Z');
    assert.deepEqual(bst.inOrderKeys(), ['E', 'G', 'M', 'Z']);

    // 3. Two-children delete: M (left=E, right=Z -> inorder successor is Z)
    const twoChild = bst.delete('M');
    assert.equal(twoChild.deleted, true);
    assert.equal(twoChild.caseType, 'two-children');
    assert.equal(twoChild.replacedByKey, 'Z');
    assert.deepEqual(bst.inOrderKeys(), ['E', 'G', 'Z']);

    // 4. Not-found delete
    const miss = bst.delete('UNKNOWN');
    assert.equal(miss.deleted, false);
    assert.equal(miss.caseType, 'not-found');
  });

  it('flags right-skew when inserting sequential IDs 25IC041..25IC043', () => {
    const bst = new StudentBST<string>();
    bst.insert('25IC041', 'A');
    bst.insert('25IC042', 'B');
    bst.insert('25IC043', 'C');

    const telemetry = bst.getTelemetry();
    assert.equal(telemetry.nodeCount, 3);
    assert.equal(telemetry.height, 3);
    assert.equal(telemetry.idealHeight, 2);
    assert.equal(telemetry.rootBalanceFactor, -2);
    assert.equal(telemetry.sequentialRunMax, 3);
    assert.equal(telemetry.isSkewed, true);
    assert.ok(telemetry.skewWarning);
  });

  it('returns safe telemetry on empty BST', () => {
    const bst = new StudentBST<string>();
    const t = bst.getTelemetry();
    assert.equal(t.nodeCount, 0);
    assert.equal(t.height, 0);
    assert.equal(t.rootKey, null);
    assert.equal(t.isSkewed, false);
  });
});

describe('Cohort EDA, outliers & baseline risk math', () => {
  it('handles n=0 and n=1 edge cases safely', () => {
    const empty = computeDescriptiveStats([]);
    assert.equal(empty.n, 0);
    assert.equal(empty.mean, 0);
    assert.equal(empty.stdDev, 0);

    const single = computeDescriptiveStats([7.5]);
    assert.equal(single.n, 1);
    assert.equal(single.mean, 7.5);
    assert.equal(single.median, 7.5);
    assert.equal(single.stdDev, 0);
    assert.equal(single.iqr, 0);
  });

  it('computes mean, median, stdDev, Q1, Q3, IQR, and Tukey fences accurately', () => {
    const stats = computeDescriptiveStats([10, 20, 30, 40, 50]);
    assert.equal(stats.n, 5);
    assert.equal(stats.mean, 30);
    assert.equal(stats.median, 30);
    assert.equal(stats.stdDev, 15.81);
    assert.equal(stats.populationStdDev, 14.14);
    assert.equal(stats.q1, 20);
    assert.equal(stats.q3, 40);
    assert.equal(stats.iqr, 20);
    assert.equal(stats.lowerFence, -10);
    assert.equal(stats.upperFence, 70);
  });

  it('computes baseline risk score with weights summing to 1.0', () => {
    const sumWeights =
      RISK_WEIGHTS.cgpaDeficit +
      RISK_WEIGHTS.attendanceShortfall +
      RISK_WEIGHTS.activeBacklogs;
    assert.equal(Math.round(sumWeights * 100) / 100, 1);

    const low = computeBaselineRisk({ cgpa: 9.2, avgAttendance: 94, backlogCount: 0 });
    assert.equal(low.level, 'Low');
    assert.equal(low.score, 0);

    const high = computeBaselineRisk({ cgpa: 3.0, avgAttendance: 50, backlogCount: 3 });
    assert.equal(high.level, 'High');
    assert.equal(high.score, 100);
  });

  it('flags extreme outlier via z-score & IQR and detects duplicate IDs in hygiene audit', () => {
    const cohort: StudentSummary[] = [
      makeStudent({ id: 1, rollNo: '25IC001', cgpa: 8.1, avgAttendance: 90 }),
      makeStudent({ id: 2, rollNo: '25IC002', cgpa: 8.3, avgAttendance: 91 }),
      makeStudent({ id: 3, rollNo: '25IC003', cgpa: 8.2, avgAttendance: 92 }),
      makeStudent({ id: 4, rollNo: '25IC004', cgpa: 8.4, avgAttendance: 89 }),
      makeStudent({ id: 5, rollNo: '25IC005', cgpa: 8.0, avgAttendance: 90 }),
      makeStudent({ id: 6, rollNo: '25IC043', cgpa: 3.5, avgAttendance: 52, backlogCount: 2, overallStatus: 'Fail' }),
      makeStudent({ id: 7, rollNo: '25ic 001', cgpa: 8.0, avgAttendance: 88 }),
    ];

    const marks = new Map<number, MarkRecord[]>();
    cohort.forEach((s) => {
      marks.set(s.id, [
        makeMark({ studentId: s.id, courseCode: 'CS301', total: s.id === 6 ? 35 : 82 }),
      ]);
    });

    const report = buildCohortAnalytics(cohort, marks);
    assert.equal(report.cohortSize, 7);
    assert.equal(report.subjectDistributions.length, 1);
    assert.equal(report.subjectDistributions[0].n, 7);

    const target = report.outlierRiskEntries.find((e) => e.rollNo === '25IC043');
    assert.ok(target);
    assert.equal(target.isOutlier, true);
    assert.equal(target.riskLevel, 'High');
    assert.ok(target.outlierFlags.length >= 2);

    // Hygiene audit should detect both the unnormalized ID and duplicate normalized ID 25IC001
    assert.ok(report.hygieneSummary.normalizedIdCount >= 1);
    assert.ok(
      report.hygieneSummary.issues.some((i) =>
        i.message.toLowerCase().includes('duplicate normalized')
      )
    );
  });
});

describe('IOT Semester III cohort & BST gap handling', () => {
  it('seeds exactly 45 students with unique deterministic Gmail addresses', () => {
    assert.equal(SEED_STUDENTS.length, 45);
    const emailSet = new Set(SEED_STUDENTS.map((s) => s.email));
    assert.equal(emailSet.size, 45);

    const vedanth = SEED_STUDENTS.find((s) => s.rollNo === '4MH25IC043');
    assert.ok(vedanth);
    assert.equal(vedanth.email, 'vedanthk@gmail.com');

    // Disambiguation helper test for identical base names
    const used = new Set<string>();
    const e1 = generateDeterministicEmail('LIKHITH D S', '4MH25IC019', used);
    const e2 = generateDeterministicEmail('LIKHITH D S', '4MH25IC020', used);
    assert.equal(e1, 'likhithds@gmail.com');
    assert.equal(e2, 'likhithds020@gmail.com');
  });

  it('builds BST with 45 IOT USNs and handles missing gaps cleanly', () => {
    const bst = new StudentBST<string>();
    for (const s of SEED_STUDENTS) {
      const res = bst.insert(s.rollNo, s.name);
      assert.equal(res.inserted, true);
      assert.equal(res.duplicate, false);
    }
    assert.equal(bst.size, 45);

    // Present USNs
    assert.equal(bst.search('4MH25IC001').found, true);
    assert.equal(bst.search('4mh25ic043').found, true);
    assert.equal(bst.search('4MH25IC048').found, true);

    // Missing USN gaps
    for (const gap of ['4MH25IC002', '4MH25IC005', '4MH25IC045']) {
      const miss = bst.search(gap);
      assert.equal(miss.found, false);
      assert.equal(miss.record, null);
      assert.ok(miss.comparisons >= 1);
    }

    const sorted = bst.inOrderKeys();
    assert.equal(sorted.length, 45);
    assert.equal(sorted[0], '4MH25IC001');
    assert.equal(sorted[44], '4MH25IC048');
  });
});

describe('Per-subject faculty authorization & official timetable', () => {
  it('allows admin to edit every subject and denies students & unknown faculty', () => {
    assert.equal(canUserEditCourse({ role: 'admin', email: 'admin@university.edu' }, 'M25BCS301'), true);
    assert.equal(canUserEditCourse({ role: 'admin', email: 'admin@university.edu' }, 'M25BCSL306'), true);
    assert.equal(canUserEditCourse({ role: 'student', email: 'vedanthk@gmail.com' }, 'M25BCS301'), false);
    assert.equal(canUserEditCourse({ role: 'faculty', email: 'randomteacher@gmail.com' }, 'M25BCS301'), false);
    assert.deepEqual(getAssignedCourseCodes('faculty', 'randomteacher@gmail.com'), []);
    assert.deepEqual(getAssignedCourseCodes('student', 'vedanthk@gmail.com'), []);
  });

  it('enforces exact Semester III faculty-to-subject edit mapping', () => {
    // Prof. HARSHITA L S -> OS only
    assert.deepEqual(getAssignedCourseCodes('faculty', 'harshitals@gmail.com'), ['M25BCS301']);
    assert.equal(canUserEditCourse({ role: 'faculty', email: 'harshitals@gmail.com' }, 'M25BCS301'), true);
    assert.equal(canUserEditCourse({ role: 'faculty', email: 'harshitals@gmail.com' }, 'M25BCS302'), false);
    assert.equal(canUserEditCourse({ role: 'faculty', email: 'harshitals@gmail.com' }, 'M25BCS304'), false);

    // Prof. KRUTHIK -> OOPS only
    assert.deepEqual(getAssignedCourseCodes('faculty', 'kruthik@gmail.com'), ['M25BCS302']);

    // Prof. SWATHI M S -> LDCO & UHV
    assert.deepEqual(getAssignedCourseCodes('faculty', 'swathims@gmail.com'), ['M25BCS303', 'M25BSCK309']);

    // Prof. SEEMA C K (both gmail & legacy faculty@university.edu alias) -> DSA & DS LAB
    assert.deepEqual(getAssignedCourseCodes('faculty', 'seemack@gmail.com'), ['M25BCS304', 'M25BCSL306']);
    assert.deepEqual(getAssignedCourseCodes('faculty', 'faculty@university.edu'), ['M25BCS304', 'M25BCSL306']);
    assert.equal(canUserEditCourse({ role: 'faculty', email: 'seemack@gmail.com' }, 'M25BCS308C'), false);

    // Dr. INDUMATHI R S -> MATHS only
    assert.deepEqual(getAssignedCourseCodes('faculty', 'indumathirs@gmail.com'), ['M25MATD305D']);

    // Ms. THEJASWINI N -> DS LAB & DF
    assert.deepEqual(getAssignedCourseCodes('faculty', 'thejaswinin@gmail.com'), ['M25BCSL306', 'M25BCS308C']);
    assert.equal(canUserEditCourse({ role: 'faculty', email: 'thejaswinin@gmail.com' }, 'M25BCSL306'), true);
    assert.equal(canUserEditCourse({ role: 'faculty', email: 'thejaswinin@gmail.com' }, 'M25BCS304'), false);

    // Prof. SUMANTH & Prof. CHETHAN N C -> DVP
    assert.deepEqual(getAssignedCourseCodes('faculty', 'sumanthsa@gmail.com'), ['M25BCS307A']);
    assert.deepEqual(getAssignedCourseCodes('faculty', 'chethannc@gmail.com'), ['M25BCS307A']);
  });

  it('has exact 8-column spans per day and MIT Mysore institutional metadata', () => {
    assert.equal(COLLEGE_METADATA.name, 'MAHARAJA INSTITUTE OF TECHNOLOGY MYSORE');
    assert.equal(SEM3_TIMETABLE.length, 5);
    for (const day of SEM3_TIMETABLE) {
      const totalSpan = day.entries.reduce((sum, e) => sum + (e.colSpan ?? 1), 0);
      assert.equal(totalSpan, 8, `${day.day} must span exactly 8 columns (6 sessions + 2 breaks)`);
    }
  });
});
