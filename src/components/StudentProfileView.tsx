import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  FileSpreadsheet,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api.ts';
import { exportStudentProfileToExcel, exportStudentProfileToPdf } from '../lib/export.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { Avatar } from './Avatar.tsx';
import {
  COLLEGE_METADATA,
  canUserEditCourse,
  getCourseMetaByCode,
} from '../lib/timetable.ts';
import type { Course, MarkRecord, StudentProfile, AttendanceRecord } from '../types/index.ts';

interface StudentProfileViewProps {
  studentId: number;
  courses: Course[];
  refreshKey: number;
  showBackButton: boolean;
  onBack: () => void;
  onEditStudent: (profile: StudentProfile) => void;
  onAddOrEditMark: (studentId: number, existing?: MarkRecord) => void;
  onAddOrEditAttendance: (studentId: number, existing?: AttendanceRecord) => void;
  onDataChanged: () => void;
}

export function StudentProfileView({
  studentId,
  courses,
  refreshKey,
  showBackButton,
  onBack,
  onEditStudent,
  onAddOrEditMark,
  onAddOrEditAttendance,
  onDataChanged,
}: StudentProfileViewProps) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { notify } = useToast();
  const isStaff = user?.role === 'admin' || user?.role === 'faculty';
  const editableCourseCount = courses.filter((c) => canUserEditCourse(user, c.code)).length;
  const canAddSubjectRecords = isStaff && editableCourseCount > 0;
  const isAdmin = user?.role === 'admin';

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<'subjects' | 'sgpa'>('subjects');

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<StudentProfile>(`/api/students/${studentId}`);
      setProfile(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load academic profile.');
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile, refreshKey]);

  const handleDeleteMark = async (mark: MarkRecord) => {
    if (!window.confirm(`Remove mark entry for ${mark.courseCode} (Sem ${mark.semester})?`)) return;
    try {
      await apiRequest(`/api/marks/${mark.id}`, { method: 'DELETE' });
      notify(`Removed ${mark.courseCode} mark entry.`, 'success');
      onDataChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete mark entry.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
        <p className="text-sm font-medium text-red-700 dark:text-red-400">
          {error ?? 'Student academic profile could not be loaded.'}
        </p>
        {showBackButton && (
          <button
            type="button"
            onClick={onBack}
            className="mt-4 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            Back to search
          </button>
        )}
      </div>
    );
  }

  const backlogs = profile.marks.filter((m) => m.status === 'Fail');
  const subjectChartData = profile.marks.map((m) => ({
    code: m.courseCode,
    name: m.courseName,
    Internal: m.internal,
    External: m.external,
    Total: m.total,
  }));
  const sgpaChartData = profile.semesters.map((s) => ({
    semester: `Sem ${s.semester}`,
    SGPA: s.sgpa,
  }));

  const gridStroke = theme === 'dark' ? '#1E293B' : '#E2E8F0';
  const tickColor = theme === 'dark' ? '#94A3B8' : '#475569';
  const tooltipBg = theme === 'dark' ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = theme === 'dark' ? '#334155' : '#E2E8F0';

  return (
    <div className="space-y-6">
      {/* Top navigation & export bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {showBackButton && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to search results
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onEditStudent(profile)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Profile
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              exportStudentProfileToExcel(profile);
              notify('Transcript exported to Excel.', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => {
              exportStudentProfileToPdf(profile);
              notify('Official transcript PDF downloaded.', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download PDF
          </button>
        </div>
      </div>

      {/* Personal details header */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <Avatar name={profile.name} photoUrl={profile.photoUrl} size="xl" />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-900 dark:text-blue-400">
              {COLLEGE_METADATA.name}
            </p>
            <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {profile.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="font-mono font-medium text-slate-900 dark:text-slate-200">
                {profile.rollNo}
              </span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>{profile.departmentName}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Batch {profile.batch}</span>
              <span className="mx-2" aria-hidden="true">·</span>
              <span>Semester {profile.currentSemester}</span>
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-y-2 gap-x-6 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Mail className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                {profile.email}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                {profile.phone}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                DOB: {profile.dob} · {profile.gender}
              </span>
              {profile.address && (
                <span className="inline-flex items-center gap-1.5 truncate">
                  <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  {profile.address}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Summary KPI row separated by hairlines (zero nested cards) */}
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Cumulative GPA</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {profile.cgpa.toFixed(2)}
              <span className="text-sm font-normal text-slate-400 ml-1">/ 10.00</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Credits Earned</p>
            <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {profile.totalCreditsEarned}
              <span className="text-sm font-normal text-slate-400 ml-1">
                / {profile.totalCreditsAttempted}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Average Attendance</p>
            <p
              className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
                profile.avgAttendance < 75
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {profile.avgAttendance.toFixed(1)}%
            </p>
            {profile.avgAttendance < 75 && (
              <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">Below 75% threshold</p>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Backlog / Arrear Status</p>
            <p
              className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
                backlogs.length > 0
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {backlogs.length === 0 ? 'Clear' : `${backlogs.length} Active`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {backlogs.length === 0
                ? 'No pending arrears'
                : backlogs.map((b) => b.courseCode).join(', ')}
            </p>
          </div>
        </div>
      </section>

      {/* Performance chart */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Academic Performance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {chartMode === 'subjects'
                ? 'Subject-wise breakdown of internal (40) and external (60) scores'
                : 'Semester-wise GPA progression across completed terms'}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
            <button
              type="button"
              onClick={() => setChartMode('subjects')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                chartMode === 'subjects'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              By Subject
            </button>
            <button
              type="button"
              onClick={() => setChartMode('sgpa')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                chartMode === 'sgpa'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              SGPA Trend
            </button>
          </div>
        </div>

        {profile.marks.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No marks recorded yet to plot performance.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'subjects' ? (
                <BarChart data={subjectChartData} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="code" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Internal" stackId="a" fill="#1E3A8A" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="External" stackId="a" fill="#60A5FA" radius={[4, 4, 0, 0]} />
                </BarChart>
              ) : (
                <LineChart data={sgpaChartData} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="semester" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 10]} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="SGPA"
                    stroke={theme === 'dark' ? '#60A5FA' : '#1E3A8A'}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: theme === 'dark' ? '#60A5FA' : '#1E3A8A' }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Semester-wise Marks Tables */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Semester-wise Marks & Grades
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              10-point credit-weighted grading scale (internal max 40, external max 60)
            </p>
          </div>
          {canAddSubjectRecords && (
            <button
              type="button"
              onClick={() => onAddOrEditMark(profile.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add / Update Marks
            </button>
          )}
        </div>

        {profile.semesters.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No semester marks have been recorded for this student yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {profile.semesters.map((sem) => (
              <div key={sem.semester}>
                <div className="px-6 py-3 bg-slate-50/80 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Semester {sem.semester}
                  </span>
                  <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                    <span>{sem.totalCredits} credits</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      SGPA: {sem.sgpa.toFixed(2)}
                    </span>
                    {sem.failedCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-red-700 dark:text-red-400 font-medium">
                          {sem.failedCount} Backlog{sem.failedCount === 1 ? '' : 's'}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-6">Code</th>
                        <th className="py-2.5 px-4">Course Title</th>
                        <th className="py-2.5 px-4 text-right">Credits</th>
                        <th className="py-2.5 px-4 text-right">Internal</th>
                        <th className="py-2.5 px-4 text-right">External</th>
                        <th className="py-2.5 px-4 text-right">Total</th>
                        <th className="py-2.5 px-4 text-right">Grade</th>
                        <th className="py-2.5 px-4">Status</th>
                        {isStaff && <th className="py-2.5 px-6 text-right">Edit</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {sem.courses.map((m) => {
                        const rowEditable = canUserEditCourse(user, m.courseCode);
                        const ownerMeta = getCourseMetaByCode(m.courseCode);
                        return (
                          <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                            <td className="py-3 px-6 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              {m.courseCode}
                            </td>
                            <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                              {m.courseName}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              {m.credits}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {m.internal}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {m.external}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                              {m.total}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {m.grade}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {m.status === 'Pass' ? (
                                <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                  Pass
                                </span>
                              ) : (
                                <span className="text-xs font-medium text-red-700 dark:text-red-400">
                                  Fail (Arrear)
                                </span>
                              )}
                            </td>
                            {isStaff && (
                              <td className="py-3 px-6 text-right whitespace-nowrap">
                                {rowEditable ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => onAddOrEditMark(profile.id, m)}
                                      aria-label={`Edit mark for ${m.courseCode}`}
                                      className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteMark(m)}
                                      aria-label={`Delete mark for ${m.courseCode}`}
                                      className="p-1.5 rounded text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <span
                                    title={`Only ${ownerMeta?.faculty ?? 'Administrator'} can edit ${m.courseCode}`}
                                    className="text-[11px] font-mono text-slate-400 dark:text-slate-500"
                                  >
                                    Read-only{ownerMeta ? ` · ${ownerMeta.initials}` : ''}
                                  </span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Attendance summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Attendance Summary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Minimum required attendance per course is 75%.
            </p>
          </div>
          {canAddSubjectRecords && (
            <button
              type="button"
              onClick={() => onAddOrEditAttendance(profile.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Update Attendance
            </button>
          )}
        </div>

        {profile.attendance.length === 0 ? (
          <div className="py-10 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No attendance entries recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-6">Course</th>
                  <th className="py-2.5 px-4 text-right">Attended</th>
                  <th className="py-2.5 px-4 w-56">Progress</th>
                  <th className="py-2.5 px-4 text-right">Percentage</th>
                  <th className="py-2.5 px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {profile.attendance.map((a) => {
                  const low = a.percentage < 75;
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-6">
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 mr-2">
                          {a.courseCode}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {a.courseName}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {a.classesAttended} / {a.classesTotal}
                      </td>
                      <td className="py-3 px-4">
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              low
                                ? 'bg-amber-500 dark:bg-amber-400'
                                : 'bg-blue-900 dark:bg-blue-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, a.percentage))}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium tabular-nums">
                        {a.percentage.toFixed(1)}%
                      </td>
                      <td className="py-3 px-6 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-medium ${
                              low
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {low ? 'Shortage (<75%)' : 'Satisfactory'}
                          </span>
                          {isStaff && (
                            canUserEditCourse(user, a.courseCode) ? (
                              <button
                                type="button"
                                onClick={() => onAddOrEditAttendance(profile.id, a)}
                                aria-label={`Edit attendance for ${a.courseCode}`}
                                className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                                Read-only
                              </span>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
