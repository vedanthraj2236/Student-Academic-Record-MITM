import React, { useEffect, useState, useCallback } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GitBranch,
  Info,
  Plus,
  Search,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { apiRequest, buildQueryString } from '../lib/api.ts';
import { exportStudentsToExcel, exportStudentsToPdf } from '../lib/export.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { Avatar } from './Avatar.tsx';
import type {
  CohortAnalytics,
  DashboardStats,
  DescriptiveStats,
  StudentSummary,
  TreeSearchTrace,
} from '../types/index.ts';

interface DashboardViewProps {
  refreshKey: number;
  onSelectStudent: (id: number) => void;
  onAddStudent: () => void;
  onOpenBulkImport: () => void;
}

type RiskFilter = 'all' | 'outliers' | 'high' | 'moderate' | 'low';

function StatSummaryCard({
  label,
  unit,
  stats,
}: {
  label: string;
  unit?: string;
  stats: DescriptiveStats;
}) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{label}</p>
        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
          n = {stats.n}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
        <div>
          <p className="text-[10px] font-sans text-slate-500 dark:text-slate-400">Mean</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {stats.mean.toFixed(2)}{unit ?? ''}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-sans text-slate-500 dark:text-slate-400">Median</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {stats.median.toFixed(2)}{unit ?? ''}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-sans text-slate-500 dark:text-slate-400">Std Dev (s)</p>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {stats.stdDev.toFixed(2)}
          </p>
        </div>
      </div>
      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
        <span>Q1 {stats.q1.toFixed(2)}</span>
        <span>Q3 {stats.q3.toFixed(2)}</span>
        <span>IQR {stats.iqr.toFixed(2)}</span>
        <span>
          Range [{stats.min.toFixed(1)}, {stats.max.toFixed(1)}]
        </span>
      </div>
      <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-500">
        IQR fences: [{stats.lowerFence.toFixed(2)}, {stats.upperFence.toFixed(2)}]
      </p>
    </div>
  );
}

