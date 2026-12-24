/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { apiRequest } from './lib/api.ts';
import { canUserEditCourse } from './lib/timetable.ts';
import { LoginPage } from './components/LoginPage.tsx';
import { AppShell, type NavRoute } from './components/AppShell.tsx';
import { SearchView } from './components/SearchView.tsx';
import { StudentProfileView } from './components/StudentProfileView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import {
  AttendanceFormModal,
  BulkImportModal,
  MarkFormModal,
  StudentFormModal,
} from './components/RecordModals.tsx';
import {
  CoursesView,
  DocsView,
  GradebookView,
  UsersView,
} from './components/ManagementViews.tsx';
import type {
  AttendanceRecord,
  Course,
  Department,
  MarkRecord,
  StudentSummary,
} from './types/index.ts';

function WorkspaceApp() {
  const { user, isAuthenticated } = useAuth();
  const [route, setRoute] = useState<NavRoute>('search');
  const [selectedStudentId, setSelectedStudentId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [batches, setBatches] = useState<string[]>([]);

  // Modal states
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentSummary | null>(null);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);

  const [markModalOpen, setMarkModalOpen] = useState(false);
  const [markStudentId, setMarkStudentId] = useState<number | null>(null);
  const [editingMark, setEditingMark] = useState<MarkRecord | null>(null);

  const [attModalOpen, setAttModalOpen] = useState(false);
  const [attStudentId, setAttStudentId] = useState<number | null>(null);
  const [editingAtt, setEditingAtt] = useState<AttendanceRecord | null>(null);

  // Sync landing route when role changes on sign-in
  useEffect(() => {
    if (!user) return;
    if (user.role === 'student') {
      setSelectedStudentId(user.studentId ?? null);
      setRoute('profile');
    } else {
      setRoute('search');
      setSelectedStudentId(null);
    }
  }, [user]);

  const loadReferenceData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const [deptRes, courseRes, batchRes] = await Promise.all([
        apiRequest<Department[]>('/api/departments'),
        apiRequest<Course[]>('/api/courses'),
        apiRequest<string[]>('/api/students/batches'),
      ]);
      setDepartments(deptRes);
      setCourses(courseRes);
      setBatches(batchRes);
    } catch {
      // handled gracefully by individual views
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData, refreshKey]);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  if (!isAuthenticated || !user) {
    return <LoginPage />;
  }

  const handleSelectStudent = (studentId: number) => {
    setSelectedStudentId(studentId);
    setRoute('profile');
  };

  const handleOpenAddStudent = () => {
    setEditingStudent(null);
    setStudentModalOpen(true);
  };

  const handleOpenEditStudent = (student: StudentSummary) => {
    setEditingStudent(student);
    setStudentModalOpen(true);
  };

  const handleOpenMarkModal = (studentId: number, existing?: MarkRecord) => {
    setMarkStudentId(studentId);
    setEditingMark(existing ?? null);
    setMarkModalOpen(true);
  };

  const handleOpenAttModal = (studentId: number, existing?: AttendanceRecord) => {
    setAttStudentId(studentId);
    setEditingAtt(existing ?? null);
    setAttModalOpen(true);
  };

  const editableCourses = courses.filter((c) => canUserEditCourse(user, c.code));

  const breadcrumbMap: Record<NavRoute, string> = {
    search: 'MIT Mysore / Search Records',
    dashboard: 'MIT Mysore / Dashboard',
    profile:
      user.role === 'student'
        ? 'MIT Mysore / My Academic Record'
        : 'MIT Mysore / Student Profile',
    gradebook: 'MIT Mysore / Marks & Attendance',
    courses: 'MIT Mysore / Departments & Courses',
    users: 'MIT Mysore / Users & Roles',
    docs: 'MIT Mysore / Timetable & Docs',
  };

  const activeProfileId =
    user.role === 'student' ? user.studentId ?? null : selectedStudentId;

  return (
    <AppShell
      activeRoute={route}
      onNavigate={(next) => {
        if (next === 'profile' && user.role === 'student') {
          setSelectedStudentId(user.studentId ?? null);
        }
        setRoute(next);
      }}
      breadcrumb={breadcrumbMap[route]}
    >
      {route === 'search' && user.role !== 'student' && (
        <SearchView
          departments={departments}
          courses={courses}
          batches={batches}
          refreshKey={refreshKey}
          onSelectStudent={handleSelectStudent}
          onAddStudent={handleOpenAddStudent}
          onEditStudent={handleOpenEditStudent}
          onOpenBulkImport={() => setBulkImportOpen(true)}
          onDataChanged={triggerRefresh}
        />
      )}

      {route === 'dashboard' && user.role !== 'student' && (
        <DashboardView
          refreshKey={refreshKey}
          onSelectStudent={handleSelectStudent}
          onAddStudent={handleOpenAddStudent}
          onOpenBulkImport={() => setBulkImportOpen(true)}
        />
      )}

      {route === 'profile' && activeProfileId && (
        <StudentProfileView
          studentId={activeProfileId}
          courses={courses}
          refreshKey={refreshKey}
          showBackButton={user.role !== 'student'}
          onBack={() => setRoute('search')}
          onEditStudent={handleOpenEditStudent}
          onAddOrEditMark={handleOpenMarkModal}
          onAddOrEditAttendance={handleOpenAttModal}
          onDataChanged={triggerRefresh}
        />
      )}

      {route === 'profile' && !activeProfileId && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
          No student profile is linked to this account yet. Please contact the registrar office.
        </div>
      )}

      {route === 'gradebook' && user.role !== 'student' && (
        <GradebookView courses={editableCourses} onDataChanged={triggerRefresh} />
      )}

      {route === 'courses' && user.role !== 'student' && (
        <CoursesView
          departments={departments}
          courses={courses}
          onDataChanged={triggerRefresh}
        />
      )}

      {route === 'users' && user.role === 'admin' && <UsersView />}

      {route === 'docs' && user.role !== 'student' && <DocsView />}

      {/* Modals */}
      <StudentFormModal
        open={studentModalOpen}
        onClose={() => setStudentModalOpen(false)}
        departments={departments}
        initial={editingStudent}
        onSaved={triggerRefresh}
      />
      <BulkImportModal
        open={bulkImportOpen}
        onClose={() => setBulkImportOpen(false)}
        onImported={triggerRefresh}
      />
      <MarkFormModal
        open={markModalOpen}
        onClose={() => setMarkModalOpen(false)}
        studentId={markStudentId}
        courses={editableCourses}
        initial={editingMark}
        onSaved={triggerRefresh}
      />
      <AttendanceFormModal
        open={attModalOpen}
        onClose={() => setAttModalOpen(false)}
        studentId={attStudentId}
        courses={editableCourses}
        initial={editingAtt}
        onSaved={triggerRefresh}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <WorkspaceApp />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
