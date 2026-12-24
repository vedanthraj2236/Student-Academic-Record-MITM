import { asc, count, eq } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import { attendance, courses, departments, marks, students } from '../../src/db/schema.ts';
import { calculateGpa } from '../grades.ts';
import { sanitizePhotoUrl } from '../auth.ts';
import {
  StudentBST,
  normalizeStudentId,
  type BstDeleteResult,
  type BstInsertResult,
  type TreeTelemetry,
} from '../bst.ts';
import { buildCohortAnalytics } from '../analytics.ts';
import type {
  AttendanceRecord,
  CohortAnalytics,
  DashboardStats,
  MarkRecord,
  PaginatedStudents,
  SearchFilters,
  SearchSuggestion,
  SemesterSummary,
  StudentProfile,
  StudentSummary,
  TreeSearchTrace,
} from '../../src/types/index.ts';

const GRADE_RANK: Record<string, number> = {
  O: 7,
  'A+': 6,
  A: 5,
  'B+': 4,
  B: 3,
  C: 2,
  F: 1,
};

// In-memory BST index kept synchronized with Cloud SQL PostgreSQL.
// Insertion order follows database primary-key (id) creation order so sequential IDs
// inserted in sequence (e.g., 25IC041 -> 25IC042 -> 25IC043) visibly reflect true BST shape/skew.
let studentTree: StudentBST<StudentSummary> | null = null;
let cachedMarksByStudent: Map<number, MarkRecord[]> = new Map();
let cachedAttendanceByStudent: Map<number, AttendanceRecord[]> = new Map();

export function invalidateStudentTree(): void {
  studentTree = null;
}

