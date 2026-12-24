import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { COLLEGE_METADATA } from './timetable.ts';
import type { StudentProfile, StudentSummary } from '../types/index.ts';

export interface ExportOptions {
  maskPrivacy?: boolean;
  source?: string;
  exportedAt?: string;
  filterSummary?: string;
}

/** Mask an email address for privacy-safe exports (e.g. a***@university.edu). */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***${domain}`;
}

/** Mask a phone number keeping only the last 4 digits visible. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `***-***-${digits.slice(-4)}`;
}

function resolveLineage(count: number, options?: ExportOptions) {
  const exportedAt = options?.exportedAt ?? new Date().toISOString();
  const source = options?.source ?? 'Cloud SQL PostgreSQL (BST-indexed directory)';
  const filterSummary = options?.filterSummary?.trim() || 'All records';
  const privacyMode = options?.maskPrivacy ? 'Masked PII (email & phone redacted)' : 'Full unmasked contact fields';
  return { exportedAt, source, filterSummary, privacyMode, cohortN: count };
}

/** Export a list of student summaries to Excel (.xlsx) with Lineage & Privacy sheet */
export function exportStudentsToExcel(
  students: StudentSummary[],
  filename = 'student_records.xlsx',
  options?: ExportOptions
): void {
  const mask = Boolean(options?.maskPrivacy);
  const lineage = resolveLineage(students.length, options);

  const rows = students.map((s) => ({
    'Roll No': s.rollNo,
    Name: s.name,
    Department: `${s.departmentCode} - ${s.departmentName}`,
    Batch: s.batch,
    Semester: s.currentSemester,
    CGPA: Number(s.cgpa.toFixed(2)),
    'Attendance (%)': Number(s.avgAttendance.toFixed(1)),
    Backlogs: s.backlogCount,
    Status: s.overallStatus,
    Email: mask ? maskEmail(s.email) : s.email,
    Phone: mask ? maskPhone(s.phone) : s.phone,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 14 },
    { wch: 22 },
    { wch: 30 },
    { wch: 12 },
    { wch: 10 },
    { wch: 8 },
    { wch: 14 },
    { wch: 10 },
    { wch: 10 },
    { wch: 28 },
    { wch: 18 },
  ];

  const metaSheet = XLSX.utils.json_to_sheet([
    { Field: 'Institution', Value: COLLEGE_METADATA.name },
    { Field: 'Affiliation', Value: COLLEGE_METADATA.affiliation },
    { Field: 'Department', Value: COLLEGE_METADATA.department },
    { Field: 'Source', Value: lineage.source },
    { Field: 'Exported At (UTC)', Value: lineage.exportedAt },
    { Field: 'Cohort Size (n)', Value: lineage.cohortN },
    { Field: 'Filter Summary', Value: lineage.filterSummary },
    { Field: 'Privacy Mode', Value: lineage.privacyMode },
    {
      Field: 'Disclaimer',
      Value: 'Academic registry snapshot. Verify official transcripts with the Registrar Office.',
    },
  ]);
  metaSheet['!cols'] = [{ wch: 22 }, { wch: 64 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
  XLSX.utils.book_append_sheet(workbook, metaSheet, 'Lineage');
  XLSX.writeFile(workbook, filename);
}

/** Export a list of student summaries to PDF report with lineage & masking metadata */
export function exportStudentsToPdf(
  students: StudentSummary[],
  subtitle = 'Filtered Academic Directory',
  filename = 'student_records.pdf',
  options?: ExportOptions
): void {
  const mask = Boolean(options?.maskPrivacy);
  const lineage = resolveLineage(students.length, {
    ...options,
    filterSummary: options?.filterSummary ?? subtitle,
  });

  const doc = new jsPDF({ orientation: 'landscape' });

  doc.setFontSize(13);
  doc.setTextColor(30, 58, 138);
  doc.text(COLLEGE_METADATA.name, 14, 13);

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`${COLLEGE_METADATA.affiliation}  |  ${COLLEGE_METADATA.department}`, 14, 18);

  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Student Academic Record Searching System', 14, 24);

  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${subtitle}  |  n = ${lineage.cohortN}  |  Exported: ${lineage.exportedAt}`,
    14,
    29
  );
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Source: ${lineage.source}  |  Privacy: ${lineage.privacyMode}`,
    14,
    33.5
  );

  autoTable(doc, {
    startY: 38,
    head: [['Roll No', 'Name', 'Dept', 'Batch', 'Sem', 'CGPA', 'Attendance', 'Backlogs', 'Status', 'Email']],
    body: students.map((s) => [
      s.rollNo,
      s.name,
      s.departmentCode,
      s.batch,
      String(s.currentSemester),
      s.cgpa.toFixed(2),
      `${s.avgAttendance.toFixed(1)}%`,
      String(s.backlogCount),
      s.overallStatus,
      mask ? maskEmail(s.email) : s.email,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.6 },
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(filename);
}

/** Export an individual student transcript as PDF */
export function exportStudentProfileToPdf(profile: StudentProfile, options?: ExportOptions): void {
  const mask = Boolean(options?.maskPrivacy);
  const lineage = resolveLineage(1, options);
  const doc = new jsPDF();

  doc.setFontSize(12.5);
  doc.setTextColor(30, 58, 138);
  doc.text(COLLEGE_METADATA.name, 14, 14);

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`${COLLEGE_METADATA.affiliation}`, 14, 19);
  doc.text(`${COLLEGE_METADATA.department}`, 14, 23.5);

  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text('Official Academic Transcript Summary', 14, 30.5);

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`Source: ${lineage.source}  |  Generated: ${lineage.exportedAt}`, 14, 35.5);
  if (mask) {
    doc.text(`Privacy Mode: ${lineage.privacyMode}`, 14, 40);
  }

  // Personal info block
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`${profile.name} (${profile.rollNo})`, 14, mask ? 48 : 44);
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Department: ${profile.departmentName} (${profile.departmentCode})`, 14, mask ? 54 : 50);
  doc.text(
    `Batch: ${profile.batch}   |   Current Semester: ${profile.currentSemester}   |   DOB: ${mask ? '****-**-**' : profile.dob}`,
    14,
    mask ? 60 : 56
  );
  doc.text(
    `Email: ${mask ? maskEmail(profile.email) : profile.email}   |   Phone: ${mask ? maskPhone(profile.phone) : profile.phone}`,
    14,
    mask ? 66 : 62
  );

  doc.setFontSize(10);
  doc.setTextColor(30, 58, 138);
  doc.text(
    `CGPA: ${profile.cgpa.toFixed(2)} / 10.00   |   Avg. Attendance: ${profile.avgAttendance.toFixed(1)}%   |   Active Backlogs: ${profile.backlogCount}   |   Credits Earned: ${profile.totalCreditsEarned}/${profile.totalCreditsAttempted}`,
    14,
    mask ? 74 : 70
  );

  autoTable(doc, {
    startY: mask ? 80 : 76,
    head: [['Sem', 'Code', 'Course Title', 'Cr', 'Int', 'Ext', 'Total', 'Grade', 'Status']],
    body: profile.marks.map((m) => [
      String(m.semester),
      m.courseCode,
      m.courseName,
      String(m.credits),
      String(m.internal),
      String(m.external),
      String(m.total),
      m.grade,
      m.status,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`${profile.rollNo}_transcript.pdf`);
}

/** Export an individual student transcript to Excel with Lineage sheet */
export function exportStudentProfileToExcel(profile: StudentProfile, options?: ExportOptions): void {
  const mask = Boolean(options?.maskPrivacy);
  const lineage = resolveLineage(1, options);
  const wb = XLSX.utils.book_new();
  const marksRows = profile.marks.map((m) => ({
    Semester: m.semester,
    'Course Code': m.courseCode,
    'Course Name': m.courseName,
    Credits: m.credits,
    'Internal (40)': m.internal,
    'External (60)': m.external,
    'Total (100)': m.total,
    Grade: m.grade,
    'Grade Point': m.gradePoint,
    Status: m.status,
  }));
  const attRows = profile.attendance.map((a) => ({
    Semester: a.semester,
    'Course Code': a.courseCode,
    'Course Name': a.courseName,
    Attended: a.classesAttended,
    Total: a.classesTotal,
    'Percentage (%)': a.percentage,
  }));
  const metaRows = [
    { Field: 'Institution', Value: COLLEGE_METADATA.name },
    { Field: 'Affiliation', Value: COLLEGE_METADATA.affiliation },
    { Field: 'Department', Value: COLLEGE_METADATA.department },
    { Field: 'Roll No', Value: profile.rollNo },
    { Field: 'Email', Value: mask ? maskEmail(profile.email) : profile.email },
    { Field: 'Phone', Value: mask ? maskPhone(profile.phone) : profile.phone },
    { Field: 'Source', Value: lineage.source },
    { Field: 'Exported At (UTC)', Value: lineage.exportedAt },
    { Field: 'Privacy Mode', Value: lineage.privacyMode },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(marksRows), 'Marks');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attRows), 'Attendance');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(metaRows), 'Lineage');
  XLSX.writeFile(wb, `${profile.rollNo}_academic_record.xlsx`);
}

