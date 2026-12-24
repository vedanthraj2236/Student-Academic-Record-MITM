/**
 * Grading and GPA calculation utilities (10-point university grading scale).
 */

export interface GradeResult {
  total: number;
  grade: string;
  gradePoint: number;
  status: 'Pass' | 'Fail';
}

export function calculateGrade(internal: number, external: number): GradeResult {
  const safeInternal = Math.max(0, Math.min(40, Math.round(internal * 100) / 100));
  const safeExternal = Math.max(0, Math.min(60, Math.round(external * 100) / 100));
  const total = Math.round((safeInternal + safeExternal) * 100) / 100;

  if (safeExternal < 21 || total < 40) {
    return { total, grade: 'F', gradePoint: 0, status: 'Fail' };
  }
  if (total >= 90) return { total, grade: 'O', gradePoint: 10, status: 'Pass' };
  if (total >= 80) return { total, grade: 'A+', gradePoint: 9, status: 'Pass' };
  if (total >= 70) return { total, grade: 'A', gradePoint: 8, status: 'Pass' };
  if (total >= 60) return { total, grade: 'B+', gradePoint: 7, status: 'Pass' };
  if (total >= 50) return { total, grade: 'B', gradePoint: 6, status: 'Pass' };
  return { total, grade: 'C', gradePoint: 5, status: 'Pass' };
}

export interface GpaEntry {
  credits: number;
  gradePoint: number;
}

export function calculateGpa(entries: GpaEntry[]): number {
  if (!entries.length) return 0;
  let totalCredits = 0;
  let weightedPoints = 0;
  for (const entry of entries) {
    if (entry.credits > 0) {
      totalCredits += entry.credits;
      weightedPoints += entry.credits * entry.gradePoint;
    }
  }
  if (totalCredits === 0) return 0;
  return Math.round((weightedPoints / totalCredits) * 100) / 100;
}