export function DashboardView({
  refreshKey,
  onSelectStudent,
  onAddStudent,
  onOpenBulkImport,
}: DashboardViewProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [analytics, setAnalytics] = useState<CohortAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [maskExportPii, setMaskExportPii] = useState(true);

  // Interactive BST lookup tracer
  const [traceInput, setTraceInput] = useState('4MH25IC043');
  const [traceResult, setTraceResult] = useState<TreeSearchTrace | null>(null);
  const [tracing, setTracing] = useState(false);

  // Outliers & Risk filters
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashData, analyticsData] = await Promise.all([
        apiRequest<DashboardStats>('/api/dashboard'),
        apiRequest<CohortAnalytics>('/api/analytics'),
      ]);
      setStats(dashData);
      setAnalytics(analyticsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats, refreshKey]);

  const handleTrace = async (e?: React.FormEvent, overrideId?: string) => {
    if (e) e.preventDefault();
    const target = (overrideId ?? traceInput).trim();
    if (!target) return;
    setTracing(true);
    try {
      const res = await apiRequest<TreeSearchTrace>(
        `/api/analytics/tree/trace${buildQueryString({ id: target })}`
      );
      setTraceResult(res);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Trace lookup failed.', 'error');
    } finally {
      setTracing(false);
    }
  };

  useEffect(() => {
    if (!analytics) return;
    void apiRequest<TreeSearchTrace>('/api/analytics/tree/trace?id=4MH25IC043')
      .then(setTraceResult)
      .catch(() => {
        // leave empty if unavailable
      });
  }, [analytics]);

  const handleExportAll = async (format: 'excel' | 'pdf') => {
    setExporting(true);
    try {
      const res = await apiRequest<{
        items: StudentSummary[];
        metadata?: { source?: string; exportedAt?: string };
      }>('/api/students/export-data?sortBy=cgpa&sortDir=desc');
      const exportOpts = {
        maskPrivacy: maskExportPii,
        source: res.metadata?.source,
        exportedAt: res.metadata?.exportedAt,
        filterSummary: 'Complete institutional cohort (sorted by CGPA desc)',
      };
      if (format === 'excel') {
        exportStudentsToExcel(res.items, 'academic_registry_all_students.xlsx', exportOpts);
        notify(
          `Exported ${res.items.length} student records to Excel${maskExportPii ? ' (PII masked)' : ''}.`,
          'success'
        );
      } else {
        exportStudentsToPdf(
          res.items,
          'Complete Institutional Directory',
          'academic_registry_all_students.pdf',
          exportOpts
        );
        notify(
          `Exported ${res.items.length} student records to PDF${maskExportPii ? ' (PII masked)' : ''}.`,
          'success'
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const gridStroke = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const tickColor = theme === 'dark' ? '#94A3B8' : '#475569';
  const tooltipBg = theme === 'dark' ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = theme === 'dark' ? '#334155' : '#E2E8F0';

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-80 rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
        <p className="text-sm font-medium text-red-700 dark:text-red-400">
          {error ?? 'Dashboard data unavailable.'}
        </p>
        <button
          type="button"
          onClick={() => void loadStats()}
          className="mt-4 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  const riskEntries = analytics?.outlierRiskEntries ?? [];
  const filteredRiskEntries = riskEntries.filter((entry) => {
    if (riskFilter === 'outliers') return entry.isOutlier;
    if (riskFilter === 'high') return entry.riskLevel === 'High';
    if (riskFilter === 'moderate') return entry.riskLevel === 'Moderate';
    if (riskFilter === 'low') return entry.riskLevel === 'Low';
    return true;
  });

  const outlierCount = riskEntries.filter((e) => e.isOutlier).length;
  const highRiskCount = riskEntries.filter((e) => e.riskLevel === 'High').length;
  const moderateRiskCount = riskEntries.filter((e) => e.riskLevel === 'Moderate').length;
  const lowRiskCount = riskEntries.filter((e) => e.riskLevel === 'Low').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Academic Dashboard & Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Institutional KPIs, Cohort EDA, BST telemetry, data hygiene audit, and outlier/risk screening.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={maskExportPii}
              onChange={(e) => setMaskExportPii(e.target.checked)}
              className="rounded border-slate-300 text-blue-900 focus:ring-blue-800"
            />
            Mask PII
          </label>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportAll('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportAll('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={onOpenBulkImport}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Bulk Import
              </button>
              <button
                type="button"
                onClick={onAddStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Student
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Students</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalStudents}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.studentsWithBacklogs} with active backlog{stats.studentsWithBacklogs === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Departments</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalDepartments}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.totalCourses} active courses
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Pass Percentage</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {stats.passPercentage.toFixed(1)}%
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Students with zero backlogs
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Institutional Mean</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {stats.averageCgpa.toFixed(2)}
            <span className="text-sm font-normal text-slate-400 ml-1">CGPA</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Avg. attendance {stats.averageAttendance.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Primary Charts row */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Average CGPA by Department
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
            Credit-weighted mean CGPA across all active batches
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.departmentBreakdown} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="code" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 10]} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="averageCgpa"
                  name="Avg CGPA"
                  fill={theme === 'dark' ? '#3B82F6' : '#1E3A8A'}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Grade Distribution
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-5">
            Count of course grades recorded across all students
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.gradeDistribution} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="grade" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="count"
                  name="Courses"
                  fill={theme === 'dark' ? '#60A5FA' : '#334155'}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Cohort EDA & Data Hygiene */}
      {analytics && (
        <>
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Cohort Exploratory Data Analysis (EDA)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Sample standard deviation (s), linear-interpolated quartiles (type 7), and Tukey 1.5×IQR fences
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                n = {analytics.cohortSize} students · {analytics.totalMarkEntries} mark rows
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <StatSummaryCard label="CGPA (0–10)" stats={analytics.cgpaStats} />
              <StatSummaryCard label="Attendance (%)" unit="%" stats={analytics.attendanceStats} />
              <StatSummaryCard label="Course Total Marks (0–100)" stats={analytics.marksStats} />
            </div>

            <div className="grid lg:grid-cols-12 gap-6 pt-2">
              <div className="lg:col-span-5">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                  CGPA Bucket Distribution (n = {analytics.cohortSize})
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.cgpaBuckets} margin={{ top: 4, right: 8, left: -18, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis dataKey="bucket" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: tooltipBg,
                          borderColor: tooltipBorder,
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey="count"
                        name="Students"
                        fill={theme === 'dark' ? '#10B981' : '#0F766E'}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-7 overflow-hidden">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
                  Subject Score Distributions (Top 10 by Course Code)
                </h3>
                <div className="max-h-52 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Course</th>
                        <th className="py-2 px-2 text-right">n</th>
                        <th className="py-2 px-2 text-right">Mean</th>
                        <th className="py-2 px-2 text-right">Med</th>
                        <th className="py-2 px-2 text-right">s</th>
                        <th className="py-2 px-2 text-right">IQR</th>
                        <th className="py-2 px-3 text-right">Pass %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                      {analytics.subjectDistributions.slice(0, 10).map((sub) => (
                        <tr key={sub.courseCode} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-1.5 px-3 font-sans">
                            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                              {sub.courseCode}
                            </span>{' '}
                            <span className="text-slate-500 dark:text-slate-400 truncate max-w-[160px] inline-block align-bottom">
                              {sub.courseName}
                            </span>
                          </td>
                          <td className="py-1.5 px-2 text-right">{sub.n}</td>
                          <td className="py-1.5 px-2 text-right">{sub.mean.toFixed(1)}</td>
                          <td className="py-1.5 px-2 text-right">{sub.median.toFixed(1)}</td>
                          <td className="py-1.5 px-2 text-right">{sub.stdDev.toFixed(1)}</td>
                          <td className="py-1.5 px-2 text-right">{sub.iqr.toFixed(1)}</td>
                          <td className="py-1.5 px-3 text-right">{sub.passRate.toFixed(0)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </section>

          {/* BST Tree Telemetry + Data Hygiene */}
          <div className="grid lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-blue-800 dark:text-blue-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    BST Structure Telemetry & Lookup Tracer
                  </h2>
                </div>
                <span
                  className={`text-xs font-medium ${
                    analytics.treeTelemetry.isSkewed
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {analytics.treeTelemetry.isSkewed ? 'Skewed' : 'Balanced'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Height / Ideal</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.treeTelemetry.height}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      / {analytics.treeTelemetry.idealHeight}
                    </span>
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Skew Ratio</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.treeTelemetry.skewRatio.toFixed(2)}×
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Root BF (L−R)</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.treeTelemetry.rootBalanceFactor > 0 ? '+' : ''}
                    {analytics.treeTelemetry.rootBalanceFactor}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Max Seq. Run</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.treeTelemetry.sequentialRunMax}
                  </p>
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 font-mono tabular-nums">
                <p>
                  Root: <strong className="text-slate-900 dark:text-slate-100">{analytics.treeTelemetry.rootKey ?? '—'}</strong> · Left subtree: {analytics.treeTelemetry.leftSubtreeSize} · Right subtree: {analytics.treeTelemetry.rightSubtreeSize} · Max |BF|: {analytics.treeTelemetry.maxAbsBalanceFactor} · Nodes: {analytics.treeTelemetry.nodeCount}
                </p>
                <p className="truncate">
                  In-order sample: {analytics.treeTelemetry.sortedSample.slice(0, 6).join(' < ')}
                </p>
              </div>

              {analytics.treeTelemetry.skewWarning && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{analytics.treeTelemetry.skewWarning}</span>
                </div>
              )}

              {/* Live trace input */}
              <form onSubmit={(e) => void handleTrace(e)} className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={traceInput}
                      onChange={(e) => setTraceInput(e.target.value)}
                      placeholder="Trace USN (e.g. 4MH25IC043, 4mh25ic002 gap)"
                      aria-label="Trace student ID in BST"
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-800"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={tracing}
                    className="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white disabled:opacity-60"
                  >
                    {tracing ? 'Tracing...' : 'Trace Path'}
                  </button>
                  {['4MH25IC001', '4MH25IC043', '4MH25IC002', '4MH25IC045'].map((sampleId) => (
                    <button
                      key={sampleId}
                      type="button"
                      onClick={() => {
                        setTraceInput(sampleId);
                        void handleTrace(undefined, sampleId);
                      }}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {sampleId}
                    </button>
                  ))}
                </div>

                {traceResult && (
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                      <span className={traceResult.found ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : 'text-amber-700 dark:text-amber-400 font-semibold'}>
                        {traceResult.normalizedKey}: {traceResult.found ? `Found (${traceResult.studentName ?? 'record'})` : 'Not found'}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {traceResult.comparisons} comparisons · {traceResult.hops} hops
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      {traceResult.path.map((step, i) => (
                        <React.Fragment key={`${step.nodeKey}-${i}`}>
                          <span
                            className={`px-1.5 py-0.5 rounded border ${
                              step.direction === 'match'
                                ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {step.nodeKey}
                            {step.direction === 'left' ? ' (L)' : step.direction === 'right' ? ' (R)' : step.direction === 'match' ? ' ✓' : ''}
                          </span>
                          {i < traceResult.path.length - 1 && <span className="text-slate-400">→</span>}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}
              </form>
            </section>

            <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Data Hygiene & Lineage Audit
                </h2>
                {analytics.hygieneSummary.errorCount === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Clean Records</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {analytics.hygieneSummary.cleanRecords} / {analytics.hygieneSummary.recordsScanned}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Errors / Warnings</p>
                  <p className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {analytics.hygieneSummary.errorCount} / {analytics.hygieneSummary.warningCount}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Source: <span className="text-slate-700 dark:text-slate-300">{analytics.dataSource}</span> · Normalized IDs needing cleanup: {analytics.hygieneSummary.normalizedIdCount} · Snapshot: {new Date(analytics.generatedAt).toLocaleString()}
              </p>

              {analytics.hygieneSummary.issues.length === 0 ? (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-300">
                  All scanned student IDs, CGPA values [0, 10], internal marks [0, 40], external marks [0, 60], and attendance entries pass hygiene validation with zero duplicates.
                </div>
              ) : (
                <ul className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                  {analytics.hygieneSummary.issues.map((issue, idx) => (
                    <li
                      key={`${issue.rollNo}-${issue.field}-${idx}`}
                      className={`rounded-lg border px-3 py-2 ${
                        issue.severity === 'error'
                          ? 'border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 text-red-800 dark:text-red-300'
                          : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <span className="font-mono font-semibold">{issue.rollNo}</span> ·{' '}
                      <span className="font-mono">{issue.field}</span>: {issue.message}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Outliers & Interpretable Baseline Risk Screening */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Outliers & Baseline Academic Risk Screening
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    Flags |Z| ≥ {analytics.outlierThresholds.zScore.toFixed(1)} or outside {analytics.outlierThresholds.iqrMultiplier}×IQR fences · Weights: CGPA Deficit {(analytics.riskWeights.cgpaDeficit * 100).toFixed(0)}%, Attendance Shortfall {(analytics.riskWeights.attendanceShortfall * 100).toFixed(0)}%, Active Backlogs {(analytics.riskWeights.activeBacklogs * 100).toFixed(0)}%
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {(
                    [
                      ['all', `All (${riskEntries.length})`],
                      ['outliers', `Outliers (${outlierCount})`],
                      ['high', `High Risk (${highRiskCount})`],
                      ['moderate', `Moderate (${moderateRiskCount})`],
                      ['low', `Low Risk (${lowRiskCount})`],
                    ] as [RiskFilter, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setRiskFilter(key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        riskFilter === key
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 flex items-start gap-2 text-xs text-blue-900 dark:text-blue-200">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{analytics.disclaimer}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 font-medium text-slate-600 dark:text-slate-400">
                    <th className="py-2.5 px-6">Student</th>
                    <th className="py-2.5 px-3 text-right">CGPA (Z)</th>
                    <th className="py-2.5 px-3 text-right">Att. % (Z)</th>
                    <th className="py-2.5 px-3 text-right">Backlogs</th>
                    <th className="py-2.5 px-3">Outlier Flags</th>
                    <th className="py-2.5 px-3 text-right">Risk Score</th>
                    <th className="py-2.5 px-6">Factor Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredRiskEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-6 text-center text-slate-500">
                        No students match the selected risk/outlier filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRiskEntries.map((entry) => (
                      <tr
                        key={entry.studentId}
                        onClick={() => onSelectStudent(entry.studentId)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-6 whitespace-nowrap">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {entry.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {entry.rollNo} · {entry.departmentCode} · {entry.batch}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {entry.cgpa.toFixed(2)}{' '}
                          <span className="text-slate-400">
                            ({entry.cgpaZScore > 0 ? '+' : ''}
                            {entry.cgpaZScore.toFixed(2)})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {entry.avgAttendance.toFixed(1)}%{' '}
                          <span className="text-slate-400">
                            ({entry.attendanceZScore > 0 ? '+' : ''}
                            {entry.attendanceZScore.toFixed(2)})
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {entry.backlogCount}
                        </td>
                        <td className="py-3 px-3">
                          {entry.outlierFlags.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {entry.outlierFlags.map((flag) => (
                                <span
                                  key={flag}
                                  className="px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-mono text-[10px] whitespace-nowrap"
                                >
                                  {flag}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              entry.riskLevel === 'High'
                                ? 'text-red-700 dark:text-red-400'
                                : entry.riskLevel === 'Moderate'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {entry.riskScore.toFixed(1)}
                          </span>{' '}
                          <span className="text-[11px] text-slate-500">({entry.riskLevel})</span>
                        </td>
                        <td className="py-3 px-6 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {entry.riskFactors
                            .map((f) => `${f.feature.split(' ')[0]}: +${f.contribution.toFixed(1)}`)
                            .join(' · ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Top Performers & Department Summary */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Top Performers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Highest-ranked students by cumulative GPA
            </p>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {stats.topPerformers.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectStudent(s.id)}
                className="w-full px-6 py-3.5 flex items-center gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <span className="w-5 text-xs font-mono font-semibold text-slate-400 tabular-nums shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <Avatar name={s.name} photoUrl={s.photoUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                    {s.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate tabular-nums">
                    {s.rollNo} · {s.departmentCode} · {s.batch}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
                    {s.cgpa.toFixed(2)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {s.avgAttendance.toFixed(0)}% att.
                  </p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Department Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enrollment and pass rates across units
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-6">Dept</th>
                  <th className="py-2.5 px-3 text-right">Students</th>
                  <th className="py-2.5 px-3 text-right">Pass %</th>
                  <th className="py-2.5 px-6 text-right">Att. %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {stats.departmentBreakdown.map((dept) => (
                  <tr key={dept.id}>
                    <td className="py-3 px-6">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{dept.code}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                        {dept.name}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {dept.studentCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {dept.passRate.toFixed(0)}%
                    </td>
                    <td className="py-3 px-6 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {dept.averageAttendance.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