/** Generate a downloadable CSV import template */
export function downloadImportTemplate(): void {
  const sampleRows = [
    {
      rollNo: '4MH25IC049',
      name: 'Alex Morgan',
      dob: '2006-05-12',
      gender: 'Female',
      email: 'alexmorgan@gmail.com',
      phone: '+91 98450 00049',
      departmentCode: 'IOT',
      batch: '2026-27 Odd',
      currentSemester: 3,
      address: 'Room IOT NEXUS (413B), Mysore',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  XLSX.writeFile(wb, 'student_import_template.csv', { bookType: 'csv' });
}

export interface ParsedImportRow {
  rollNo: string;
  normalizedRollNo: string;
  wasIdNormalized: boolean;
  name: string;
  dob: string;
  gender: 'Male' | 'Female' | 'Non-Binary' | 'Other';
  email: string;
  phone: string;
  departmentCode: string;
  batch: string;
  currentSemester: number;
  address?: string;
}

/** Parse CSV or Excel file client-side into normalized student rows */
export async function parseSpreadsheetFile(file: File): Promise<ParsedImportRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[sheetName], {
    defval: '',
  });

  const normalizeGender = (value: unknown): ParsedImportRow['gender'] => {
    const v = String(value ?? '').trim().toLowerCase();
    if (v === 'male' || v === 'm') return 'Male';
    if (v === 'female' || v === 'f') return 'Female';
    if (v === 'non-binary') return 'Non-Binary';
    return 'Other';
  };

  return rawRows
    .map((r) => {
      const pick = (...keys: string[]): string => {
        for (const k of keys) {
          if (r[k] !== undefined && String(r[k]).trim() !== '') return String(r[k]).trim();
          const found = Object.keys(r).find(
            (rk) =>
              rk.toLowerCase().replace(/[^a-z0-9]/g, '') ===
              k.toLowerCase().replace(/[^a-z0-9]/g, '')
          );
          if (found && String(r[found]).trim() !== '') return String(r[found]).trim();
        }
        return '';
      };

      const rawRoll = pick('rollNo', 'roll_no', 'rollnumber', 'registrationid', 'id');
      const normalizedRollNo = rawRoll.trim().replace(/\s+/g, '').toUpperCase();
      const semNum = Number(pick('currentSemester', 'semester', 'sem') || 1);
      return {
        rollNo: rawRoll,
        normalizedRollNo,
        wasIdNormalized: rawRoll !== '' && rawRoll !== normalizedRollNo,
        name: pick('name', 'fullname', 'studentname'),
        dob: pick('dob', 'dateofbirth', 'birthdate') || '2005-01-01',
        gender: normalizeGender(pick('gender', 'sex')),
        email: pick('email', 'mail'),
        phone: pick('phone', 'mobile', 'contact') || '+1 (415) 555-0000',
        departmentCode: pick('departmentCode', 'department', 'dept', 'departmentcode').toUpperCase(),
        batch: pick('batch', 'year') || '2025-2029',
        currentSemester: Number.isFinite(semNum) && semNum >= 1 && semNum <= 8 ? Math.floor(semNum) : 1,
        address: pick('address') || undefined,
      };
    })
    .filter((row) => row.rollNo || row.name || row.email);
}
