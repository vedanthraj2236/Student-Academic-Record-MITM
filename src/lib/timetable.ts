/**
 * Institutional metadata, Semester III (2026-27 Odd) timetable (transcribed
 * directly from the official Maharaja Institute of Technology Mysore chart),
 * and centralized per-subject faculty authorization rules.
 */

import type { UserRole } from '../types/index.ts';

export const COLLEGE_METADATA = {
  name: 'MAHARAJA INSTITUTE OF TECHNOLOGY MYSORE',
  shortName: 'MIT Mysore',
  affiliation: '(An autonomous institution affiliated to VTU, Belagavi)',
  accreditation: 'Approved by AICTE, New Delhi, Recognised by GoK',
  department: 'Department of CSE-IoT & Cybersecurity Including Blockchain Technology',
} as const;

export const COHORT_METADATA = {
  branch: 'IOT',
  departmentName: 'CSE-IoT & Cybersecurity Including Blockchain Technology',
  semesterLabel: 'Semester III',
  semesterNumber: 3,
  session: '2026-27 (Odd Semester)',
  room: 'IOT NEXUS (413B)',
  totalStudents: 45,
  missingUsnGaps: ['4MH25IC002', '4MH25IC005', '4MH25IC045'],
} as const;

export interface CourseFacultyMeta {
  code: string;
  shortCode: string;
  name: string;
  credits: number;
  faculty: string;
  initials: string;
  type: 'Theory' | 'Lab' | 'Mandatory' | 'Bridge / Elective';
  labNote?: string;
}

export const SEM3_COURSES_META: CourseFacultyMeta[] = [
  {
    code: 'M25BCS301',
    shortCode: 'OS',
    name: 'OPERATING SYSTEM',
    credits: 4,
    faculty: 'Prof. HARSHITA L S',
    initials: 'HLS',
    type: 'Theory',
    labNote: 'OS Lab (Fri S1–S2): HLS / SNP',
  },
  {
    code: 'M25BCS302',
    shortCode: 'OOPS',
    name: 'OOPS WITH JAVA',
    credits: 4,
    faculty: 'Prof. KRUTHIK',
    initials: 'MSK',
    type: 'Theory',
    labNote: 'OOPS Lab (Tue S3–S4): MSK / KMS',
  },
  {
    code: 'M25BCS303',
    shortCode: 'LDCO',
    name: 'LOGIC DESIGN & COMPUTER ORGANIZATION',
    credits: 4,
    faculty: 'Prof. SWATHI M S',
    initials: 'SMS',
    type: 'Theory',
  },
  {
    code: 'M25BCS304',
    shortCode: 'DSA',
    name: 'DATA STRUCTURE AND APPLICATIONS',
    credits: 4,
    faculty: 'Prof. SEEMA C K',
    initials: 'SCK',
    type: 'Theory',
  },
  {
    code: 'M25MATD305D',
    shortCode: 'MATHS',
    name: 'APPLIED MATHEMATICS FOR DATA SCIENCE',
    credits: 4,
    faculty: 'Dr. INDUMATHI R S',
    initials: 'RSI',
    type: 'Theory',
  },
  {
    code: 'M25BCSL306',
    shortCode: 'DS LAB',
    name: 'DATA STRUCTURE LAB',
    credits: 2,
    faculty: 'Prof. SEEMA C K, Ms. THEJASWINI N',
    initials: 'SCK, TN',
    type: 'Lab',
    labNote: 'DSA Lab (Fri S3–S4): SCK / TN',
  },
  {
    code: 'M25BCS307A',
    shortCode: 'DVP',
    name: 'DATA VISUALIZATION WITH PYTHON',
    credits: 3,
    faculty: 'Prof. SUMANTH / CHETHAN N C',
    initials: 'SA, CNC',
    type: 'Theory',
    labNote: 'DVP Lab (Mon S1–S2): SA / CNC',
  },
  {
    code: 'M25BCS308C',
    shortCode: 'DF',
    name: 'DIGITAL FORENSICS',
    credits: 3,
    faculty: 'Prof. THEJASWINI N',
    initials: 'TN',
    type: 'Theory',
    labNote: 'Shown as DFS in weekly timetable slots',
  },
  {
    code: 'M25BSCK309',
    shortCode: 'UHV',
    name: 'UNIVERSAL HUMAN VALUES',
    credits: 1,
    faculty: 'Prof. SWATHI M S',
    initials: 'SMS',
    type: 'Mandatory',
  },
  {
    code: 'DIPLOMAMATH',
    shortCode: 'DIP MATHS',
    name: 'DIPLOMA MATHEMATICS',
    credits: 0,
    faculty: 'Bridge / Mentoring (Fri S6)',
    initials: 'DM',
    type: 'Bridge / Elective',
  },
];

