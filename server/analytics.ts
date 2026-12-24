/**
 * Data Science layer for Student Academic Record Searching System:
 * 1. Data Hygiene & ID Normalization
 * 2. Cohort EDA (mean, median, std dev, Q1/Q3/IQR, CGPA buckets, subject distributions)
 * 3. Outlier Detection (z-score |z|>=2 and Tukey IQR fences)
 * 4. Interpretable Baseline Risk Score (0-100) with explicit feature weights
 */

import { normalizeStudentId } from './bst.ts';
import type {
  CohortAnalytics,
  DescriptiveStats,
  HygieneIssue,
  MarkRecord,
  OutlierRiskEntry,
  RiskFactor,
  StudentSummary,
  SubjectDistribution,
} from '../src/types/index.ts';

export const STUDENT_ID_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,31}$/;

export const RISK_WEIGHTS = {
  cgpaDeficit: 0.4, // 40% weight: max(0, (7.0 - cgpa) / 7.0) scaled up
  attendanceShortfall: 0.3, // 30% weight: shortfall below 75% threshold
  activeBacklogs: 0.3, // 30% weight: count of failed courses (capped at 3)
} as const;

export const Z_SCORE_OUTLIER_THRESHOLD = 2.0;
export const IQR_FENCE_MULTIPLIER = 1.5;

const round2 = (v: number): number => Math.round(v * 100) / 100;

/** Validates and normalizes an incoming student record ID (e.g., " 25ic 041 " -> "25IC041"). */
export function inspectStudentId(raw: string): {
  normalized: string;
  wasNormalized: boolean;
  valid: boolean;
  reason?: string;
} {
  const normalized = normalizeStudentId(raw);
  const wasNormalized = raw !== normalized;
  if (!normalized) {
    return { normalized: '', wasNormalized, valid: false, reason: 'Roll number / ID is missing.' };
  }
  if (!STUDENT_ID_PATTERN.test(normalized)) {
    return {
      normalized,
      wasNormalized,
      valid: false,
      reason: `ID "${raw}" contains invalid characters or length (expected 2–32 alphanumeric chars like 25IC041).`,
    };
  }
  return { normalized, wasNormalized, valid: true };
}

/** Validates numeric academic bounds on marks/attendance/CGPA. */
export function validateAcademicBounds(input: {
  cgpa?: number;
  internal?: number;
  external?: number;
  classesAttended?: number;
  classesTotal?: number;
}): string[] {
  const issues: string[] = [];
  if (input.cgpa !== undefined && (!Number.isFinite(input.cgpa) || input.cgpa < 0 || input.cgpa > 10)) {
    issues.push(`CGPA ${input.cgpa} is out of valid range [0, 10].`);
  }
  if (
    input.internal !== undefined &&
    (!Number.isFinite(input.internal) || input.internal < 0 || input.internal > 40)
  ) {
    issues.push(`Internal marks ${input.internal} out of valid range [0, 40].`);
  }
  if (
    input.external !== undefined &&
    (!Number.isFinite(input.external) || input.external < 0 || input.external > 60)
  ) {
    issues.push(`External marks ${input.external} out of valid range [0, 60].`);
  }
  if (input.classesAttended !== undefined && input.classesTotal !== undefined) {
    if (input.classesTotal <= 0) {
      issues.push('Total classes held must be greater than 0.');
    } else if (input.classesAttended < 0 || input.classesAttended > input.classesTotal) {
      issues.push(
        `Classes attended (${input.classesAttended}) out of bounds [0, ${input.classesTotal}].`
      );
    }
  }
  return issues;
}

