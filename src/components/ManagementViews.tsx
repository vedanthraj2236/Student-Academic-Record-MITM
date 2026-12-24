import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { Modal } from './Modal.tsx';
import { formatRoleLabel } from '../lib/utils.ts';
import {
  COLLEGE_METADATA,
  COHORT_METADATA,
  SEM3_COURSES_META,
  SEM3_TIMETABLE,
  TIMETABLE_SLOTS,
  getCourseOwnerEmails,
} from '../lib/timetable.ts';
import type {
  Course,
  Department,
  ManagedUser,
  PaginatedStudents,
  StudentSummary,
  UserRole,
} from '../types/index.ts';

// ---------------------------------------------------------------------------
// 1. Gradebook (Quick Marks & Attendance Entry)
// ---------------------------------------------------------------------------
interface GradebookViewProps {
  courses: Course[];
  onDataChanged: () => void;
}

export function GradebookView({ courses, onDataChanged }: GradebookViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const [students, setStudents] = useState<StudentSummary[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [semester, setSemester] = useState(3);
  const [internal, setInternal] = useState(32);
  const [external, setExternal] = useState(48);
  const [attended, setAttended] = useState(42);
  const [totalClasses, setTotalClasses] = useState(48);
  const [savingMark, setSavingMark] = useState(false);
  const [savingAtt, setSavingAtt] = useState(false);

  useEffect(() => {
    void apiRequest<PaginatedStudents>('/api/students?limit=100&sortBy=roll_no&sortDir=asc').then((res) => {
      setStudents(res.items);
      if (res.items[0]) setSelectedStudentId(String(res.items[0].id));
    });
  }, []);

  useEffect(() => {
    if (courses.length === 0) {
      setSelectedCourseId('');
      return;
    }
    const stillValid = courses.some((c) => String(c.id) === selectedCourseId);
    if (!stillValid) {
      setSelectedCourseId(String(courses[0].id));
      setSemester(courses[0].semester);
    }
  }, [courses, selectedCourseId]);

  const handleSaveMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !selectedCourseId) return;
    setSavingMark(true);
    try {
      await apiRequest('/api/marks', {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(selectedStudentId),
          courseId: Number(selectedCourseId),
          semester: Number(semester),
          internal: Number(internal),
          external: Number(external),
        }),
      });
      notify('Marks saved and CGPA updated.', 'success');
      onDataChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save marks.', 'error');
    } finally {
      setSavingMark(false);
    }
  };

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId || !selectedCourseId) return;
    setSavingAtt(true);
    try {
      await apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(selectedStudentId),
          courseId: Number(selectedCourseId),
          classesAttended: Number(attended),
          classesTotal: Number(totalClasses),
        }),
      });
      notify('Attendance updated.', 'success');
      onDataChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update attendance.', 'error');
    } finally {
      setSavingAtt(false);
    }
  };

  const selectedStudent = students.find((s) => String(s.id) === selectedStudentId);
  const availableCourses = selectedStudent
    ? courses.filter((c) => c.departmentId === selectedStudent.departmentId)
    : courses;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Marks & Attendance Entry
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Record internal/external exam marks and course attendance. Grades and GPA recalculate automatically.
        </p>
      </div>

      {user?.role === 'admin' ? (
        <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-2.5 text-xs text-blue-900 dark:text-blue-200">
          Administrator access: you may update marks and attendance for all courses.
        </div>
      ) : courses.length > 0 ? (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          Subject-scoped faculty access: you may only modify{' '}
          <strong className="font-mono">{courses.map((c) => c.code).join(', ')}</strong>. All other subjects are read-only and protected server-side.
        </div>
      ) : (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          No subjects are currently assigned to your faculty account for editing. Contact the administrator to link your subject code.
        </div>
      )}

      {/* Shared selector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Select Student
          </label>
          <select
            value={selectedStudentId}
            onChange={(e) => {
              const sid = e.target.value;
              setSelectedStudentId(sid);
              const st = students.find((s) => String(s.id) === sid);
              if (st) {
                const match = courses.find((c) => c.departmentId === st.departmentId);
                if (match) {
                  setSelectedCourseId(String(match.id));
                  setSemester(match.semester);
                }
              }
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
          >
            {students.map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.rollNo} — {s.name} ({s.departmentCode})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Select Course
          </label>
          <select
            value={selectedCourseId}
            disabled={availableCourses.length === 0}
            onChange={(e) => {
              const cid = e.target.value;
              setSelectedCourseId(cid);
              const c = courses.find((x) => String(x.id) === cid);
              if (c) setSemester(c.semester);
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
          >
            {availableCourses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.code} — {c.name} (Sem {c.semester}, {c.credits} cr)
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSaveMark}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Update Course Marks
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Semester
              </label>
              <select
                value={String(semester)}
                onChange={(e) => setSemester(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={String(s)}>
                    Sem {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Internal (0–40)
              </label>
              <input
                type="number"
                min="0"
                max="40"
                required
                value={internal}
                onChange={(e) => setInternal(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                External (0–60)
              </label>
              <input
                type="number"
                min="0"
                max="60"
                required
                value={external}
                onChange={(e) => setExternal(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Total: {Math.min(100, internal + external)} / 100 · Pass requires total ≥ 40 and external ≥ 21
          </p>
          <button
            type="submit"
            disabled={savingMark || !selectedStudentId || !selectedCourseId}
            className="px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white disabled:opacity-60"
          >
            {savingMark ? 'Saving...' : 'Save Marks'}
          </button>
        </form>

        <form
          onSubmit={handleSaveAttendance}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Update Course Attendance
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Classes Attended
              </label>
              <input
                type="number"
                min="0"
                max={totalClasses}
                required
                value={attended}
                onChange={(e) => setAttended(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Total Classes Held
              </label>
              <input
                type="number"
                min="1"
                max="500"
                required
                value={totalClasses}
                onChange={(e) => setTotalClasses(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
              />
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Attendance:{' '}
            {totalClasses > 0 ? ((attended / totalClasses) * 100).toFixed(1) : '0.0'}%
          </p>
          <button
            type="submit"
            disabled={savingAtt || !selectedStudentId || !selectedCourseId}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 disabled:opacity-60"
          >
            {savingAtt ? 'Saving...' : 'Save Attendance'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Departments & Courses Management
// ---------------------------------------------------------------------------
interface CoursesViewProps {
  departments: Department[];
  courses: Course[];
  onDataChanged: () => void;
}

export function CoursesView({ departments, courses, onDataChanged }: CoursesViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [deptFilter, setDeptFilter] = useState('');
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [deptModalOpen, setDeptModalOpen] = useState(false);

  // Course form state
  const [cCode, setCCode] = useState('');
  const [cName, setCName] = useState('');
  const [cCredits, setCCredits] = useState(4);
  const [cDeptId, setCDeptId] = useState('');
  const [cSem, setCSem] = useState(1);

  // Dept form state
  const [dCode, setDCode] = useState('');
  const [dName, setDName] = useState('');
  const [dHead, setDHead] = useState('');

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/courses', {
        method: 'POST',
        body: JSON.stringify({
          code: cCode.trim(),
          name: cName.trim(),
          credits: Number(cCredits),
          departmentId: Number(cDeptId || departments[0]?.id),
          semester: Number(cSem),
        }),
      });
      notify(`Added course ${cCode.toUpperCase()}.`, 'success');
      setCourseModalOpen(false);
      setCCode('');
      setCName('');
      onDataChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to add course.', 'error');
    }
  };

  const handleDeleteCourse = async (course: Course) => {
    if (!window.confirm(`Delete course ${course.code} — ${course.name}?`)) return;
    try {
      await apiRequest(`/api/courses/${course.id}`, { method: 'DELETE' });
      notify(`Deleted course ${course.code}.`, 'success');
      onDataChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete course.', 'error');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/departments', {
        method: 'POST',
        body: JSON.stringify({ code: dCode.trim(), name: dName.trim(), headName: dHead.trim() }),
      });
      notify(`Created department ${dCode.toUpperCase()}.`, 'success');
      setDeptModalOpen(false);
      setDCode('');
      setDName('');
      setDHead('');
      onDataChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create department.', 'error');
    }
  };

  const visibleCourses = deptFilter
    ? courses.filter((c) => String(c.departmentId) === deptFilter)
    : courses;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Departments & Courses
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Academic catalog across departments, credit weights, and assigned semesters.
          </p>
        </div>
        {isAdmin && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDeptModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Department
            </button>
            <button
              type="button"
              onClick={() => {
                setCDeptId(departments[0] ? String(departments[0].id) : '');
                setCourseModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Course
            </button>
          </div>
        )}
      </div>

      {/* Departments grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {departments.map((d) => {
          const active = deptFilter === String(d.id);
          return (
            <button
              key={d.id}
              type="button"
              onClick={() => setDeptFilter(active ? '' : String(d.id))}
              className={`text-left rounded-xl border p-4 transition-colors ${
                active
                  ? 'border-blue-800 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/50'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <p className="font-mono text-xs font-semibold text-blue-900 dark:text-blue-400">
                {d.code}
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                {d.name}
              </p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                {d.headName}
              </p>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                {d.studentCount ?? 0} students · {d.courseCount ?? 0} courses
              </p>
            </button>
          );
        })}
      </div>

      {/* Courses table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Course Catalog ({visibleCourses.length})
          </h2>
          {deptFilter && (
            <button
              type="button"
              onClick={() => setDeptFilter('')}
              className="text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline"
            >
              Show all departments
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-6">Code</th>
                <th className="py-2.5 px-4">Course Title</th>
                <th className="py-2.5 px-4">Department</th>
                <th className="py-2.5 px-4 text-right">Semester</th>
                <th className="py-2.5 px-4 text-right">Credits</th>
                {isAdmin && <th className="py-2.5 px-6 text-right">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {visibleCourses.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="py-3 px-6 font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                    {c.code}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                    {c.name}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {c.departmentCode} · {c.departmentName}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {c.semester}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {c.credits}
                  </td>
                  {isAdmin && (
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDeleteCourse(c)}
                        aria-label={`Delete ${c.code}`}
                        className="p-1.5 rounded text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={courseModalOpen} onClose={() => setCourseModalOpen(false)} title="Add Course">
        <form onSubmit={handleCreateCourse} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Course Code</label>
              <input
                required
                value={cCode}
                onChange={(e) => setCCode(e.target.value)}
                placeholder="CS501"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Credits</label>
              <input
                type="number"
                min="1"
                max="8"
                required
                value={cCredits}
                onChange={(e) => setCCredits(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Course Name</label>
            <input
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Distributed Systems"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Department</label>
              <select
                value={cDeptId}
                onChange={(e) => setCDeptId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Semester</label>
              <select
                value={String(cSem)}
                onChange={(e) => setCSem(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={String(s)}>
                    Sem {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setCourseModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-medium">
              Create Course
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={deptModalOpen} onClose={() => setDeptModalOpen(false)} title="Add Department">
        <form onSubmit={handleCreateDept} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Code</label>
              <input
                required
                value={dCode}
                onChange={(e) => setDCode(e.target.value)}
                placeholder="IT"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium mb-1">Department Name</label>
              <input
                required
                value={dName}
                onChange={(e) => setDName(e.target.value)}
                placeholder="Information Technology"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Head of Department</label>
            <input
              required
              value={dHead}
              onChange={(e) => setDHead(e.target.value)}
              placeholder="Dr. Alan Mercer"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setDeptModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-medium">
              Create Department
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Users & Roles Management (Admin only)
// ---------------------------------------------------------------------------
export function UsersView() {
  const { user: currentUser } = useAuth();
  const { notify } = useToast();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('faculty');

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<ManagedUser[]>('/api/users');
      setUsers(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load users.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password, role }),
      });
      notify(`Created ${role} account for ${name}.`, 'success');
      setModalOpen(false);
      setName('');
      setEmail('');
      setPassword('');
      void loadUsers();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create user.', 'error');
    }
  };

  const handleRoleChange = async (u: ManagedUser, nextRole: UserRole) => {
    try {
      await apiRequest(`/api/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ role: nextRole }),
      });
      notify(`Updated ${u.name}'s role to ${formatRoleLabel(nextRole)}.`, 'success');
      void loadUsers();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update role.', 'error');
    }
  };

  const handleDelete = async (u: ManagedUser) => {
    if (!window.confirm(`Delete account for ${u.name} (${u.email})?`)) return;
    try {
      await apiRequest(`/api/users/${u.id}`, { method: 'DELETE' });
      notify(`Removed user ${u.email}.`, 'success');
      void loadUsers();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete user.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Users & Roles
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage authorized accounts across Administrator, Faculty/Staff, and Student roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add User
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-medium text-slate-600 dark:text-slate-400">
                <th className="py-3 px-6">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Linked Record</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                    Loading user accounts...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-6 font-medium text-slate-900 dark:text-slate-100">
                      {u.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{u.email}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {u.linkedRollNo ?? '—'}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        disabled={u.id === currentUser?.id}
                        onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                        className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium disabled:opacity-60"
                      >
                        <option value="admin">Administrator</option>
                        <option value="faculty">Faculty / Staff</option>
                        <option value="student">Student</option>
                      </select>
                    </td>
                    <td className="py-3 px-6 text-right">
                      {u.id !== currentUser?.id && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(u)}
                          aria-label={`Delete ${u.email}`}
                          className="p-1.5 rounded text-slate-400 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create User Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email Address</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="admin">Administrator</option>
                <option value="faculty">Faculty / Staff</option>
                <option value="student">Student</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Password *</label>
              <input
                required
                minLength={6}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
          </div>
          <div className="pt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-medium">
              Create Account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. API & Database Schema Reference View
// ---------------------------------------------------------------------------
const ENDPOINTS = [
  ['POST', '/api/auth/login', 'Public', 'Authenticate with email/password and receive signed JWT'],
  ['GET', '/api/auth/me', 'Authenticated', 'Verify Bearer JWT and return active user profile'],
  ['GET', '/api/dashboard', 'Admin, Faculty', 'KPI totals, top performers, department & grade breakdown'],
  ['GET', '/api/analytics', 'Admin, Faculty', 'Cohort EDA, hygiene audit, tree telemetry, outliers & baseline risk'],
  ['GET', '/api/analytics/tree', 'Admin, Faculty', 'BST height, balance factor, skew ratio & sample traversal orders'],
  ['GET', '/api/analytics/tree/trace', 'Admin, Faculty', 'Live BST search trace (?id=25IC041) with comparisons & hops'],
  ['GET', '/api/students/suggestions', 'Admin, Faculty', 'Live autocomplete suggestions (?q=)'],
  ['GET', '/api/students', 'All roles', 'Search, BST in-order roll_no sort, filter & paginate (Students self only)'],
  ['GET', '/api/students/export-data', 'Admin, Faculty', 'Unpaginated filtered records with lineage metadata for exports'],
  ['GET', '/api/students/:id', 'Owner / Staff', 'Full profile, semester SGPA/CGPA, marks, attendance'],
  ['POST', '/api/students', 'Admin', 'Create student record with ID normalization & BST duplicate check'],
  ['PUT', '/api/students/:id', 'Admin', 'Update student record and sync BST key'],
  ['DELETE', '/api/students/:id', 'Admin', 'Delete student and return BST delete case (leaf / 1-child / 2-child)'],
  ['POST', '/api/students/bulk-import', 'Admin', 'Batch import validated CSV/Excel rows with hygiene warnings'],
  ['POST', '/api/marks', 'Admin / Assigned Faculty', 'Add/update marks only for subjects assigned to the signed-in teacher'],
  ['DELETE', '/api/marks/:id', 'Admin / Assigned Faculty', 'Delete a mark entry only for subjects assigned to the signed-in teacher'],
  ['POST', '/api/attendance', 'Admin / Assigned Faculty', 'Add/update attendance only for subjects assigned to the signed-in teacher'],
  ['GET', '/api/departments', 'Authenticated', 'List departments with student and course counts'],
  ['POST', '/api/departments', 'Admin', 'Create a department'],
  ['GET', '/api/courses', 'Authenticated', 'List courses with department & semester filters'],
  ['POST', '/api/courses', 'Admin', 'Create a course'],
  ['DELETE', '/api/courses/:id', 'Admin', 'Delete a course'],
  ['GET', '/api/users', 'Admin', 'List user accounts and linked roll numbers'],
  ['POST', '/api/users', 'Admin', 'Create a bcrypt-hashed user account'],
  ['PUT', '/api/users/:id', 'Admin', 'Update user role or password'],
  ['DELETE', '/api/users/:id', 'Admin', 'Delete user account'],
];

export function DocsView() {
  const [loginRows, setLoginRows] = useState<
    { usn: string; name: string; email: string; batch: string; semester: number }[]
  >([]);
  const [dirSearch, setDirSearch] = useState('');

  useEffect(() => {
    void apiRequest<
      { usn: string; name: string; email: string; batch: string; semester: number }[]
    >('/api/cohort/login-directory')
      .then(setLoginRows)
      .catch(() => {
        // leave empty if unavailable
      });
  }, []);

  const filteredDir = loginRows.filter((row) => {
    const q = dirSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      row.usn.toLowerCase().includes(q) ||
      row.name.toLowerCase().includes(q) ||
      row.email.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Official College Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 text-center space-y-1">
        <p className="text-lg sm:text-xl font-bold tracking-wide text-blue-950 dark:text-blue-200 uppercase">
          {COLLEGE_METADATA.name}
        </p>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {COLLEGE_METADATA.affiliation} · {COLLEGE_METADATA.accreditation}
        </p>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 pt-0.5">
          {COLLEGE_METADATA.department}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
          {COHORT_METADATA.semesterLabel} ({COHORT_METADATA.branch}) · {COHORT_METADATA.session} · Class Room:{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {COHORT_METADATA.room}
          </span>
        </p>
      </div>

      {/* Weekly Timetable */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Class Time Table (Monday – Friday, 9:00 AM – 4:00 PM)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tea Break 11:00 to 11:25 · Lunch Break 1:15 to 2:00 · Room {COHORT_METADATA.room}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            USN gaps absent: {COHORT_METADATA.missingUsnGaps.join(', ')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-center border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 font-medium text-slate-700 dark:text-slate-300">
                <th className="py-3 px-4 text-left whitespace-nowrap border-r border-slate-200 dark:border-slate-800">
                  Day
                </th>
                {TIMETABLE_SLOTS.map((slot) => (
                  <th
                    key={slot.id}
                    className={`py-2.5 px-2.5 whitespace-nowrap border-r last:border-r-0 border-slate-200 dark:border-slate-800 ${
                      slot.isBreak ? 'bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-300' : ''
                    }`}
                  >
                    <div className="font-semibold">{slot.isBreak ? slot.time : slot.label}</div>
                    {!slot.isBreak && (
                      <div className="font-mono text-[10px] font-normal opacity-80">{slot.time}</div>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {SEM3_TIMETABLE.map((row, rowIdx) => (
                <tr key={row.day}>
                  <td className="py-3 px-4 text-left font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap border-r border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40">
                    {row.day}
                  </td>
                  {row.entries.map((entry, entryIdx) => {
                    if (entry.isBreak) {
                      if (rowIdx > 0) return null;
                      return (
                        <td
                          key={`break-${entryIdx}`}
                          rowSpan={SEM3_TIMETABLE.length}
                          className="px-2 py-3 bg-amber-50/60 dark:bg-amber-950/25 text-amber-900 dark:text-amber-300 font-medium border-r border-slate-200 dark:border-slate-800 align-middle"
                        >
                          <div className="text-[11px] font-semibold tracking-wide [writing-mode:vertical-rl] rotate-180 mx-auto whitespace-nowrap">
                            {entry.label}
                          </div>
                        </td>
                      );
                    }
                    return (
                      <td
                        key={`${row.day}-${entryIdx}`}
                        colSpan={entry.colSpan ?? 1}
                        className={`py-2.5 px-2.5 border-r last:border-r-0 border-slate-200 dark:border-slate-800 align-middle ${
                          entry.isLab
                            ? 'bg-blue-50/80 dark:bg-blue-950/40 text-blue-950 dark:text-blue-200'
                            : entry.isMentoring
                            ? 'bg-slate-50/80 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {entry.code && (
                          <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {entry.code}
                          </div>
                        )}
                        <div className={`text-[11px] leading-tight mt-0.5 ${entry.isLab ? 'font-bold' : 'font-semibold'}`}>
                          {entry.label}
                        </div>
                        {entry.faculty && (
                          <div className="font-mono text-[10px] text-slate-600 dark:text-slate-400 mt-0.5">
                            {entry.faculty}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Course & Faculty Directory */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Semester III Courses, Faculty & Edit Permissions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Only the assigned teacher(s) below (or Administrator) can modify marks and attendance for each subject.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-6">Code</th>
                <th className="py-2.5 px-3">Short</th>
                <th className="py-2.5 px-3">Subject Title</th>
                <th className="py-2.5 px-3">Faculty (Initials)</th>
                <th className="py-2.5 px-3">Authorized Edit Account(s)</th>
                <th className="py-2.5 px-6 text-right">Credits</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {SEM3_COURSES_META.map((c) => {
                const owners = getCourseOwnerEmails(c.code);
                return (
                  <tr key={c.code}>
                    <td className="py-2.5 px-6 font-mono font-semibold text-blue-900 dark:text-blue-400 whitespace-nowrap">
                      {c.code}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {c.shortCode}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                      <div>{c.name}</div>
                      {c.labNote && (
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 mt-0.5">
                          {c.labNote}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                      {c.faculty} <span className="font-mono text-slate-400">({c.initials})</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {owners.length > 0 ? owners.join(', ') : 'Admin only'}
                    </td>
                    <td className="py-2.5 px-6 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {c.credits}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Generated Student Login Directory */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Student Login Helper ({filteredDir.length} / {loginRows.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Generated email format: lowercase name without spaces/dots + @gmail.com · Password: USN (case-insensitive)
            </p>
          </div>
          <input
            type="text"
            value={dirSearch}
            onChange={(e) => setDirSearch(e.target.value)}
            placeholder="Filter USN, name, or email..."
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-blue-800 w-full sm:w-64"
          />
        </div>
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-400 sticky top-0">
              <tr>
                <th className="py-2 px-6">USN</th>
                <th className="py-2 px-3">Student Name</th>
                <th className="py-2 px-3">Generated Email</th>
                <th className="py-2 px-6">Initial Password</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredDir.map((row) => (
                <tr key={row.usn}>
                  <td className="py-2 px-6 font-mono font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                    {row.usn}
                  </td>
                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100">
                    {row.name}
                  </td>
                  <td className="py-2 px-3 font-mono text-blue-900 dark:text-blue-400">
                    {row.email}
                  </td>
                  <td className="py-2 px-6 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {row.usn}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            REST API Endpoints
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-6">Method</th>
                <th className="py-2.5 px-4">Endpoint</th>
                <th className="py-2.5 px-4">Access</th>
                <th className="py-2.5 px-6">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {ENDPOINTS.map(([method, endpoint, access, desc]) => (
                <tr key={`${method}-${endpoint}`}>
                  <td className="py-2.5 px-6 font-mono text-xs font-semibold text-blue-900 dark:text-blue-400">
                    {method}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-900 dark:text-slate-100">
                    {endpoint}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {access}
                  </td>
                  <td className="py-2.5 px-6 text-xs text-slate-600 dark:text-slate-400">
                    {desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Relational Tables
          </h2>
          <ul className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400">
            <li><strong className="font-mono text-slate-900 dark:text-slate-100">users</strong> — id, uid, name, email, role, photo_url, created_at</li>
            <li><strong className="font-mono text-slate-900 dark:text-slate-100">departments</strong> — id, code, name, head_name</li>
            <li><strong className="font-mono text-slate-900 dark:text-slate-100">courses</strong> — id, code, name, credits, department_id, semester</li>
            <li><strong className="font-mono text-slate-900 dark:text-slate-100">students</strong> — id, user_id, roll_no, name, dob, gender, email, phone, department_id, batch, current_semester</li>
            <li><strong className="font-mono text-slate-900 dark:text-slate-100">marks</strong> — id, student_id, course_id, semester, internal, external, total, grade, grade_point, status</li>
            <li><strong className="font-mono text-slate-900 dark:text-slate-100">attendance</strong> — id, student_id, course_id, classes_attended, classes_total, percentage</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Grading Scale (10-Point)
          </h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
            <span>90–100 · O (10 pts)</span>
            <span>80–89 · A+ (9 pts)</span>
            <span>70–79 · A (8 pts)</span>
            <span>60–69 · B+ (7 pts)</span>
            <span>50–59 · B (6 pts)</span>
            <span>40–49 · C (5 pts)</span>
            <span className="col-span-2 text-red-700 dark:text-red-400">
              Below 40 total or below 21 external · F (0 pts, Backlog / Arrear)
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
