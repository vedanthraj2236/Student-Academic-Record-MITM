import bcrypt from 'bcryptjs';
import { count, eq, isNull, ne } from 'drizzle-orm';
import { db } from './index.ts';
import { attendance, courses, departments, marks, students, users } from './schema.ts';
import { calculateGrade } from '../../server/grades.ts';
import {
  FACULTY_PHOTO_URL,
  SEED_COURSES,
  SEED_DEPARTMENTS,
  SEED_FACULTY_ACCOUNTS,
  SEED_STUDENTS,
} from '../../server/seedData.ts';

function seededOffset(seed: number, range: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  const frac = x - Math.floor(x);
  return Math.round((frac - 0.5) * 2 * range);
}

/**
 * Ensures core admin/faculty accounts exist with bcrypt password hashes and
 * populates marks & attendance for any student missing them.
 */
export async function syncSeedCredentialsAndSamples(): Promise<{
  passwordsUpdated: number;
  studentsAdded: number;
  facultyAdded: number;
}> {
  const adminHash = bcrypt.hashSync('Admin@123', 10);
  const facultyHash = bcrypt.hashSync('Faculty@123', 10);

  let passwordsUpdated = 0;
  let facultyAdded = 0;

  // Ensure default admin & generic faculty accounts remain available
  await db
    .insert(users)
    .values([
      {
        uid: 'seed:admin@university.edu',
        name: 'Dr. Eleanor Vance',
        email: 'admin@university.edu',
        passwordHash: adminHash,
        role: 'admin',
        photoUrl: FACULTY_PHOTO_URL,
      },
      {
        uid: 'seed:faculty@university.edu',
        name: 'Prof. SEEMA C K',
        email: 'faculty@university.edu',
        passwordHash: facultyHash,
        role: 'faculty',
        photoUrl: FACULTY_PHOTO_URL,
      },
    ])
    .onConflictDoNothing();

  // Ensure Semester III faculty accounts exist (<name>@gmail.com)
  for (const fac of SEED_FACULTY_ACCOUNTS) {
    const inserted = await db
      .insert(users)
      .values({
        uid: `seed:faculty:${fac.initials.toLowerCase()}:${fac.email}`,
        name: fac.name,
        email: fac.email.toLowerCase(),
        passwordHash: facultyHash,
        role: 'faculty',
        photoUrl: FACULTY_PHOTO_URL,
      })
      .onConflictDoNothing()
      .returning({ id: users.id });
    if (inserted.length > 0) facultyAdded += 1;
  }

  // Repair any legacy user rows missing password hashes
  const missingPwUsers = await db
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(isNull(users.passwordHash));
  for (const u of missingPwUsers) {
    const hash = u.role === 'admin' ? adminHash : facultyHash;
    await db.update(users).set({ passwordHash: hash }).where(eq(users.id, u.id));
    passwordsUpdated += 1;
  }

  // Ensure department & courses exist
  for (const dept of SEED_DEPARTMENTS) {
    await db
      .insert(departments)
      .values({ code: dept.code, name: dept.name, headName: dept.headName })
      .onConflictDoNothing();
  }
  const deptRows = await db.select().from(departments);
  const deptIds = new Map(deptRows.map((d) => [d.code, d.id]));

  for (const course of SEED_COURSES) {
    const departmentId = deptIds.get(course.departmentCode);
    if (!departmentId) continue;
    await db
      .insert(courses)
      .values({
        code: course.code,
        name: course.name,
        credits: course.credits,
        departmentId,
        semester: course.semester,
      })
      .onConflictDoNothing();
  }

  const courseRows = await db.select().from(courses);
  // Exclude 0-credit reference elective DIPLOMAMATH from default scored transcripts
  const scoredCourses = courseRows.filter((c) => c.code !== 'DIPLOMAMATH');

  let studentsAdded = 0;
  for (let sIdx = 0; sIdx < SEED_STUDENTS.length; sIdx += 1) {
    const student = SEED_STUDENTS[sIdx];
    const [existingSt] = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.rollNo, student.rollNo))
      .limit(1);
    if (existingSt) continue;

    const departmentId = deptIds.get(student.departmentCode);
    if (!departmentId) continue;

    const email = student.email.toLowerCase();
    // Password is the student's uppercase USN (bcrypt-hashed)
    const usnHash = bcrypt.hashSync(student.rollNo.toUpperCase(), 10);

    let [userRow] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!userRow) {
      [userRow] = await db
        .insert(users)
        .values({
          uid: `seed:student:${student.rollNo}`,
          name: student.name,
          email,
          passwordHash: usnHash,
          role: 'student',
          photoUrl: student.photoUrl,
        })
        .returning({ id: users.id });
    } else {
      await db
        .update(users)
        .set({ name: student.name, passwordHash: usnHash, role: 'student' })
        .where(eq(users.id, userRow.id));
    }

    const [stRow] = await db
      .insert(students)
      .values({
        userId: userRow.id,
        rollNo: student.rollNo,
        name: student.name,
        dob: student.dob,
        gender: student.gender,
        email,
        phone: student.phone,
        departmentId,
        batch: student.batch,
        currentSemester: student.currentSemester,
        photoUrl: student.photoUrl,
        address: student.address,
      })
      .onConflictDoNothing()
      .returning({ id: students.id });

    if (!stRow) continue;
    studentsAdded += 1;

    const deptCourses = scoredCourses.filter((c) => c.departmentId === departmentId);

    for (let cIdx = 0; cIdx < deptCourses.length; cIdx += 1) {
      const course = deptCourses[cIdx];
      const seed = (sIdx + 1) * 37 + (cIdx + 1) * 19;
      const isBacklog = student.backlogCourses?.includes(course.code) ?? false;

      let internal: number;
      let external: number;
      if (isBacklog) {
        internal = Math.max(10, Math.min(18, 14 + seededOffset(seed, 3)));
        external = Math.max(10, Math.min(20, 15 + seededOffset(seed + 3, 4)));
      } else if (course.code === 'M25BCSL306') {
        // DS Lab tends to score slightly higher
        const pct = Math.max(60, Math.min(98, student.aptitude * 100 + 6 + seededOffset(seed, 5)));
        internal = Math.max(24, Math.min(40, Math.round((pct / 100) * 40)));
        external = Math.max(36, Math.min(60, Math.round((pct / 100) * 60)));
      } else {
        const basePct = student.aptitude * 100 + seededOffset(seed, 8);
        const clampedPct = Math.max(46, Math.min(98, basePct));
        internal = Math.max(19, Math.min(40, Math.round((clampedPct / 100) * 40)));
        external = Math.max(24, Math.min(60, Math.round((clampedPct / 100) * 60)));
      }

      const graded = calculateGrade(internal, external);
      await db
        .insert(marks)
        .values({
          studentId: stRow.id,
          courseId: course.id,
          semester: course.semester,
          internal,
          external,
          total: graded.total,
          grade: graded.grade,
          gradePoint: graded.gradePoint,
          status: graded.status,
        })
        .onConflictDoNothing();

      const classesTotal = course.code === 'M25BCSL306' ? 24 : 45 + (seededOffset(seed + 5, 5) > 0 ? 5 : 0);
      const targetPct = Math.max(
        48,
        Math.min(100, student.attendanceBase + seededOffset(seed + 11, 6) - (isBacklog ? 8 : 0))
      );
      const classesAttended = Math.max(
        0,
        Math.min(classesTotal, Math.round((targetPct / 100) * classesTotal))
      );
      const actualPct = Math.round((classesAttended / classesTotal) * 10000) / 100;

      await db
        .insert(attendance)
        .values({
          studentId: stRow.id,
          courseId: course.id,
          classesAttended,
          classesTotal,
          percentage: actualPct,
        })
        .onConflictDoNothing();
    }
  }

  return { passwordsUpdated, studentsAdded, facultyAdded };
}

/**
 * Cleanly replaces legacy demo data with the exact 45-student IOT Semester III cohort
 * (4MH25IC001..4MH25IC048 with gaps 002, 005, 045), preserving admin account compatibility.
 */
export async function reseedIotCohort(): Promise<{
  studentsAdded: number;
  facultyAdded: number;
  passwordsUpdated: number;
}> {
  await db.delete(attendance);
  await db.delete(marks);
  await db.delete(students);
  await db.delete(courses);
  await db.delete(departments);
  // Remove old non-admin users so the user table matches the IOT cohort + faculty + admin
  await db.delete(users).where(ne(users.email, 'admin@university.edu'));

  const result = await syncSeedCredentialsAndSamples();
  return result;
}

/**
 * Idempotently seeds the IOT cohort if the database is empty.
 */
export async function seedDatabaseIfEmpty(): Promise<{ seeded: boolean }> {
  const [{ total }] = await db.select({ total: count() }).from(departments);
  if (Number(total) > 0) {
    const sync = await syncSeedCredentialsAndSamples();
    return { seeded: sync.studentsAdded > 0 || sync.passwordsUpdated > 0 || sync.facultyAdded > 0 };
  }

  await syncSeedCredentialsAndSamples();
  return { seeded: true };
}