/** Computes a linear-interpolated percentile (type 7, matching NumPy/R default). */
export function computePercentile(sortedValues: number[], p: number): number {
  if (sortedValues.length === 0) return 0;
  if (sortedValues.length === 1) return sortedValues[0];
  const idx = (sortedValues.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const weight = idx - lo;
  return sortedValues[lo] * (1 - weight) + sortedValues[hi] * weight;
}

/** Computes real descriptive statistics for a numeric series (always returning n). */
export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  const clean = values.filter((v) => Number.isFinite(v));
  const n = clean.length;
  if (n === 0) {
    return {
      n: 0,
      mean: 0,
      median: 0,
      stdDev: 0,
      populationStdDev: 0,
      min: 0,
      max: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
      lowerFence: 0,
      upperFence: 0,
    };
  }

  const sorted = [...clean].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const median = computePercentile(sorted, 0.5);
  const q1 = computePercentile(sorted, 0.25);
  const q3 = computePercentile(sorted, 0.75);
  const iqr = q3 - q1;

  const variancePop = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const varianceSample = n > 1 ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;

  return {
    n,
    mean: round2(mean),
    median: round2(median),
    stdDev: round2(Math.sqrt(varianceSample)),
    populationStdDev: round2(Math.sqrt(variancePop)),
    min: round2(sorted[0]),
    max: round2(sorted[n - 1]),
    q1: round2(q1),
    q3: round2(q3),
    iqr: round2(iqr),
    lowerFence: round2(q1 - IQR_FENCE_MULTIPLIER * iqr),
    upperFence: round2(q3 + IQR_FENCE_MULTIPLIER * iqr),
  };
}

/**
 * Computes an interpretable baseline academic risk score (0–100) for one student.
 * Higher score indicates greater need for academic advising follow-up.
 */
export function computeBaselineRisk(student: {
  cgpa: number;
  avgAttendance: number;
  backlogCount: number;
}): {
  score: number;
  level: 'Low' | 'Moderate' | 'High';
  factors: RiskFactor[];
} {
  // Feature 1: CGPA deficit relative to institutional benchmark (10.0 max; sharp penalty below 7.5)
  const cgpaComponent = Math.max(0, Math.min(1, (8.0 - student.cgpa) / 5.0));
  const cgpaPoints = round2(cgpaComponent * 100 * RISK_WEIGHTS.cgpaDeficit);

  // Feature 2: Attendance shortfall below the 75% mandatory threshold (0 pts if >= 85%, full pts at <= 50%)
  const attComponent = Math.max(0, Math.min(1, (85 - student.avgAttendance) / 35));
  const attPoints = round2(attComponent * 100 * RISK_WEIGHTS.attendanceShortfall);

  // Feature 3: Active backlogs (each backlog adds 1/3 up to 3 backlogs)
  const backlogComponent = Math.max(0, Math.min(1, student.backlogCount / 3));
  const backlogPoints = round2(backlogComponent * 100 * RISK_WEIGHTS.activeBacklogs);

  const score = round2(Math.min(100, cgpaPoints + attPoints + backlogPoints));
  const level: 'Low' | 'Moderate' | 'High' = score >= 60 ? 'High' : score >= 30 ? 'Moderate' : 'Low';

  const factors: RiskFactor[] = [
    {
      feature: 'CGPA Deficit',
      weight: RISK_WEIGHTS.cgpaDeficit,
      rawValue: student.cgpa.toFixed(2),
      contribution: cgpaPoints,
      note:
        student.cgpa < 6.0
          ? 'Below 6.0 CGPA benchmark'
          : student.cgpa < 8.0
          ? 'Moderate headroom below 8.0'
          : 'Strong cumulative GPA',
    },
    {
      feature: 'Attendance Shortfall',
      weight: RISK_WEIGHTS.attendanceShortfall,
      rawValue: `${student.avgAttendance.toFixed(1)}%`,
      contribution: attPoints,
      note:
        student.avgAttendance < 75
          ? 'Below mandatory 75% threshold'
          : student.avgAttendance < 85
          ? 'Near 75% warning zone'
          : 'Healthy attendance buffer',
    },
    {
      feature: 'Active Backlogs',
      weight: RISK_WEIGHTS.activeBacklogs,
      rawValue: String(student.backlogCount),
      contribution: backlogPoints,
      note:
        student.backlogCount > 0
          ? `${student.backlogCount} pending course arrear${student.backlogCount === 1 ? '' : 's'}`
          : 'Zero active arrears',
    },
  ];

  return { score, level, factors };
}

