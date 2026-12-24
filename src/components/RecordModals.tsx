import React, { useEffect, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Modal } from './Modal.tsx';
import { apiRequest } from '../lib/api.ts';
import {
  downloadImportTemplate,
  parseSpreadsheetFile,
  type ParsedImportRow,
} from '../lib/export.ts';
import { useToast } from '../context/ToastContext.tsx';
import type {
  AttendanceRecord,
  BulkImportResponse,
  Course,
  Department,
  MarkRecord,
  StudentSummary,
} from '../types/index.ts';

// ---------------------------------------------------------------------------
// Add / Edit Student Modal
// ---------------------------------------------------------------------------
interface StudentFormModalProps {
  open: boolean;
  onClose: () => void;
  departments: Department[];
  initial?: StudentSummary | null;
  onSaved: () => void;
}

export function StudentFormModal({
  open,
  onClose,
  departments,
  initial,
  onSaved,
}: StudentFormModalProps) {
  const { notify } = useToast();
  const [rollNo, setRollNo] = useState('');
  const [name, setName] = useState('');
  const [dob, setDob] = useState('2005-01-15');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Non-Binary' | 'Other'>('Male');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [batch, setBatch] = useState('2025-2029');
  const [currentSemester, setCurrentSemester] = useState(1);
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setRollNo(initial.rollNo);
      setName(initial.name);
      setDob(initial.dob);
      setGender(initial.gender);
      setEmail(initial.email);
      setPhone(initial.phone);
      setDepartmentId(String(initial.departmentId));
      setBatch(initial.batch);
      setCurrentSemester(initial.currentSemester);
      setAddress(initial.address ?? '');
      setPassword('');
    } else {
      setRollNo('');
      setName('');
      setDob('2005-01-15');
      setGender('Male');
      setEmail('');
      setPhone('+1 (415) 555-');
      setDepartmentId(departments[0] ? String(departments[0].id) : '');
      setBatch('2025-2029');
      setCurrentSemester(1);
      setAddress('');
      setPassword('Student@123');
    }
  }, [open, initial, departments]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        rollNo: rollNo.trim(),
        name: name.trim(),
        dob,
        gender,
        email: email.trim(),
        phone: phone.trim(),
        departmentId: Number(departmentId),
        batch: batch.trim(),
        currentSemester: Number(currentSemester),
        photoUrl: initial?.photoUrl ?? null,
        address: address.trim() || null,
        ...(initial ? {} : { password: password || 'Student@123' }),
      };

      if (initial) {
        await apiRequest(`/api/students/${initial.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify(`Updated profile for ${payload.name}.`, 'success');
      } else {
        await apiRequest('/api/students', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify(`Added student ${payload.name}.`, 'success');
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={initial ? `Edit Student — ${initial.rollNo}` : 'Add New Student'}
      description={
        initial
          ? 'Update personal details, department placement, or current semester.'
          : 'Creates a student academic profile and linked sign-in account.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-sm text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Roll Number / Reg. ID *
            </label>
            <input
              required
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value)}
              placeholder="CSE2025001"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Full Name *
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jordan Patel"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Email Address *
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Phone Number *
            </label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (415) 555-0199"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Date of Birth *
            </label>
            <input
              required
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Gender *
            </label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as typeof gender)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Non-Binary">Non-Binary</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Department *
            </label>
            <select
              required
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Batch *
              </label>
              <input
                required
                value={batch}
                onChange={(e) => setBatch(e.target.value)}
                placeholder="2025-2029"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Semester *
              </label>
              <select
                value={String(currentSemester)}
                onChange={(e) => setCurrentSemester(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-800"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={String(s)}>
                    Sem {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className={initial ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Address
            </label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Campus residence or street address"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>

          {!initial && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Initial Login Password
              </label>
              <input
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:outline-none focus:ring-2 focus:ring-blue-800"
              />
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white disabled:opacity-60"
          >
            {saving ? 'Saving...' : initial ? 'Save Changes' : 'Create Student'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Bulk CSV / Excel Import Modal
// ---------------------------------------------------------------------------
interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}

export function BulkImportModal({ open, onClose, onImported }: BulkImportModalProps) {
  const { notify } = useToast();
  const [rows, setRows] = useState<ParsedImportRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<BulkImportResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRows([]);
      setFileName('');
      setResult(null);
      setError(null);
    }
  }, [open]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.length === 0) {
        setError('No valid student rows found in this file.');
        return;
      }
      setFileName(file.name);
      setRows(parsed);
    } catch {
      setError('Could not read file. Upload a valid .csv or .xlsx spreadsheet.');
    }
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const res = await apiRequest<BulkImportResponse>('/api/students/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      setResult(res);
      if (res.imported > 0) {
        notify(
          `Imported ${res.imported} student record${res.imported === 1 ? '' : 's'}${
            res.normalizedIds > 0 ? ` (${res.normalizedIds} IDs normalized)` : ''
          }.`,
          'success'
        );
        onImported();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Bulk Import Students (CSV / Excel)"
      description="Upload a .csv or .xlsx file matching the template columns (rollNo, name, dob, gender, email, phone, departmentCode, batch, currentSemester)."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700">
            <Upload className="w-4 h-4" />
            Choose CSV or Excel file
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => void handleFile(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={downloadImportTemplate}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline"
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV template
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-sm text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {rows.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              Ready to import <span className="font-semibold text-slate-900 dark:text-slate-100">{rows.length}</span> row
              {rows.length === 1 ? '' : 's'} from <span className="font-mono">{fileName}</span>
            </p>
            <div className="max-h-56 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 sticky top-0">
                  <tr>
                    <th className="py-2 px-3">Roll No</th>
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Dept</th>
                    <th className="py-2 px-3">Batch</th>
                    <th className="py-2 px-3">Email</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.slice(0, 12).map((r, i) => (
                    <tr key={i}>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">
                        {r.wasIdNormalized ? (
                          <span className="text-amber-700 dark:text-amber-400">
                            {r.rollNo} → {r.normalizedRollNo}
                          </span>
                        ) : (
                          r.normalizedRollNo || r.rollNo
                        )}
                      </td>
                      <td className="py-2 px-3">{r.name}</td>
                      <td className="py-2 px-3">{r.departmentCode}</td>
                      <td className="py-2 px-3 tabular-nums">{r.batch}</td>
                      <td className="py-2 px-3 text-slate-500">{r.email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 text-xs space-y-2">
            <p className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">
              Import hygiene summary: {result.imported} added · {result.skipped} skipped ·{' '}
              {result.normalizedIds} ID{result.normalizedIds === 1 ? '' : 's'} normalized
            </p>
            {result.warnings && result.warnings.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-blue-800 dark:text-blue-400">
                  Normalization / Hygiene Notes ({result.warnings.length})
                </p>
                <ul className="space-y-0.5 text-slate-600 dark:text-slate-300 max-h-24 overflow-y-auto">
                  {result.warnings.map((w, i) => (
                    <li key={i}>
                      Row {w.row}: {w.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.errors.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                  Rejected Rows ({result.errors.length})
                </p>
                <ul className="space-y-0.5 text-amber-800 dark:text-amber-300 max-h-28 overflow-y-auto">
                  {result.errors.map((err, i) => (
                    <li key={i}>
                      Row {err.row}: {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Close
          </button>
          <button
            type="button"
            disabled={rows.length === 0 || importing}
            onClick={() => void handleImport()}
            className="px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white disabled:opacity-50"
          >
            {importing ? 'Importing...' : `Import ${rows.length} Student${rows.length === 1 ? '' : 's'}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Add / Update Marks Modal
// ---------------------------------------------------------------------------
interface MarkFormModalProps {
  open: boolean;
  onClose: () => void;
  studentId: number | null;
  courses: Course[];
  initial?: MarkRecord | null;
  onSaved: () => void;
}

export function MarkFormModal({
  open,
  onClose,
  studentId,
  courses,
  initial,
  onSaved,
}: MarkFormModalProps) {
  const { notify } = useToast();
  const [courseId, setCourseId] = useState('');
  const [semester, setSemester] = useState(1);
  const [internal, setInternal] = useState(30);
  const [external, setExternal] = useState(45);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setCourseId(String(initial.courseId));
      setSemester(initial.semester);
      setInternal(initial.internal);
      setExternal(initial.external);
    } else if (courses.length > 0) {
      setCourseId(String(courses[0].id));
      setSemester(courses[0].semester);
      setInternal(32);
      setExternal(48);
    } else {
      setCourseId('');
    }
  }, [open, initial, courses]);

  const total = Math.max(0, Math.min(100, internal + external));
  const previewGrade =
    external < 21 || total < 40
      ? 'F (Fail)'
      : total >= 90
      ? 'O'
      : total >= 80
      ? 'A+'
      : total >= 70
      ? 'A'
      : total >= 60
      ? 'B+'
      : total >= 50
      ? 'B'
      : 'C';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/marks', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          courseId: Number(courseId),
          semester: Number(semester),
          internal: Number(internal),
          external: Number(external),
        }),
      });
      notify('Marks saved and GPA recalculated.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save marks.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `Update Marks — ${initial.courseCode}` : 'Add / Update Course Marks'}
      description="Grades and pass/fail status are computed automatically on save."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-sm text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {courses.length === 0 && !initial && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            No subjects are assigned to your faculty account for editing. Contact the administrator if you need subject access.
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Course (assigned to you)
          </label>
          <select
            required
            disabled={Boolean(initial) || courses.length === 0}
            value={courseId}
            onChange={(e) => {
              const cid = e.target.value;
              setCourseId(cid);
              const found = courses.find((c) => String(c.id) === cid);
              if (found) setSemester(found.semester);
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
          >
            {courses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.departmentCode} · {c.code} — {c.name} (Sem {c.semester})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Semester
            </label>
            <select
              disabled={Boolean(initial)}
              value={String(semester)}
              onChange={(e) => setSemester(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm tabular-nums disabled:opacity-60"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={String(s)}>
                  Sem {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Internal (0–40)
            </label>
            <input
              type="number"
              min="0"
              max="40"
              step="1"
              required
              value={internal}
              onChange={(e) => setInternal(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              External (0–60)
            </label>
            <input
              type="number"
              min="0"
              max="60"
              step="1"
              required
              value={external}
              onChange={(e) => setExternal(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 px-4 py-3 flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="text-slate-600 dark:text-slate-400">
            Total score: <strong className="text-slate-900 dark:text-slate-100">{total} / 100</strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            Calculated grade: <strong className="text-slate-900 dark:text-slate-100">{previewGrade}</strong>
          </span>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || (!initial && !courseId)}
            className="px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Marks'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Add / Update Attendance Modal
// ---------------------------------------------------------------------------
interface AttendanceFormModalProps {
  open: boolean;
  onClose: () => void;
  studentId: number | null;
  courses: Course[];
  initial?: AttendanceRecord | null;
  onSaved: () => void;
}

export function AttendanceFormModal({
  open,
  onClose,
  studentId,
  courses,
  initial,
  onSaved,
}: AttendanceFormModalProps) {
  const { notify } = useToast();
  const [courseId, setCourseId] = useState('');
  const [attended, setAttended] = useState(40);
  const [total, setTotal] = useState(45);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setCourseId(String(initial.courseId));
      setAttended(initial.classesAttended);
      setTotal(initial.classesTotal);
    } else if (courses.length > 0) {
      setCourseId(String(courses[0].id));
      setAttended(42);
      setTotal(48);
    } else {
      setCourseId('');
    }
  }, [open, initial, courses]);

  const pct = total > 0 ? Math.min(100, Math.round((attended / total) * 1000) / 10) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({
          studentId,
          courseId: Number(courseId),
          classesAttended: Number(attended),
          classesTotal: Number(total),
        }),
      });
      notify('Attendance record updated.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update attendance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? `Update Attendance — ${initial.courseCode}` : 'Add / Update Attendance'}
      description="Enter attended and total classes held for the course."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-sm text-red-800 dark:text-red-300">
            {error}
          </div>
        )}

        {courses.length === 0 && !initial && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            No subjects are assigned to your faculty account for editing. Contact the administrator if you need subject access.
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Course (assigned to you)
          </label>
          <select
            required
            disabled={Boolean(initial) || courses.length === 0}
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
          >
            {courses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.departmentCode} · {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Classes Attended
            </label>
            <input
              type="number"
              min="0"
              max={total}
              required
              value={attended}
              onChange={(e) => setAttended(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Total Classes
            </label>
            <input
              type="number"
              min="1"
              max="500"
              required
              value={total}
              onChange={(e) => setTotal(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 px-4 py-3 flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="text-slate-600 dark:text-slate-400">Attendance percentage</span>
          <span
            className={`font-semibold ${
              pct < 75
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {pct.toFixed(1)}% {pct < 75 ? '(Shortage)' : '(Satisfactory)'}
          </span>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || (!initial && !courseId)}
            className="px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-xs font-medium text-white disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Attendance'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