async function loadDatasetFromDb(): Promise<{
  orderedByCreation: StudentSummary[];
  marksByStudent: Map<number, MarkRecord[]>;
  attendanceByStudent: Map<number, AttendanceRecord[]>;
}> {
  try {
    const studentRows = await db
      .select({
        id: students.id,
        rollNo: students.rollNo,
        name: students.name,
        dob: students.dob,
        gender: students.gender,
        email: students.email,
        phone: students.phone,
        departmentId: students.departmentId,
        departmentCode: departments.code,
        departmentName: departments.name,
        batch: students.batch,
        currentSemester: students.currentSemester,
        photoUrl: students.photoUrl,
        address: students.address,
      })
      .from(students)
      .innerJoin(departments, eq(departments.id, students.departmentId))
      .orderBy(asc(students.id));

    const markRows = await db
      .select({
        id: marks.id,
        studentId: marks.studentId,
        courseId: marks.courseId,
        courseCode: courses.code,
        courseName: courses.name,
        credits: courses.credits,
        semester: marks.semester,
        internal: marks.internal,
        external: marks.external,
        total: marks.total,
        grade: marks.grade,
        gradePoint: marks.gradePoint,
        status: marks.status,
      })
      .from(marks)
      .innerJoin(courses, eq(courses.id, marks.courseId))
      .orderBy(asc(marks.semester), asc(courses.code));

    const attRows = await db
      .select({
        id: attendance.id,
        studentId: attendance.studentId,
        courseId: attendance.courseId,
        courseCode: courses.code,
        courseName: courses.name,
        semester: courses.semester,
        classesAttended: attendance.classesAttended,
        classesTotal: attendance.classesTotal,
        percentage: attendance.percentage,
      })
      .from(attendance)
      .innerJoin(courses, eq(courses.id, attendance.courseId))
      .orderBy(asc(courses.semester), asc(courses.code));

    const marksByStudent = new Map<number, MarkRecord[]>();
    for (const r of markRows) {
      const sid = Number(r.studentId);
      const list = marksByStudent.get(sid) ?? [];
      list.push({
        id: Number(r.id),
        studentId: sid,
        courseId: Number(r.courseId),
        courseCode: r.courseCode,
        courseName: r.courseName,
        credits: Number(r.credits),
        semester: Number(r.semester),
        internal: Number(r.internal),
        external: Number(r.external),
        total: Number(r.total),
        grade: r.grade,
        gradePoint: Number(r.gradePoint),
        status: r.status,
      });
      marksByStudent.set(sid, list);
    }

    const attendanceByStudent = new Map<number, AttendanceRecord[]>();
    for (const r of attRows) {
      const sid = Number(r.studentId);
      const list = attendanceByStudent.get(sid) ?? [];
      list.push({
        id: Number(r.id),
        studentId: sid,
        courseId: Number(r.courseId),
        courseCode: r.courseCode,
        courseName: r.courseName,
        semester: Number(r.semester),
        classesAttended: Number(r.classesAttended),
        classesTotal: Number(r.classesTotal),
        percentage: Number(r.percentage),
      });
      attendanceByStudent.set(sid, list);
    }

    const orderedByCreation: StudentSummary[] = studentRows.map((s) => {
      const sid = Number(s.id);
      const studentMarks = marksByStudent.get(sid) ?? [];
      const att = attendanceByStudent.get(sid) ?? [];

      const cgpa = calculateGpa(
        studentMarks.map((m) => ({ credits: m.credits, gradePoint: m.gradePoint }))
      );
      const backlogCount = studentMarks.filter((m) => m.status === 'Fail').length;
      const avgAttendance =
        att.length > 0
          ? Math.round((att.reduce((sum, item) => sum + item.percentage, 0) / att.length) * 100) /
            100
          : 0;

      let highestGrade = '-';
      let bestRank = 0;
      for (const m of studentMarks) {
        const rank = GRADE_RANK[m.grade] ?? 0;
        if (rank > bestRank) {
          bestRank = rank;
          highestGrade = m.grade;
        }
      }

      return {
        id: sid,
        rollNo: s.rollNo,
        name: s.name,
        dob: s.dob,
        gender: s.gender,
        email: s.email,
        phone: s.phone,
        departmentId: Number(s.departmentId),
        departmentCode: s.departmentCode,
        departmentName: s.departmentName,
        batch: s.batch,
        currentSemester: Number(s.currentSemester),
        photoUrl: sanitizePhotoUrl(s.photoUrl),
        address: s.address,
        cgpa,
        avgAttendance,
        backlogCount,
        overallStatus: backlogCount > 0 ? 'Fail' : 'Pass',
        highestGrade,
        coursesCompleted: studentMarks.length,
      };
    });

    return { orderedByCreation, marksByStudent, attendanceByStudent };
  } catch (error) {
    console.error('Database query failed in loadDatasetFromDb:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

async function ensureStudentTree(): Promise<{
  tree: StudentBST<StudentSummary>;
  marksByStudent: Map<number, MarkRecord[]>;
  attendanceByStudent: Map<number, AttendanceRecord[]>;
}> {
  if (!studentTree) {
    const { orderedByCreation, marksByStudent, attendanceByStudent } = await loadDatasetFromDb();
    const tree = new StudentBST<StudentSummary>();
    for (const summary of orderedByCreation) {
      tree.insert(summary.rollNo, summary);
    }
    studentTree = tree;
    cachedMarksByStudent = marksByStudent;
    cachedAttendanceByStudent = attendanceByStudent;
  }
  return {
    tree: studentTree,
    marksByStudent: cachedMarksByStudent,
    attendanceByStudent: cachedAttendanceByStudent,
  };
}

/** Tests whether a search string looks like a student roll number / ID (e.g., 25IC041, CSE2023001). */
function looksLikeStudentId(raw: string): boolean {
  const normalized = normalizeStudentId(raw);
  return /^[A-Z0-9_-]{3,20}$/.test(normalized) && /\d/.test(normalized);
}

/** Traces an exact normalized ID lookup through the live BST. */
export async function traceStudentInBst(rawId: string): Promise<TreeSearchTrace> {
  const { tree } = await ensureStudentTree();
  const res = tree.search(rawId);
  const tel = tree.getTelemetry();
  return {
    found: res.found,
    normalizedKey: res.normalizedKey,
    comparisons: res.comparisons,
    hops: res.hops,
    path: res.path,
    visitedKeys: res.visitedKeys,
    treeHeight: res.treeHeight,
    nodeCount: res.nodeCount,
    studentId: res.record?.id ?? null,
    studentName: res.record?.name ?? null,
    isSkewed: tel.isSkewed,
    idealHeight: tel.idealHeight,
  };
}

/** Checks duplicate normalized ID directly through the BST structure before insert. */
export async function checkDuplicateIdInBst(rawId: string): Promise<boolean> {
  const { tree } = await ensureStudentTree();
  return tree.search(rawId).found;
}

/** Inserts a newly created student directly into the live BST (returns insert telemetry). */
export async function insertStudentIntoBst(summary: StudentSummary): Promise<BstInsertResult> {
  const { tree } = await ensureStudentTree();
  return tree.insert(summary.rollNo, summary);
}

/** Deletes a student directly from the live BST (returns leaf / 1-child / 2-child case telemetry). */
export async function deleteStudentFromBst(rawId: string): Promise<BstDeleteResult<StudentSummary>> {
  const { tree } = await ensureStudentTree();
  return tree.delete(rawId);
}

/** Returns live structural telemetry from the BST index. */
export async function getBstTelemetry(): Promise<TreeTelemetry> {
  const { tree } = await ensureStudentTree();
  return tree.getTelemetry();
}

async function applyFilters(
  filters: SearchFilters,
  onlyStudentId?: number
): Promise<{
  items: StudentSummary[];
  bstTrace: TreeSearchTrace | null;
}> {
  const { tree, marksByStudent } = await ensureStudentTree();

  // Sorted display by Roll No runs strictly through the BST's in-order traversal (not SQL ORDER BY / Array.sort)
  let baseList = tree.inOrder();
  if (onlyStudentId) {
    baseList = baseList.filter((s) => s.id === onlyStudentId);
  }

  const rawQ = (filters.q ?? '').trim();
  const q = rawQ.toLowerCase();
  let bstTrace: TreeSearchTrace | null = null;

  // When searching something shaped like a student ID, always run real BST lookup telemetry
  if (rawQ && looksLikeStudentId(rawQ) && !onlyStudentId) {
    const res = tree.search(rawQ);
    const tel = tree.getTelemetry();
    bstTrace = {
      found: res.found,
      normalizedKey: res.normalizedKey,
      comparisons: res.comparisons,
      hops: res.hops,
      path: res.path,
      visitedKeys: res.visitedKeys,
      treeHeight: res.treeHeight,
      nodeCount: res.nodeCount,
      studentId: res.record?.id ?? null,
      studentName: res.record?.name ?? null,
      isSkewed: tel.isSkewed,
      idealHeight: tel.idealHeight,
    };
  }

  const deptId = filters.departmentId ? Number(filters.departmentId) : null;
  const courseId = filters.courseId ? Number(filters.courseId) : null;
  const semester = filters.semester ? Number(filters.semester) : null;
  const batch = (filters.batch ?? '').trim();
  const minCgpa =
    filters.minCgpa !== undefined && filters.minCgpa !== '' ? Number(filters.minCgpa) : null;
  const maxCgpa =
    filters.maxCgpa !== undefined && filters.maxCgpa !== '' ? Number(filters.maxCgpa) : null;
  const minAtt =
    filters.minAttendance !== undefined && filters.minAttendance !== ''
      ? Number(filters.minAttendance)
      : null;
  const maxAtt =
    filters.maxAttendance !== undefined && filters.maxAttendance !== ''
      ? Number(filters.maxAttendance)
      : null;
  const status = (filters.status ?? '').trim();
  const grade = (filters.grade ?? '').trim().toUpperCase();

  let filtered = baseList.filter((student) => {
    const stMarks = marksByStudent.get(student.id) ?? [];

    if (q) {
      const normalizedQ = normalizeStudentId(rawQ);
      const courseMatch = stMarks.some(
        (m) => m.courseCode.toLowerCase().includes(q) || m.courseName.toLowerCase().includes(q)
      );
      const matchesText =
        student.name.toLowerCase().includes(q) ||
        student.rollNo.toLowerCase().includes(q) ||
        normalizeStudentId(student.rollNo).includes(normalizedQ) ||
        student.email.toLowerCase().includes(q) ||
        student.departmentName.toLowerCase().includes(q) ||
        student.departmentCode.toLowerCase().includes(q) ||
        student.batch.toLowerCase().includes(q) ||
        courseMatch;
      if (!matchesText) return false;
    }

    if (deptId && Number.isFinite(deptId) && student.departmentId !== deptId) return false;
    if (batch && student.batch !== batch) return false;
    if (semester && Number.isFinite(semester)) {
      const matchesSem =
        student.currentSemester === semester || stMarks.some((m) => m.semester === semester);
      if (!matchesSem) return false;
    }
    if (courseId && Number.isFinite(courseId)) {
      if (!stMarks.some((m) => m.courseId === courseId)) return false;
    }
    if (minCgpa !== null && Number.isFinite(minCgpa) && student.cgpa < minCgpa) return false;
    if (maxCgpa !== null && Number.isFinite(maxCgpa) && student.cgpa > maxCgpa) return false;
    if (minAtt !== null && Number.isFinite(minAtt) && student.avgAttendance < minAtt) return false;
    if (maxAtt !== null && Number.isFinite(maxAtt) && student.avgAttendance > maxAtt) return false;
    if ((status === 'Pass' || status === 'Fail') && student.overallStatus !== status) return false;
    if (grade) {
      if (!stMarks.some((m) => m.grade.toUpperCase() === grade)) return false;
    }

    return true;
  });

  const sortBy = filters.sortBy ?? 'roll_no';
  const dir = filters.sortDir === 'desc' ? -1 : 1;

  if (sortBy === 'roll_no') {
    // Already yielded in exact ascending order by tree.inOrder()
    if (dir === -1) {
      filtered = [...filtered].reverse();
    }
  } else {
    filtered = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'cgpa':
          return (a.cgpa - b.cgpa) * dir || a.name.localeCompare(b.name);
        case 'attendance':
          return (a.avgAttendance - b.avgAttendance) * dir || a.name.localeCompare(b.name);
        case 'name':
        default:
          return a.name.localeCompare(b.name) * dir;
      }
    });
  }

  return { items: filtered, bstTrace };
}

