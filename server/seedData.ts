/**
 * Seed dataset for Branch: IOT (CSE-IoT & Cybersecurity Including Blockchain Technology)
 * Semester III (2026-27 Odd), Room: IOT NEXUS (413B)
 * 45 students (4MH25IC001..4MH25IC048 with gaps at 4MH25IC002, 4MH25IC005, 4MH25IC045).
 */

import { COHORT_METADATA, SEM3_COURSES_META } from '../src/lib/timetable.ts';

export interface SeedDepartment {
  code: string;
  name: string;
  headName: string;
}

export interface SeedCourse {
  code: string;
  name: string;
  credits: number;
  departmentCode: string;
  semester: number;
}

export interface SeedFaculty {
  name: string;
  email: string;
  initials: string;
}

export interface SeedStudent {
  rollNo: string;
  name: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Non-Binary' | 'Other';
  email: string;
  phone: string;
  departmentCode: string;
  batch: string;
  currentSemester: number;
  photoUrl: string | null;
  address: string;
  /** Baseline ability 0..1 controlling generated marks profile */
  aptitude: number;
  /** Baseline attendance 55..98 */
  attendanceBase: number;
  /** Optional course codes forced to backlog (<40) */
  backlogCourses?: string[];
}

export const FACULTY_PHOTO_URL = '/src/assets/images/avatar_faculty_1797767483624.jpg';

export const SEED_DEPARTMENTS: SeedDepartment[] = [
  {
    code: COHORT_METADATA.branch,
    name: COHORT_METADATA.departmentName,
    headName: 'Dr. INDUMATHI R S',
  },
];

/**
 * Generates deterministic Gmail address from student name:
 * lowercase name with spaces/dots/non-alphanumerics removed + "@gmail.com".
 * If a collision occurs, disambiguates deterministically with the USN suffix.
 */
export function generateDeterministicEmail(
  name: string,
  usn: string,
  usedEmails: Set<string>
): string {
  const baseLocal = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  let candidate = `${baseLocal}@gmail.com`;
  if (usedEmails.has(candidate)) {
    const suffix = usn.toLowerCase().replace(/[^a-z0-9]/g, '').slice(-3);
    candidate = `${baseLocal}${suffix}@gmail.com`;
  }
  usedEmails.add(candidate);
  return candidate;
}

export const SEED_COURSES: SeedCourse[] = SEM3_COURSES_META.map((c) => ({
  code: c.code,
  name: c.name,
  credits: c.credits,
  departmentCode: COHORT_METADATA.branch,
  semester: COHORT_METADATA.semesterNumber,
}));

export const SEED_FACULTY_ACCOUNTS: SeedFaculty[] = [
  { name: 'Prof. HARSHITA L S', email: 'harshitals@gmail.com', initials: 'HLS' },
  { name: 'Prof. KRUTHIK', email: 'kruthik@gmail.com', initials: 'MSK' },
  { name: 'Prof. SWATHI M S', email: 'swathims@gmail.com', initials: 'SMS' },
  { name: 'Prof. SEEMA C K', email: 'seemack@gmail.com', initials: 'SCK' },
  { name: 'Dr. INDUMATHI R S', email: 'indumathirs@gmail.com', initials: 'RSI' },
  { name: 'Ms THEJASWINI N', email: 'thejaswinin@gmail.com', initials: 'TN' },
  { name: 'Prof. SUMANTH', email: 'sumanthsa@gmail.com', initials: 'SA' },
  { name: 'Prof. CHETHAN N C', email: 'chethannc@gmail.com', initials: 'CNC' },
];

interface RawRosterEntry {
  rollNo: string;
  name: string;
  gender: 'Male' | 'Female';
  backlogCourses?: string[];
  /** Override aptitude/attendance for clear EDA & risk-tier demonstration */
  aptitudeOverride?: number;
  attendanceOverride?: number;
}

