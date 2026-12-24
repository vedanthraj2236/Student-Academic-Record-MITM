import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
  Eye,
  GitBranch,
  AlertTriangle,
} from 'lucide-react';
import { apiRequest, buildQueryString } from '../lib/api.ts';
import { exportStudentsToExcel, exportStudentsToPdf } from '../lib/export.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { Avatar } from './Avatar.tsx';
import type {
  Course,
  Department,
  PaginatedStudents,
  SearchFilters,
  SearchSuggestion,
  StudentSummary,
} from '../types/index.ts';

interface SearchViewProps {
  departments: Department[];
  courses: Course[];
  batches: string[];
  refreshKey: number;
  onSelectStudent: (studentId: number) => void;
  onAddStudent: () => void;
  onEditStudent: (student: StudentSummary) => void;
  onOpenBulkImport: () => void;
  onDataChanged: () => void;
}

const DEFAULT_FILTERS: SearchFilters = {
  q: '',
  departmentId: '',
  courseId: '',
  semester: '',
  batch: '',
  minCgpa: '',
  maxCgpa: '',
  status: '',
  minAttendance: '',
  maxAttendance: '',
  grade: '',
  sortBy: 'roll_no',
  sortDir: 'asc',
  page: 1,
  limit: 10,
};

export function SearchView({
  departments,
  courses,
  batches,
  refreshKey,
  onSelectStudent,
  onAddStudent,
  onEditStudent,
  onOpenBulkImport,
  onDataChanged,
}: SearchViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const isAdmin = user?.role === 'admin';

  const [filters, setFilters] = useState<SearchFilters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [data, setData] = useState<PaginatedStudents>({
    items: [],
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [maskExportPii, setMaskExportPii] = useState(true);

  // Instant autocomplete suggestions
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Debounce query input -> filters.q
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((prev) => {
        if (prev.q === searchInput) return prev;
        return { ...prev, q: searchInput, page: 1 };
      });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Fetch instant suggestions
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 1) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<SearchSuggestion[]>(
          `/api/students/suggestions${buildQueryString({ q: trimmed })}`
        );
        if (!cancelled) setSuggestions(res);
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 140);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  // Close suggestion dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch paginated student results
  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString({
        q: filters.q,
        departmentId: filters.departmentId,
        courseId: filters.courseId,
        semester: filters.semester,
        batch: filters.batch,
        minCgpa: filters.minCgpa,
        maxCgpa: filters.maxCgpa,
        status: filters.status,
        minAttendance: filters.minAttendance,
        maxAttendance: filters.maxAttendance,
        grade: filters.grade,
        sortBy: filters.sortBy,
        sortDir: filters.sortDir,
        page: filters.page,
        limit: filters.limit,
      });
      const res = await apiRequest<PaginatedStudents>(`/api/students${qs}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student records.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents, refreshKey]);

  const updateFilter = (patch: Partial<SearchFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch, page: patch.page ?? 1 }));
  };

  const resetFilters = () => {
    setSearchInput('');
    setSuggestions([]);
    setFilters(DEFAULT_FILTERS);
  };

  const handleSort = (column: NonNullable<SearchFilters['sortBy']>) => {
    setFilters((prev) => ({
      ...prev,
      sortBy: column,
      sortDir: prev.sortBy === column && prev.sortDir === 'asc' ? 'desc' : 'asc',
      page: 1,
    }));
  };

  const handleDeleteStudent = async (student: StudentSummary) => {
    const confirmed = window.confirm(
      `Delete academic record for ${student.name} (${student.rollNo})? This removes all associated marks and attendance.`
    );
    if (!confirmed) return;
    try {
      const res = await apiRequest<{
        deleted: boolean;
        bstDelete?: { caseType: string; replacedByKey?: string | null; comparisons?: number };
      }>(`/api/students/${student.id}`, { method: 'DELETE' });
      const bstInfo = res.bstDelete
        ? ` (BST ${res.bstDelete.caseType}${
            res.bstDelete.replacedByKey ? ` → successor ${res.bstDelete.replacedByKey}` : ''
          })`
        : '';
      notify(`Deleted record for ${student.name}${bstInfo}.`, 'success');
      onDataChanged();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete student.', 'error');
    }
  };

  const handleExport = async (format: 'excel' | 'pdf') => {
    setExporting(true);
    try {
      const qs = buildQueryString({
        q: filters.q,
        departmentId: filters.departmentId,
        courseId: filters.courseId,
        semester: filters.semester,
        batch: filters.batch,
        minCgpa: filters.minCgpa,
        maxCgpa: filters.maxCgpa,
        status: filters.status,
        minAttendance: filters.minAttendance,
        maxAttendance: filters.maxAttendance,
        grade: filters.grade,
        sortBy: filters.sortBy,
        sortDir: filters.sortDir,
      });
      const res = await apiRequest<{
        items: StudentSummary[];
        metadata?: { source?: string; exportedAt?: string };
      }>(`/api/students/export-data${qs}`);
      if (res.items.length === 0) {
        notify('No matching records to export.', 'info');
        return;
      }
      const filterDesc = [
        filters.q ? `q="${filters.q}"` : '',
        filters.departmentId ? `deptId=${filters.departmentId}` : '',
        filters.batch ? `batch=${filters.batch}` : '',
        filters.status ? `status=${filters.status}` : '',
        filters.grade ? `grade=${filters.grade}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      const exportOpts = {
        maskPrivacy: maskExportPii,
        source: res.metadata?.source,
        exportedAt: res.metadata?.exportedAt,
        filterSummary: filterDesc || 'All active student records',
      };
      if (format === 'excel') {
        exportStudentsToExcel(res.items, 'student_records.xlsx', exportOpts);
        notify(
          `Exported ${res.items.length} records to Excel${maskExportPii ? ' (PII masked)' : ''}.`,
          'success'
        );
      } else {
        exportStudentsToPdf(
          res.items,
          filters.q ? `Search: "${filters.q}"` : 'Filtered Student Directory',
          'student_records.pdf',
          exportOpts
        );
        notify(
          `Exported ${res.items.length} records to PDF${maskExportPii ? ' (PII masked)' : ''}.`,
          'success'
        );
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const activeFilterCount = [
    filters.departmentId,
    filters.courseId,
    filters.semester,
    filters.batch,
    filters.minCgpa,
    filters.maxCgpa,
    filters.status,
    filters.minAttendance,
    filters.maxAttendance,
    filters.grade,
  ].filter(Boolean).length;

  const renderSortIcon = (col: NonNullable<SearchFilters['sortBy']>) => {
    if (filters.sortBy !== col) return null;
    return filters.sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 inline ml-1" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 inline ml-1" />
    );
  };

  const filteredCourses = filters.departmentId
    ? courses.filter((c) => String(c.departmentId) === filters.departmentId)
    : courses;

  return (
    <div className="space-y-6">
      {/* Page heading & primary actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Search Student Records
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Find students instantly by name, roll number, department, course, semester, or batch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={onOpenBulkImport}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Bulk Import
              </button>
              <button
                type="button"
                onClick={onAddStudent}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Student
              </button>
            </>
          )}
        </div>
      </div>

      {/* Prominent search bar & instant autocomplete */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div ref={searchBoxRef} className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => setSuggestionsOpen(true)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setSuggestionsOpen(true);
              }}
              placeholder="Search by name, USN (e.g. 4MH25IC043), subject, or batch..."
              aria-label="Search student records"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-900"
            />

            {/* Instant dropdown suggestions */}
            {suggestionsOpen && suggestions.length > 0 && (
              <div
                role="listbox"
                aria-label="Search suggestions"
                className="absolute left-0 right-0 top-full mt-1.5 z-30 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg overflow-hidden divide-y divide-slate-100 dark:divide-slate-800"
              >
                {suggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSuggestionsOpen(false);
                      onSelectStudent(s.id);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <Avatar name={s.name} photoUrl={s.photoUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {s.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                        {s.rollNo} · {s.departmentCode} · {s.batch}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                        {s.cgpa.toFixed(2)} CGPA
                      </p>
                      <p className="text-[11px] text-blue-800 dark:text-blue-400">View profile</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                showAdvanced || activeFilterCount > 0
                  ? 'border-blue-800 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            {(searchInput || activeFilterCount > 0) && (
              <button
                type="button"
                onClick={resetFilters}
                aria-label="Reset search and filters"
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Interactive department filter tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => updateFilter({ departmentId: '', courseId: '' })}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              !filters.departmentId
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            All Departments
          </button>
          {departments.map((d) => {
            const active = filters.departmentId === String(d.id);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => updateFilter({ departmentId: String(d.id), courseId: '' })}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {d.code}
              </button>
            );
          })}
        </div>

        {/* Advanced filter controls */}
        {showAdvanced && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Course
              </label>
              <select
                value={filters.courseId}
                onChange={(e) => updateFilter({ courseId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500"
              >
                <option value="">Any course</option>
                {filteredCourses.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Semester
              </label>
              <select
                value={filters.semester}
                onChange={(e) => updateFilter({ semester: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500"
              >
                <option value="">Any semester</option>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((sem) => (
                  <option key={sem} value={String(sem)}>
                    Semester {sem}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Batch / Year
              </label>
              <select
                value={filters.batch}
                onChange={(e) => updateFilter({ batch: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500"
              >
                <option value="">All batches</option>
                {batches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Pass / Fail Status
              </label>
              <select
                value={filters.status}
                onChange={(e) => updateFilter({ status: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500"
              >
                <option value="">All students</option>
                <option value="Pass">All Passed (No Backlog)</option>
                <option value="Fail">Has Backlog / Arrear</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                CGPA Range (0–10)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  placeholder="Min"
                  value={filters.minCgpa}
                  onChange={(e) => updateFilter({ minCgpa: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="10"
                  placeholder="Max"
                  value={filters.maxCgpa}
                  onChange={(e) => updateFilter({ maxCgpa: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Attendance % Range
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="Min %"
                  value={filters.minAttendance}
                  onChange={(e) => updateFilter({ minAttendance: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="Max %"
                  value={filters.maxAttendance}
                  onChange={(e) => updateFilter({ maxAttendance: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Grade Achieved
              </label>
              <select
                value={filters.grade}
                onChange={(e) => updateFilter({ grade: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800 dark:focus:ring-blue-500"
              >
                <option value="">Any grade</option>
                {['O', 'A+', 'A', 'B+', 'B', 'C', 'F'].map((g) => (
                  <option key={g} value={g}>
                    Grade {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Rows per page
              </label>
              <select
                value={String(filters.limit)}
                onChange={(e) => updateFilter({ limit: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
              >
                {[10, 20, 50].map((size) => (
                  <option key={size} value={String(size)}>
                    {size} per page
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* BST Search Path Feedback (shown on ID-shaped lookups) */}
      {data.bstTrace && (
        <div
          className={`rounded-xl border p-4 text-xs space-y-2.5 ${
            data.bstTrace.found
              ? 'border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/30'
              : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/30'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
              <GitBranch className="w-4 h-4 text-blue-800 dark:text-blue-400 shrink-0" />
              <span>
                BST Lookup Trace for{' '}
                <code className="font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {data.bstTrace.normalizedKey}
                </code>{' '}
                — {data.bstTrace.found ? 'Found' : 'Not found'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
              <span>{data.bstTrace.comparisons} comparisons</span>
              <span>{data.bstTrace.hops} hops</span>
              <span>
                height {data.bstTrace.treeHeight}
                {data.bstTrace.idealHeight ? ` / ideal ${data.bstTrace.idealHeight}` : ''}
              </span>
              <span>n = {data.bstTrace.nodeCount}</span>
            </div>
          </div>

          {data.bstTrace.path.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              {data.bstTrace.path.map((step, idx) => (
                <React.Fragment key={`${step.nodeKey}-${idx}`}>
                  <span
                    className={`px-2 py-0.5 rounded border ${
                      step.direction === 'match'
                        ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {step.nodeKey}
                    {step.direction === 'left'
                      ? ' (L)'
                      : step.direction === 'right'
                      ? ' (R)'
                      : step.direction === 'match'
                      ? ' ✓'
                      : ''}
                  </span>
                  {idx < data.bstTrace!.path.length - 1 && (
                    <span className="text-slate-400">→</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}

          {data.bstTrace.isSkewed && (
            <p className="flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Tree is currently skewed relative to optimal log₂(n) height due to sequential USN insertions (e.g. 4MH25IC001 → 4MH25IC003 → 4MH25IC004).
            </p>
          )}
        </div>
      )}

      {/* Results toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <div className="tabular-nums">
          {loading ? (
            'Searching records...'
          ) : (
            <>
              Showing <span className="font-medium text-slate-900 dark:text-slate-100">{data.items.length}</span> of{' '}
              <span className="font-medium text-slate-900 dark:text-slate-100">{data.total}</span> matching student
              {data.total === 1 ? '' : 's'}
              {filters.sortBy === 'roll_no' && !filters.q && (
                <span className="ml-2 text-slate-500 dark:text-slate-400">
                  · Sorted via BST in-order traversal
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={maskExportPii}
              onChange={(e) => setMaskExportPii(e.target.checked)}
              className="rounded border-slate-300 text-blue-900 focus:ring-blue-800"
            />
            Mask PII in exports
          </label>
          <button
            type="button"
            disabled={exporting || data.total === 0}
            onClick={() => void handleExport('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel
          </button>
          <button
            type="button"
            disabled={exporting || data.total === 0}
            onClick={() => void handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Results Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {error ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => void loadStudents()}
              className="mt-4 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleSort('roll_no')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                    >
                      Roll No. {renderSortIcon('roll_no')}
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                    >
                      Student {renderSortIcon('name')}
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">Department & Batch</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('cgpa')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                    >
                      CGPA {renderSortIcon('cgpa')}
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('attendance')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                    >
                      Attendance {renderSortIcon('attendance')}
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="py-3.5 px-4"><div className="h-4 w-24 rounded bg-slate-200 dark:bg-slate-800" /></td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800" />
                          <div className="space-y-1.5">
                            <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="h-3 w-40 rounded bg-slate-100 dark:bg-slate-800/60" />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4"><div className="h-4 w-36 rounded bg-slate-200 dark:bg-slate-800" /></td>
                      <td className="py-3.5 px-4 text-right"><div className="h-4 w-12 ml-auto rounded bg-slate-200 dark:bg-slate-800" /></td>
                      <td className="py-3.5 px-4 text-right"><div className="h-4 w-14 ml-auto rounded bg-slate-200 dark:bg-slate-800" /></td>
                      <td className="py-3.5 px-4"><div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" /></td>
                      <td className="py-3.5 px-4 text-right"><div className="h-4 w-16 ml-auto rounded bg-slate-200 dark:bg-slate-800" /></td>
                    </tr>
                  ))
                ) : data.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-16 px-6 text-center">
                      <Search className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        No records found
                      </h3>
                      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        We couldn't find any students matching your search terms or active filters. Try
                        clearing a filter or searching by roll number or department code.
                      </p>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        Clear all filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  data.items.map((student) => (
                    <tr
                      key={student.id}
                      onClick={() => onSelectStudent(student.id)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-mono text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {student.rollNo}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <Avatar name={student.name} photoUrl={student.photoUrl} size="sm" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {student.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {student.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {student.departmentCode}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="tabular-nums">{student.batch}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="tabular-nums">Sem {student.currentSemester}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-medium text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {student.cgpa.toFixed(2)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          student.avgAttendance < 75
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {student.avgAttendance.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {student.overallStatus === 'Pass' ? (
                          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            Pass
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-red-700 dark:text-red-400 tabular-nums">
                            Backlog ({student.backlogCount})
                          </span>
                        )}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectStudent(student.id)}
                            title="View profile"
                            aria-label={`View profile for ${student.name}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-800 dark:text-slate-400 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => onEditStudent(student)}
                                title="Edit student"
                                aria-label={`Edit ${student.name}`}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteStudent(student)}
                                title="Delete student"
                                aria-label={`Delete ${student.name}`}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination footer */}
        {!loading && !error && data.total > 0 && (
          <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              Page {data.page} of {data.totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => updateFilter({ page: data.page - 1 })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => updateFilter({ page: data.page + 1 })}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