export async function searchStudents(
  filters: SearchFilters,
  onlyStudentId?: number
): Promise<PaginatedStudents> {
  const { items: filtered, bstTrace } = await applyFilters(filters, onlyStudentId);
  const page = Math.max(1, Math.floor(Number(filters.page ?? 1)));
  const limit = Math.max(1, Math.min(100, Math.floor(Number(filters.limit ?? 10))));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const items = filtered.slice(start, start + limit);

  return {
    items,
    total,
    page: safePage,
    limit,
    totalPages,
    bstTrace,
  };
}

export async function exportFilteredStudents(
  filters: SearchFilters,
  onlyStudentId?: number
): Promise<StudentSummary[]> {
  const { items } = await applyFilters(filters, onlyStudentId);
  return items;
}

export async function getSearchSuggestions(query: string): Promise<SearchSuggestion[]> {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  const { tree, marksByStudent } = await ensureStudentTree();
  const normalizedQ = normalizeStudentId(query);

  // Exact ID hit via BST gets promoted to the top of autocomplete
  const exact = tree.search(query).record;
  const all = tree.inOrder();

  const matches = all
    .filter((s) => {
      const studentMarks = marksByStudent.get(s.id) ?? [];
      return (
        s.name.toLowerCase().includes(trimmed) ||
        s.rollNo.toLowerCase().includes(trimmed) ||
        normalizeStudentId(s.rollNo).includes(normalizedQ) ||
        s.departmentCode.toLowerCase().includes(trimmed) ||
        s.departmentName.toLowerCase().includes(trimmed) ||
        s.batch.toLowerCase().includes(trimmed) ||
        studentMarks.some(
          (m) =>
            m.courseCode.toLowerCase().includes(trimmed) ||
            m.courseName.toLowerCase().includes(trimmed)
        )
      );
    })
    .sort((a, b) => {
      if (exact && a.id === exact.id) return -1;
      if (exact && b.id === exact.id) return 1;
      return b.cgpa - a.cgpa;
    })
    .slice(0, 7);

  return matches.map((s) => ({
    id: s.id,
    rollNo: s.rollNo,
    name: s.name,
    departmentCode: s.departmentCode,
    departmentName: s.departmentName,
    batch: s.batch,
    cgpa: s.cgpa,
    photoUrl: s.photoUrl,
  }));
}