const RAW_IOT_ROSTER: RawRosterEntry[] = [
  { rollNo: '4MH25IC001', name: 'ABHISHEK A M', gender: 'Male' },
  { rollNo: '4MH25IC003', name: 'AISHAH ADEEFA KHAN', gender: 'Female', aptitudeOverride: 0.94, attendanceOverride: 96 },
  { rollNo: '4MH25IC004', name: 'Amruth S Shankar', gender: 'Male' },
  { rollNo: '4MH25IC006', name: 'ATIF ASRAR', gender: 'Male' },
  { rollNo: '4MH25IC007', name: 'BHUVANA SHREYA D GOWDA', gender: 'Female', aptitudeOverride: 0.91, attendanceOverride: 94 },
  { rollNo: '4MH25IC008', name: 'CHAYA SUTHA H K', gender: 'Female' },
  { rollNo: '4MH25IC009', name: 'DHANYA RAM', gender: 'Female' },
  { rollNo: '4MH25IC010', name: 'DHARANI KUMAR S', gender: 'Male' },
  { rollNo: '4MH25IC011', name: 'Dilip Reddy', gender: 'Male' },
  { rollNo: '4MH25IC012', name: 'GAGAN RAJU K M', gender: 'Male' },
  { rollNo: '4MH25IC013', name: 'H K Varun Kumar', gender: 'Male' },
  { rollNo: '4MH25IC014', name: 'HAMITH GOWDA B N', gender: 'Male' },
  { rollNo: '4MH25IC015', name: 'HITHESH C L', gender: 'Male', backlogCourses: ['M25BCS303'], aptitudeOverride: 0.62, attendanceOverride: 71 },
  { rollNo: '4MH25IC016', name: 'IMPANA N N', gender: 'Female' },
  { rollNo: '4MH25IC017', name: 'Ishanth P', gender: 'Male' },
  { rollNo: '4MH25IC018', name: 'JANAVI', gender: 'Female' },
  { rollNo: '4MH25IC019', name: 'LIKHITH D S', gender: 'Male' },
  { rollNo: '4MH25IC020', name: 'LIKHITH S S', gender: 'Male' },
  { rollNo: '4MH25IC021', name: 'LIKITH D', gender: 'Male' },
  { rollNo: '4MH25IC022', name: 'MADHU H M', gender: 'Female' },
  { rollNo: '4MH25IC023', name: 'MAHEK NIDHA', gender: 'Female' },
  { rollNo: '4MH25IC024', name: 'MITHIL J', gender: 'Male' },
  { rollNo: '4MH25IC025', name: 'Mizan Ahamed', gender: 'Male' },
  { rollNo: '4MH25IC026', name: 'MOHAMMED DHANISH', gender: 'Male' },
  { rollNo: '4MH25IC027', name: 'NITHYA DEVI M R', gender: 'Female', aptitudeOverride: 0.92, attendanceOverride: 95 },
  { rollNo: '4MH25IC028', name: 'Pramukh M Pavar', gender: 'Male' },
  { rollNo: '4MH25IC029', name: 'Prasad M', gender: 'Male' },
  { rollNo: '4MH25IC030', name: 'PREETHAM R', gender: 'Male', backlogCourses: ['M25MATD305D', 'M25BCS304'], aptitudeOverride: 0.56, attendanceOverride: 62 },
  { rollNo: '4MH25IC031', name: 'PREETHI T', gender: 'Female' },
  { rollNo: '4MH25IC032', name: 'PUNYA R N', gender: 'Female' },
  { rollNo: '4MH25IC033', name: 'RAGHUNANDAN P S', gender: 'Male' },
  { rollNo: '4MH25IC034', name: 'RAKSHITH GOWDA C N', gender: 'Male' },
  { rollNo: '4MH25IC035', name: 'SAHANA R', gender: 'Female' },
  { rollNo: '4MH25IC036', name: 'SAMRUDH B K', gender: 'Male' },
  { rollNo: '4MH25IC037', name: 'SANKITH D B', gender: 'Male', backlogCourses: ['M25BCS301'], aptitudeOverride: 0.65, attendanceOverride: 74 },
  { rollNo: '4MH25IC038', name: 'SOMASHEKHAR N R', gender: 'Male' },
  { rollNo: '4MH25IC039', name: 'SUSHMITHA', gender: 'Female' },
  { rollNo: '4MH25IC040', name: 'UNNATHI M', gender: 'Female' },
  { rollNo: '4MH25IC041', name: 'VAISHAK PATEL H S', gender: 'Male' },
  { rollNo: '4MH25IC042', name: 'VAISHALI M C', gender: 'Female' },
  { rollNo: '4MH25IC043', name: 'VEDANTH K', gender: 'Male', aptitudeOverride: 0.90, attendanceOverride: 93 },
  { rollNo: '4MH25IC044', name: 'VIKAS S', gender: 'Male' },
  { rollNo: '4MH25IC046', name: 'VIPUL L', gender: 'Male' },
  { rollNo: '4MH25IC047', name: 'YASHAS GOWDA C M', gender: 'Male', aptitudeOverride: 0.48, attendanceOverride: 54, backlogCourses: ['M25BCS301', 'M25BCS304', 'M25MATD305D'] },
  { rollNo: '4MH25IC048', name: 'YASHWANTH J', gender: 'Male' },
];

function deterministicFrac(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const usedStudentEmails = new Set<string>();

export const SEED_STUDENTS: SeedStudent[] = RAW_IOT_ROSTER.map((entry, idx) => {
  const email = generateDeterministicEmail(entry.name, entry.rollNo, usedStudentEmails);
  const f1 = deterministicFrac(idx + 11);
  const f2 = deterministicFrac(idx + 47);
  const month = String(1 + Math.floor(f1 * 12)).padStart(2, '0');
  const day = String(1 + Math.floor(f2 * 28)).padStart(2, '0');
  const phoneSuffix = String(1000 + idx * 17).slice(-4);

  const aptitude = entry.aptitudeOverride ?? Math.round((0.68 + f1 * 0.24) * 100) / 100;
  const attendanceBase = entry.attendanceOverride ?? Math.round(77 + f2 * 19);

  return {
    rollNo: entry.rollNo,
    name: entry.name,
    dob: `2006-${month}-${day}`,
    gender: entry.gender,
    email,
    phone: `+91 98450 ${String(10000 + idx * 123).slice(-5, -1)}${phoneSuffix.slice(-1)}`,
    departmentCode: COHORT_METADATA.branch,
    batch: COHORT_METADATA.session,
    currentSemester: COHORT_METADATA.semesterNumber,
    photoUrl: null,
    address: `Room ${COHORT_METADATA.room}, Mysore`,
    aptitude,
    attendanceBase,
    backlogCourses: entry.backlogCourses,
  };
});

/** Exported login directory reference (45 students, exact generated emails & USN passwords). */
export const STUDENT_LOGIN_DIRECTORY = SEED_STUDENTS.map((s) => ({
  usn: s.rollNo,
  name: s.name,
  email: s.email,
  passwordHint: s.rollNo,
}));