/** Runs Cohort EDA, hygiene checks, outlier detection, and risk scoring on live summaries & marks. */
export function buildCohortAnalytics(
  summaries: StudentSummary[],
  marksByStudent: Map<number, MarkRecord[]>
): Omit<CohortAnalytics, 'treeTelemetry' | 'generatedAt' | 'dataSource'> {
  const cgpaStats = computeDescriptiveStats(summaries.map((s) => s.cgpa));
  const attendanceStats = computeDescriptiveStats(summaries.map((s) => s.avgAttendance));

  const allMarks: MarkRecord[] = [];
  for (const list of marksByStudent.values()) {
    allMarks.push(...list);
  }
  const marksStats = computeDescriptiveStats(allMarks.map((m) => m.total));

  // CGPA distribution buckets
  const bucketDefs: Array<{ label: string; test: (v: number) => boolean }> = [
    { label: '< 5.0', test: (v) => v < 5 },
    { label: '5.0–5.99', test: (v) => v >= 5 && v < 6 },
    { label: '6.0–6.99', test: (v) => v >= 6 && v < 7 },
    { label: '7.0–7.99', test: (v) => v >= 7 && v < 8 },
    { label: '8.0–8.99', test: (v) => v >= 8 && v < 9 },
    { label: '9.0–10.0', test: (v) => v >= 9 },
  ];
  const cgpaBuckets = bucketDefs.map((b) => ({
    bucket: b.label,
    count: summaries.filter((s) => b.test(s.cgpa)).length,
  }));

  // Subject-level distributions
  const marksByCourse = new Map<string, { code: string; name: string; items: MarkRecord[] }>();
  for (const m of allMarks) {
    const entry = marksByCourse.get(m.courseCode) ?? {
      code: m.courseCode,
      name: m.courseName,
      items: [],
    };
    entry.items.push(m);
    marksByCourse.set(m.courseCode, entry);
  }

  const subjectDistributions: SubjectDistribution[] = Array.from(marksByCourse.values())
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((group) => {
      const ds = computeDescriptiveStats(group.items.map((i) => i.total));
      const passed = group.items.filter((i) => i.status === 'Pass').length;
      return {
        courseCode: group.code,
        courseName: group.name,
        n: ds.n,
        mean: ds.mean,
        median: ds.median,
        stdDev: ds.stdDev,
        q1: ds.q1,
        q3: ds.q3,
        iqr: ds.iqr,
        min: ds.min,
        max: ds.max,
        passRate: ds.n > 0 ? round2((passed / ds.n) * 100) : 0,
      };
    });

  // Data hygiene audit across active records
  const hygieneIssues: HygieneIssue[] = [];
  const seenIds = new Map<string, number>();
  let normalizedIdCount = 0;

  for (const s of summaries) {
    const idCheck = inspectStudentId(s.rollNo);
    if (idCheck.wasNormalized) {
      normalizedIdCount += 1;
      hygieneIssues.push({
        severity: 'info',
        rollNo: s.rollNo,
        field: 'rollNo',
        message: `ID would normalize from "${s.rollNo}" to "${idCheck.normalized}".`,
      });
    }
    if (!idCheck.valid) {
      hygieneIssues.push({
        severity: 'error',
        rollNo: s.rollNo,
        field: 'rollNo',
        message: idCheck.reason ?? 'Invalid student ID format.',
      });
    }
    seenIds.set(idCheck.normalized, (seenIds.get(idCheck.normalized) ?? 0) + 1);

    const boundIssues = validateAcademicBounds({ cgpa: s.cgpa });
    for (const msg of boundIssues) {
      hygieneIssues.push({ severity: 'error', rollNo: s.rollNo, field: 'cgpa', message: msg });
    }
    if (!s.email || !s.email.includes('@')) {
      hygieneIssues.push({
        severity: 'warning',
        rollNo: s.rollNo,
        field: 'email',
        message: 'Missing or malformed email address.',
      });
    }
    const stMarks = marksByStudent.get(s.id) ?? [];
    if (stMarks.length === 0) {
      hygieneIssues.push({
        severity: 'warning',
        rollNo: s.rollNo,
        field: 'marks',
        message: 'No course marks recorded yet (excluded from GPA variance).',
      });
    }
    for (const m of stMarks) {
      const mIssues = validateAcademicBounds({ internal: m.internal, external: m.external });
      for (const msg of mIssues) {
        hygieneIssues.push({
          severity: 'error',
          rollNo: s.rollNo,
          field: `marks:${m.courseCode}`,
          message: msg,
        });
      }
    }
  }

  for (const [idKey, cnt] of seenIds.entries()) {
    if (cnt > 1) {
      hygieneIssues.push({
        severity: 'error',
        rollNo: idKey,
        field: 'rollNo',
        message: `Duplicate normalized student ID detected (${cnt} records).`,
      });
    }
  }

  // Outlier flags (z-score + IQR) and interpretable baseline risk scoring
  const cgpaStd = cgpaStats.stdDev;
  const attStd = attendanceStats.stdDev;

  const outlierRiskEntries: OutlierRiskEntry[] = summaries
    .map((s) => {
      const cgpaZScore = cgpaStd > 0 ? round2((s.cgpa - cgpaStats.mean) / cgpaStd) : 0;
      const attendanceZScore = attStd > 0 ? round2((s.avgAttendance - attendanceStats.mean) / attStd) : 0;

      const flags: string[] = [];
      if (Math.abs(cgpaZScore) >= Z_SCORE_OUTLIER_THRESHOLD) {
        flags.push(`CGPA Z-score (${cgpaZScore > 0 ? '+' : ''}${cgpaZScore})`);
      }
      if (
        cgpaStats.n >= 4 &&
        (s.cgpa < cgpaStats.lowerFence || s.cgpa > cgpaStats.upperFence)
      ) {
        flags.push(s.cgpa < cgpaStats.lowerFence ? 'CGPA IQR low' : 'CGPA IQR high');
      }
      if (Math.abs(attendanceZScore) >= Z_SCORE_OUTLIER_THRESHOLD) {
        flags.push(`Att. Z-score (${attendanceZScore > 0 ? '+' : ''}${attendanceZScore})`);
      }
      if (
        attendanceStats.n >= 4 &&
        (s.avgAttendance < attendanceStats.lowerFence || s.avgAttendance > attendanceStats.upperFence)
      ) {
        flags.push(s.avgAttendance < attendanceStats.lowerFence ? 'Att. IQR low' : 'Att. IQR high');
      }

      const risk = computeBaselineRisk({
        cgpa: s.cgpa,
        avgAttendance: s.avgAttendance,
        backlogCount: s.backlogCount,
      });

      return {
        studentId: s.id,
        rollNo: s.rollNo,
        name: s.name,
        departmentCode: s.departmentCode,
        batch: s.batch,
        cgpa: s.cgpa,
        avgAttendance: s.avgAttendance,
        backlogCount: s.backlogCount,
        cgpaZScore,
        attendanceZScore,
        isOutlier: flags.length > 0,
        outlierFlags: flags,
        riskScore: risk.score,
        riskLevel: risk.level,
        riskFactors: risk.factors,
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore || a.rollNo.localeCompare(b.rollNo));

  return {
    cohortSize: summaries.length,
    totalMarkEntries: allMarks.length,
    cgpaStats,
    attendanceStats,
    marksStats,
    cgpaBuckets,
    subjectDistributions,
    hygieneSummary: {
      recordsScanned: summaries.length,
      cleanRecords: summaries.length - new Set(hygieneIssues.filter((i) => i.severity === 'error').map((i) => i.rollNo)).size,
      normalizedIdCount,
      errorCount: hygieneIssues.filter((i) => i.severity === 'error').length,
      warningCount: hygieneIssues.filter((i) => i.severity === 'warning').length,
      issues: hygieneIssues.slice(0, 30),
    },
    riskWeights: RISK_WEIGHTS,
    outlierThresholds: {
      zScore: Z_SCORE_OUTLIER_THRESHOLD,
      iqrMultiplier: IQR_FENCE_MULTIPLIER,
    },
    outlierRiskEntries,
    disclaimer:
      `Educational & small-sample notice (n = ${summaries.length}): Z-scores, IQR fences, and baseline risk scores are transparent descriptive heuristics intended for classroom demonstration and advising awareness—not validated predictive models or automated disciplinary decisions.`,
  };
}