export async function getStudentProfileById(studentId: number): Promise<StudentProfile | null> {
  const { tree, marksByStudent, attendanceByStudent } = await ensureStudentTree();
  const summary = tree.inOrder().find((s) => s.id === studentId);
  if (!summary) return null;

  const studentMarks = marksByStudent.get(studentId) ?? [];
  const studentAttendance = attendanceByStudent.get(studentId) ?? [];

  const semesterMap = new Map<number, MarkRecord[]>();
  for (const m of studentMarks) {
    const list = semesterMap.get(m.semester) ?? [];
    list.push(m);
    semesterMap.set(m.semester, list);
  }

  const semesters: SemesterSummary[] = Array.from(semesterMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([semester, semesterCourses]) => ({
      semester,
      sgpa: calculateGpa(
        semesterCourses.map((c) => ({ credits: c.credits, gradePoint: c.gradePoint }))
      ),
      totalCredits: semesterCourses.reduce((sum, c) => sum + c.credits, 0),
      passedCount: semesterCourses.filter((c) => c.status === 'Pass').length,
      failedCount: semesterCourses.filter((c) => c.status === 'Fail').length,
      courses: semesterCourses,
    }));

  const totalCreditsAttempted = studentMarks.reduce((sum, m) => sum + m.credits, 0);
  const totalCreditsEarned = studentMarks
    .filter((m) => m.status === 'Pass')
    .reduce((sum, m) => sum + m.credits, 0);

  return {
    ...summary,
    semesters,
    marks: studentMarks,
    attendance: studentAttendance,
    totalCreditsAttempted,
    totalCreditsEarned,
  };
}