/**
 * Single source of truth mapping faculty login email (lowercase) to the
 * specific course codes that teacher is authorized to add/edit/delete
 * marks and attendance for. Admin retains override access to all subjects.
 */
export const FACULTY_COURSE_ASSIGNMENTS: Record<string, string[]> = {
  'harshitals@gmail.com': ['M25BCS301'],
  'kruthik@gmail.com': ['M25BCS302'],
  'swathims@gmail.com': ['M25BCS303', 'M25BSCK309'],
  'seemack@gmail.com': ['M25BCS304', 'M25BCSL306'],
  'faculty@university.edu': ['M25BCS304', 'M25BCSL306'],
  'indumathirs@gmail.com': ['M25MATD305D'],
  'thejaswinin@gmail.com': ['M25BCSL306', 'M25BCS308C'],
  'sumanthsa@gmail.com': ['M25BCS307A'],
  'chethannc@gmail.com': ['M25BCS307A'],
};

export function getAssignedCourseCodes(
  role: UserRole | undefined | null,
  email: string | undefined | null
): string[] {
  if (!role || role === 'student') return [];
  if (role === 'admin') return SEM3_COURSES_META.map((c) => c.code);
  const normalizedEmail = (email ?? '').trim().toLowerCase();
  return [...(FACULTY_COURSE_ASSIGNMENTS[normalizedEmail] ?? [])];
}

export function canUserEditCourse(
  user: { role?: UserRole; email?: string; assignedCourseCodes?: string[] } | null | undefined,
  courseCode: string | null | undefined
): boolean {
  if (!user || !user.role || !courseCode) return false;
  if (user.role === 'admin') return true;
  if (user.role !== 'faculty') return false;
  const target = courseCode.trim().toUpperCase();
  const allowed =
    user.assignedCourseCodes !== undefined
      ? user.assignedCourseCodes
      : getAssignedCourseCodes(user.role, user.email);
  return allowed.map((c) => c.trim().toUpperCase()).includes(target);
}

export function getCourseMetaByCode(courseCode: string | null | undefined): CourseFacultyMeta | undefined {
  if (!courseCode) return undefined;
  const target = courseCode.trim().toUpperCase();
  return SEM3_COURSES_META.find((c) => c.code.toUpperCase() === target);
}

export function getCourseOwnerEmails(courseCode: string | null | undefined): string[] {
  if (!courseCode) return [];
  const target = courseCode.trim().toUpperCase();
  return Object.entries(FACULTY_COURSE_ASSIGNMENTS)
    .filter(([, codes]) => codes.some((c) => c.toUpperCase() === target))
    .map(([email]) => email);
}

export function getCourseOwnerLabel(courseCode: string | null | undefined): string {
  const meta = getCourseMetaByCode(courseCode);
  if (!meta) return 'Administrator';
  if (meta.code === 'DIPLOMAMATH') return 'Administrator (non-credit reference)';
  return `${meta.faculty} (${meta.initials})`;
}

export interface TimetableSlotHeader {
  id: string;
  label: string;
  time: string;
  isBreak?: boolean;
}

export const TIMETABLE_SLOTS: TimetableSlotHeader[] = [
  { id: 's1', label: 'Session 1', time: '9:00 to 10:00' },
  { id: 's2', label: 'Session 2', time: '10:00 to 11:00' },
  { id: 'tea', label: 'Tea Break', time: '11:00 to 11:25', isBreak: true },
  { id: 's3', label: 'Session 3', time: '11:25 to 12:20' },
  { id: 's4', label: 'Session 4', time: '12:20 to 1:15' },
  { id: 'lunch', label: 'Lunch Break', time: '1:15 to 2:00', isBreak: true },
  { id: 's5', label: 'Session 5', time: '2:00 to 3:00' },
  { id: 's6', label: 'Session 6', time: '3:00 to 4:00' },
];

