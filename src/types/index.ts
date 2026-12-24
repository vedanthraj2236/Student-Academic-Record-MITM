// Shared TypeScript data contracts for Student Academic Record Searching System

export type UserRole = 'admin' | 'faculty' | 'student';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  photoUrl: string | null;
  studentId?: number | null;
  rollNo?: string | null;
  assignedCourseCodes?: string[];
}

export interface Department {
  id: number;
  code: string;
  name: string;
  headName: string;
  studentCount?: number;
  courseCount?: number;
}

export interface Course {
  id: number;
  code: string;
  name: string;
  credits: number;
  departmentId: number;
  departmentCode?: string;
  departmentName?: string;
  semester: number;
}

export interface StudentSummary {
  id: number;
  rollNo: string;
  name: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Non-Binary' | 'Other';
  email: string;
  phone: string;
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  batch: string;
  currentSemester: number;
  photoUrl: string | null;
  address: string | null;
  cgpa: number;
  avgAttendance: number;
  backlogCount: number;
  overallStatus: 'Pass' | 'Fail';
  highestGrade: string;
  coursesCompleted: number;
}

export interface MarkRecord {
  id: number;
  studentId: number;
  courseId: number;
  courseCode: string;
  courseName: string;
  credits: number;
  semester: number;
  internal: number;
  external: number;
  total: number;
  grade: string;
  gradePoint: number;
  status: 'Pass' | 'Fail';
}

export interface AttendanceRecord {
  id: number;
  studentId: number;
  courseId: number;
  courseCode: string;
  courseName: string;
  semester: number;
  classesAttended: number;
  classesTotal: number;
  percentage: number;
}

export interface SemesterSummary {
  semester: number;
  sgpa: number;
  totalCredits: number;
  passedCount: number;
  failedCount: number;
  courses: MarkRecord[];
}

export interface StudentProfile extends StudentSummary {
  semesters: SemesterSummary[];
  marks: MarkRecord[];
  attendance: AttendanceRecord[];
  totalCreditsEarned: number;
  totalCreditsAttempted: number;
}

export interface SearchSuggestion {
  id: number;
  rollNo: string;
  name: string;
  departmentCode: string;
  departmentName: string;
  batch: string;
  cgpa: number;
  photoUrl: string | null;
}

export interface SearchFilters {
  q?: string;
  departmentId?: string;
  courseId?: string;
  semester?: string;
  batch?: string;
  minCgpa?: string;
  maxCgpa?: string;
  status?: string;
  minAttendance?: string;
  maxAttendance?: string;
  grade?: string;
  sortBy?: 'name' | 'roll_no' | 'cgpa' | 'attendance';
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface TreeStepInfo {
  nodeKey: string;
  direction: 'root' | 'left' | 'right' | 'match';
  comparison: number;
}

export interface TreeSearchTrace {
  found: boolean;
  normalizedKey: string;
  comparisons: number;
  hops: number;
  path: TreeStepInfo[];
  visitedKeys: string[];
  treeHeight: number;
  nodeCount: number;
  studentId?: number | null;
  studentName?: string | null;
  isSkewed?: boolean;
  idealHeight?: number;
}

export interface TreeTelemetrySummary {
  nodeCount: number;
  height: number;
  minLeafDepth: number;
  idealHeight: number;
  skewRatio: number;
  rootKey: string | null;
  leftSubtreeSize: number;
  rightSubtreeSize: number;
  rootBalanceFactor: number;
  maxAbsBalanceFactor: number;
  sequentialRunMax: number;
  isSkewed: boolean;
  skewWarning: string | null;
  insertionOrderSample: string[];
  sortedSample: string[];
}

export interface PaginatedStudents {
  items: StudentSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  bstTrace?: TreeSearchTrace | null;
}

export interface DashboardStats {
  totalStudents: number;
  totalDepartments: number;
  totalCourses: number;
  passPercentage: number;
  averageCgpa: number;
  averageAttendance: number;
  studentsWithBacklogs: number;
  topPerformers: StudentSummary[];
  departmentBreakdown: {
    id: number;
    code: string;
    name: string;
    studentCount: number;
    averageCgpa: number;
    passRate: number;
    averageAttendance: number;
  }[];
  gradeDistribution: {
    grade: string;
    count: number;
  }[];
}

export interface DescriptiveStats {
  n: number;
  mean: number;
  median: number;
  stdDev: number;
  populationStdDev: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
}

export interface SubjectDistribution {
  courseCode: string;
  courseName: string;
  n: number;
  mean: number;
  median: number;
  stdDev: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
  passRate: number;
}

export interface HygieneIssue {
  severity: 'error' | 'warning' | 'info';
  rollNo: string;
  field: string;
  message: string;
}

export interface RiskFactor {
  feature: string;
  weight: number;
  rawValue: string;
  contribution: number;
  note: string;
}

export interface OutlierRiskEntry {
  studentId: number;
  rollNo: string;
  name: string;
  departmentCode: string;
  batch: string;
  cgpa: number;
  avgAttendance: number;
  backlogCount: number;
  cgpaZScore: number;
  attendanceZScore: number;
  isOutlier: boolean;
  outlierFlags: string[];
  riskScore: number;
  riskLevel: 'Low' | 'Moderate' | 'High';
  riskFactors: RiskFactor[];
}

export interface CohortAnalytics {
  cohortSize: number;
  totalMarkEntries: number;
  generatedAt: string;
  dataSource: string;
  cgpaStats: DescriptiveStats;
  attendanceStats: DescriptiveStats;
  marksStats: DescriptiveStats;
  cgpaBuckets: { bucket: string; count: number }[];
  subjectDistributions: SubjectDistribution[];
  hygieneSummary: {
    recordsScanned: number;
    cleanRecords: number;
    normalizedIdCount: number;
    errorCount: number;
    warningCount: number;
    issues: HygieneIssue[];
  };
  treeTelemetry: TreeTelemetrySummary;
  riskWeights: {
    cgpaDeficit: number;
    attendanceShortfall: number;
    activeBacklogs: number;
  };
  outlierThresholds: {
    zScore: number;
    iqrMultiplier: number;
  };
  outlierRiskEntries: OutlierRiskEntry[];
  disclaimer: string;
}

export interface ManagedUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  photoUrl: string | null;
  createdAt: string;
  linkedRollNo: string | null;
}

export interface BulkImportResponse {
  imported: number;
  skipped: number;
  normalizedIds: number;
  errors: { row: number; message: string }[];
  warnings: { row: number; message: string }[];
}