export async function getDashboardStats(): Promise<DashboardStats> {
  try {
    const { tree, marksByStudent } = await ensureStudentTree();
    const summaries = tree.inOrder();

    const deptRows = await db
      .select({ id: departments.id, code: departments.code, name: departments.name })
      .from(departments)
      .orderBy(asc(departments.code));
    const [{ totalCourses }] = await db.select({ totalCourses: count() }).from(courses);

    const totalStudents = summaries.length;
    const studentsPassed = summaries.filter((s) => s.overallStatus === 'Pass').length;
    const studentsWithBacklogs = totalStudents - studentsPassed;
    const passPercentage =
      totalStudents > 0 ? Math.round((studentsPassed / totalStudents) * 1000) / 10 : 0;
    const averageCgpa =
      totalStudents > 0
        ? Math.round((summaries.reduce((sum, s) => sum + s.cgpa, 0) / totalStudents) * 100) / 100
        : 0;
    const averageAttendance =
      totalStudents > 0
        ? Math.round((summaries.reduce((sum, s) => sum + s.avgAttendance, 0) / totalStudents) * 10) /
          10
        : 0;

    const topPerformers = [...summaries].sort((a, b) => b.cgpa - a.cgpa).slice(0, 5);

    const departmentBreakdown = deptRows.map((dept) => {
      const deptStudents = summaries.filter((s) => s.departmentId === Number(dept.id));
      const deptCount = deptStudents.length;
      const deptPassed = deptStudents.filter((s) => s.overallStatus === 'Pass').length;
      return {
        id: Number(dept.id),
        code: dept.code,
        name: dept.name,
        studentCount: deptCount,
        averageCgpa:
          deptCount > 0
            ? Math.round((deptStudents.reduce((sum, s) => sum + s.cgpa, 0) / deptCount) * 100) / 100
            : 0,
        passRate: deptCount > 0 ? Math.round((deptPassed / deptCount) * 1000) / 10 : 0,
        averageAttendance:
          deptCount > 0
            ? Math.round(
                (deptStudents.reduce((sum, s) => sum + s.avgAttendance, 0) / deptCount) * 10
              ) / 10
            : 0,
      };
    });

    const gradeOrder = ['O', 'A+', 'A', 'B+', 'B', 'C', 'F'];
    const gradeCounts = new Map<string, number>();
    for (const g of gradeOrder) gradeCounts.set(g, 0);
    for (const studentMarks of marksByStudent.values()) {
      for (const m of studentMarks) {
        gradeCounts.set(m.grade, (gradeCounts.get(m.grade) ?? 0) + 1);
      }
    }
    const gradeDistribution = gradeOrder.map((grade) => ({
      grade,
      count: gradeCounts.get(grade) ?? 0,
    }));

    return {
      totalStudents,
      totalDepartments: deptRows.length,
      totalCourses: Number(totalCourses ?? 0),
      passPercentage,
      averageCgpa,
      averageAttendance,
      studentsWithBacklogs,
      topPerformers,
      departmentBreakdown,
      gradeDistribution,
    };
  } catch (error) {
    console.error('Database query failed in getDashboardStats:', error);
    throw new Error('Unable to load dashboard analytics.', { cause: error });
  }
}

export async function getCohortAnalyticsReport(): Promise<CohortAnalytics> {
  const { tree, marksByStudent } = await ensureStudentTree();
  const summaries = tree.inOrder();
  const core = buildCohortAnalytics(summaries, marksByStudent);
  return {
    ...core,
    treeTelemetry: tree.getTelemetry(),
    generatedAt: new Date().toISOString(),
    dataSource: 'Cloud SQL (PostgreSQL) · Synchronized StudentBST Index',
  };
}