export interface TimetableCell {
  code?: string;
  label: string;
  faculty?: string;
  colSpan?: number;
  isLab?: boolean;
  isBreak?: boolean;
  isMentoring?: boolean;
}

export interface TimetableDayRow {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  entries: TimetableCell[];
}

/**
 * Exact transcription of the official Semester III Class Time Table
 * for Branch: IOT, Room: IOT NEXUS (413B), Session: 2026-27 (Odd Semester).
 * Merged 2-hour labs use `colSpan: 2` across Session 1+2 or Session 3+4.
 */
export const SEM3_TIMETABLE: TimetableDayRow[] = [
  {
    day: 'Monday',
    entries: [
      { code: 'M25BCS307A', label: 'DVP LAB', faculty: 'SA / CNC', colSpan: 2, isLab: true },
      { label: 'Tea Break', isBreak: true },
      { code: 'M25MATD305D', label: 'APPL. MATHS', faculty: 'RSI' },
      { code: 'M25BCS303', label: 'LDCO', faculty: 'SMS' },
      { label: 'Lunch Break', isBreak: true },
      { code: 'M25BCS304', label: 'DSA', faculty: 'SCK' },
      { code: 'M25BCS308C', label: 'DFS', faculty: 'TN' },
    ],
  },
  {
    day: 'Tuesday',
    entries: [
      { code: 'M25BCS304', label: 'DSA', faculty: 'SCK' },
      { code: 'M25MATD305D', label: 'APPL. MATHS', faculty: 'RSI' },
      { label: 'Tea Break', isBreak: true },
      { code: 'M25BCS302', label: 'OOPS LAB', faculty: 'MSK / KMS', colSpan: 2, isLab: true },
      { label: 'Lunch Break', isBreak: true },
      { code: 'M25BCS303', label: 'LDCO', faculty: 'SMS' },
      { code: 'M25BCS302', label: 'OOPS', faculty: 'MSK' },
    ],
  },
  {
    day: 'Wednesday',
    entries: [
      { code: 'M25MATD305D', label: 'APPL. MATHS', faculty: 'RSI' },
      { code: 'M25BCS301', label: 'OS', faculty: 'HLS' },
      { label: 'Tea Break', isBreak: true },
      { code: 'M25BCS302', label: 'OOPS', faculty: 'MSK' },
      { code: 'M25BCS303', label: 'LDCO', faculty: 'SMS' },
      { label: 'Lunch Break', isBreak: true },
      { code: 'M25BCS304', label: 'DSA', faculty: 'SCK' },
      { code: 'M25BCS301', label: 'OS', faculty: 'HLS' },
    ],
  },
  {
    day: 'Thursday',
    entries: [
      { code: 'M25BCS303', label: 'LDCO', faculty: 'SMS' },
      { code: 'M25BCS304', label: 'DSA', faculty: 'SCK' },
      { label: 'Tea Break', isBreak: true },
      { code: 'M25BCS301', label: 'OS', faculty: 'HLS' },
      { code: 'M25BSCK309', label: 'UHV', faculty: 'SMS' },
      { label: 'Lunch Break', isBreak: true },
      { code: 'M25MATD305D', label: 'APPL. MATHS', faculty: 'RSI' },
      { code: 'M25BCS308C', label: 'DFS', faculty: 'TN' },
    ],
  },
  {
    day: 'Friday',
    entries: [
      { code: 'M25BCS301', label: 'OS LAB', faculty: 'HLS / SNP', colSpan: 2, isLab: true },
      { label: 'Tea Break', isBreak: true },
      { code: 'M25BCSL306', label: 'DSA LAB', faculty: 'SCK / TN', colSpan: 2, isLab: true },
      { label: 'Lunch Break', isBreak: true },
      { code: 'M25BCS302', label: 'OOPS', faculty: 'MSK' },
      { label: 'DIP. MATHS / MENTORING', isMentoring: true },
    ],
  },
];
