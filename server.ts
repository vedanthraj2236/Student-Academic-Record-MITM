import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { and, asc, desc, eq, or, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  attendance,
  courses,
  departments,
  marks,
  students,
  users,
} from './src/db/schema.ts';
import { seedDatabaseIfEmpty } from './src/db/seed.ts';
import { calculateGrade } from './server/grades.ts';
import { inspectStudentId } from './server/analytics.ts';
import { normalizeStudentId } from './server/bst.ts';
import {
  assertCourseEditAccess,
  canAccessStudent,
  requireAuth,
  requireRole,
  sanitizePhotoUrl,
  signToken,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { getAssignedCourseCodes } from './src/lib/timetable.ts';
import {
  checkDuplicateIdInBst,
  deleteStudentFromBst,
  exportFilteredStudents,
  getBstTelemetry,
  getCohortAnalyticsReport,
  getDashboardStats,
  getSearchSuggestions,
  getStudentProfileById,
  invalidateStudentTree,
  searchStudents,
  traceStudentInBst,
} from './server/repositories/students.ts';
import type { SearchFilters } from './src/types/index.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Validation schemas
const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

const studentSchema = z.object({
  rollNo: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(120),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  gender: z.enum(['Male', 'Female', 'Non-Binary', 'Other']),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(5).max(32),
  departmentId: z.coerce.number().int().positive(),
  batch: z.string().trim().min(4).max(16),
  currentSemester: z.coerce.number().int().min(1).max(8),
  photoUrl: z.string().trim().max(512).optional().nullable(),
  address: z.string().trim().max(255).optional().nullable(),
  password: z.string().min(6).max(128).optional(),
});

const bulkStudentRowSchema = z.object({
  rollNo: z.string().trim().min(1).max(48),
  name: z.string().trim().min(2).max(120),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  gender: z.enum(['Male', 'Female', 'Non-Binary', 'Other']).default('Other'),
  email: z.string().trim().email().max(160),
  phone: z.string().trim().min(5).max(32),
  departmentCode: z.string().trim().min(1).max(16),
  batch: z.string().trim().min(4).max(16),
  currentSemester: z.coerce.number().int().min(1).max(8).default(1),
  address: z.string().trim().max(255).optional().nullable(),
});

const markSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  courseId: z.coerce.number().int().positive(),
  semester: z.coerce.number().int().min(1).max(8),
  internal: z.coerce.number().min(0).max(40),
  external: z.coerce.number().min(0).max(60),
});

const attendanceSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  courseId: z.coerce.number().int().positive(),
  classesAttended: z.coerce.number().int().min(0).max(500),
  classesTotal: z.coerce.number().int().min(1).max(500),
});

const courseSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(160),
  credits: z.coerce.number().int().min(1).max(8),
  departmentId: z.coerce.number().int().positive(),
  semester: z.coerce.number().int().min(1).max(8),
});

const departmentSchema = z.object({
  code: z.string().trim().min(2).max(16),
  name: z.string().trim().min(2).max(120),
  headName: z.string().trim().min(2).max(120),
});

const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(128),
  role: z.enum(['admin', 'faculty', 'student']),
});

const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['admin', 'faculty', 'student']).optional(),
  password: z.string().min(6).max(128).optional(),
});

function isPgCode(err: unknown, code: string): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; cause?: { code?: unknown } };
  return e.code === code || e.cause?.code === code;
}

function parseSearchFilters(query: Request['query']): SearchFilters {
  const sortByRaw = String(query.sortBy ?? 'roll_no');
  const sortBy = ['name', 'roll_no', 'cgpa', 'attendance'].includes(sortByRaw)
    ? (sortByRaw as SearchFilters['sortBy'])
    : 'roll_no';
  const sortDir = String(query.sortDir) === 'desc' ? 'desc' : 'asc';

  return {
    q: typeof query.q === 'string' ? query.q : undefined,
    departmentId: typeof query.departmentId === 'string' ? query.departmentId : undefined,
    courseId: typeof query.courseId === 'string' ? query.courseId : undefined,
    semester: typeof query.semester === 'string' ? query.semester : undefined,
    batch: typeof query.batch === 'string' ? query.batch : undefined,
    minCgpa: typeof query.minCgpa === 'string' ? query.minCgpa : undefined,
    maxCgpa: typeof query.maxCgpa === 'string' ? query.maxCgpa : undefined,
    status: typeof query.status === 'string' ? query.status : undefined,
    minAttendance: typeof query.minAttendance === 'string' ? query.minAttendance : undefined,
    maxAttendance: typeof query.maxAttendance === 'string' ? query.maxAttendance : undefined,
    grade: typeof query.grade === 'string' ? query.grade : undefined,
    sortBy,
    sortDir,
    page: query.page ? Number(query.page) : 1,
    limit: query.limit ? Number(query.limit) : 10,
  };
}

function getCorsOptions(): cors.CorsOptions {
  const configured = (process.env.ALLOWED_ORIGIN ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (configured.length > 0) {
        return callback(null, configured.includes(origin));
      }
      if (process.env.APP_URL && origin === process.env.APP_URL) {
        return callback(null, true);
      }
      if (
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        /\.run\.app$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(cors(getCorsOptions()));
  app.use(express.json({ limit: '5mb' }));

  const api = express.Router();

  // Health check (does not probe DB)
  api.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // -------------------------
  // Role-Based Authentication routes (bcrypt + signed JWT)
  // -------------------------
  api.post('/auth/login', async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email and password.' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    try {
      const [userRow] = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          passwordHash: users.passwordHash,
          role: users.role,
          photoUrl: users.photoUrl,
        })
        .from(users)
        .where(eq(sql`LOWER(${users.email})`, email))
        .limit(1);

      const rawPassword = parsed.data.password;
      const passwordMatches =
        Boolean(userRow?.passwordHash) &&
        (bcrypt.compareSync(rawPassword, userRow!.passwordHash!) ||
          (userRow!.role === 'student' &&
            bcrypt.compareSync(rawPassword.trim().toUpperCase(), userRow!.passwordHash!)));

      if (!userRow || !passwordMatches) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      let studentId: number | null = null;
      let rollNo: string | null = null;
      if (userRow.role === 'student') {
        const [st] = await db
          .select({ id: students.id, rollNo: students.rollNo })
          .from(students)
          .where(eq(students.userId, userRow.id))
          .limit(1);
        if (st) {
          studentId = Number(st.id);
          rollNo = st.rollNo;
        }
      }

      const token = signToken({
        id: Number(userRow.id),
        role: userRow.role,
        email: userRow.email,
      });

      res.json({
        token,
        user: {
          id: Number(userRow.id),
          name: userRow.name,
          email: userRow.email,
          role: userRow.role,
          photoUrl: sanitizePhotoUrl(userRow.photoUrl),
          studentId,
          rollNo,
          assignedCourseCodes: getAssignedCourseCodes(userRow.role, userRow.email),
        },
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
    }
  });

  api.post('/auth/logout', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  api.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  // Admin-only idempotent seed helper
  api.post(
    '/seed',
    requireAuth,
    requireRole('admin'),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const result = await seedDatabaseIfEmpty();
        invalidateStudentTree();
        res.json(result);
      } catch (error) {
        console.error('Seed endpoint error:', error);
        res.status(500).json({ error: 'Unable to seed sample academic records.' });
      }
    }
  );

  // -------------------------
  // Dashboard & Data Science Analytics
  // -------------------------
  api.get(
    '/dashboard',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        res.json(await getDashboardStats());
      } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).json({ error: 'Failed to load dashboard analytics.' });
      }
    }
  );

  api.get(
    '/analytics',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        res.json(await getCohortAnalyticsReport());
      } catch (error) {
        console.error('Analytics error:', error);
        res.status(500).json({ error: 'Failed to compute cohort analytics.' });
      }
    }
  );

  api.get(
    '/analytics/tree',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        res.json(await getBstTelemetry());
      } catch (error) {
        console.error('Tree telemetry error:', error);
        res.status(500).json({ error: 'Failed to read BST telemetry.' });
      }
    }
  );

  api.get(
    '/analytics/tree/trace',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      const rawId = typeof req.query.id === 'string' ? req.query.id : '';
      if (!rawId.trim()) {
        res.status(400).json({ error: 'Provide a student USN / ID to trace (e.g., 4MH25IC043).' });
        return;
      }
      try {
        res.json(await traceStudentInBst(rawId));
      } catch (error) {
        console.error('BST trace error:', error);
        res.status(500).json({ error: 'Failed to trace ID in BST.' });
      }
    }
  );

  // -------------------------
  // Login helper: deterministic student email directory (staff/admin only)
  // -------------------------
  api.get(
    '/cohort/login-directory',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const rows = await db
          .select({
            usn: students.rollNo,
            name: students.name,
            email: students.email,
            batch: students.batch,
            semester: students.currentSemester,
          })
          .from(students)
          .orderBy(asc(students.rollNo));
        res.json(rows);
      } catch (error) {
        console.error('Login directory error:', error);
        res.status(500).json({ error: 'Failed to load student login directory.' });
      }
    }
  );

  // -------------------------
  // Departments
  // -------------------------
  api.get('/departments', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const deptRows = await db
        .select({
          id: departments.id,
          code: departments.code,
          name: departments.name,
          headName: departments.headName,
        })
        .from(departments)
        .orderBy(asc(departments.code));

      const studentCounts = await db
        .select({
          departmentId: students.departmentId,
          count: sql<number>`count(*)::int`,
        })
        .from(students)
        .groupBy(students.departmentId);

      const courseCounts = await db
        .select({
          departmentId: courses.departmentId,
          count: sql<number>`count(*)::int`,
        })
        .from(courses)
        .groupBy(courses.departmentId);

      const stMap = new Map(studentCounts.map((r) => [Number(r.departmentId), Number(r.count)]));
      const coMap = new Map(courseCounts.map((r) => [Number(r.departmentId), Number(r.count)]));

      res.json(
        deptRows.map((d) => ({
          id: Number(d.id),
          code: d.code,
          name: d.name,
          headName: d.headName,
          studentCount: stMap.get(Number(d.id)) ?? 0,
          courseCount: coMap.get(Number(d.id)) ?? 0,
        }))
      );
    } catch (error) {
      console.error('Departments GET error:', error);
      res.status(500).json({ error: 'Failed to load departments.' });
    }
  });

  api.post(
    '/departments',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = departmentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid department data.' });
        return;
      }
      try {
        const [inserted] = await db
          .insert(departments)
          .values({
            code: parsed.data.code.toUpperCase(),
            name: parsed.data.name,
            headName: parsed.data.headName,
          })
          .returning();
        res.status(201).json({
          id: Number(inserted.id),
          code: inserted.code,
          name: inserted.name,
          headName: inserted.headName,
        });
      } catch (err) {
        if (isPgCode(err, '23505')) {
          res.status(409).json({ error: 'A department with this code or name already exists.' });
          return;
        }
        console.error('Department POST error:', err);
        res.status(500).json({ error: 'Failed to create department.' });
      }
    }
  );

  // -------------------------
  // Courses
  // -------------------------
  api.get('/courses', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const conditions = [];
      if (req.query.departmentId) {
        const deptId = Number(req.query.departmentId);
        if (Number.isInteger(deptId) && deptId > 0) {
          conditions.push(eq(courses.departmentId, deptId));
        }
      }
      if (req.query.semester) {
        const sem = Number(req.query.semester);
        if (Number.isInteger(sem) && sem >= 1 && sem <= 8) {
          conditions.push(eq(courses.semester, sem));
        }
      }

      const baseQuery = db
        .select({
          id: courses.id,
          code: courses.code,
          name: courses.name,
          credits: courses.credits,
          departmentId: courses.departmentId,
          departmentCode: departments.code,
          departmentName: departments.name,
          semester: courses.semester,
        })
        .from(courses)
        .innerJoin(departments, eq(departments.id, courses.departmentId));

      const rows =
        conditions.length > 0
          ? await baseQuery
              .where(and(...conditions))
              .orderBy(asc(departments.code), asc(courses.semester), asc(courses.code))
          : await baseQuery.orderBy(asc(departments.code), asc(courses.semester), asc(courses.code));

      res.json(
        rows.map((r) => ({
          id: Number(r.id),
          code: r.code,
          name: r.name,
          credits: Number(r.credits),
          departmentId: Number(r.departmentId),
          departmentCode: r.departmentCode,
          departmentName: r.departmentName,
          semester: Number(r.semester),
        }))
      );
    } catch (error) {
      console.error('Courses GET error:', error);
      res.status(500).json({ error: 'Failed to load courses.' });
    }
  });

  api.post(
    '/courses',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = courseSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid course data.' });
        return;
      }
      try {
        const [deptExists] = await db
          .select({ id: departments.id })
          .from(departments)
          .where(eq(departments.id, parsed.data.departmentId))
          .limit(1);
        if (!deptExists) {
          res.status(404).json({ error: 'Selected department does not exist.' });
          return;
        }
        const [inserted] = await db
          .insert(courses)
          .values({
            code: parsed.data.code.toUpperCase(),
            name: parsed.data.name,
            credits: parsed.data.credits,
            departmentId: parsed.data.departmentId,
            semester: parsed.data.semester,
          })
          .returning();
        res.status(201).json({
          id: Number(inserted.id),
          ...parsed.data,
          code: inserted.code,
        });
      } catch (err) {
        if (isPgCode(err, '23505')) {
          res.status(409).json({ error: 'A course with this code already exists.' });
          return;
        }
        console.error('Course POST error:', err);
        res.status(500).json({ error: 'Failed to create course.' });
      }
    }
  );

  api.put(
    '/courses/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid course ID.' });
        return;
      }
      const parsed = courseSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid course data.' });
        return;
      }
      try {
        const [updated] = await db
          .update(courses)
          .set({
            code: parsed.data.code.toUpperCase(),
            name: parsed.data.name,
            credits: parsed.data.credits,
            departmentId: parsed.data.departmentId,
            semester: parsed.data.semester,
          })
          .where(eq(courses.id, id))
          .returning({ id: courses.id });
        if (!updated) {
          res.status(404).json({ error: 'Course not found.' });
          return;
        }
        invalidateStudentTree();
        res.json({ id, ...parsed.data, code: parsed.data.code.toUpperCase() });
      } catch (err) {
        if (isPgCode(err, '23505')) {
          res.status(409).json({ error: 'Could not update course (check duplicate code).' });
          return;
        }
        console.error('Course PUT error:', err);
        res.status(500).json({ error: 'Failed to update course.' });
      }
    }
  );

  api.delete(
    '/courses/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid course ID.' });
        return;
      }
      try {
        const deleted = await db
          .delete(courses)
          .where(eq(courses.id, id))
          .returning({ id: courses.id });
        if (deleted.length === 0) {
          res.status(404).json({ error: 'Course not found.' });
          return;
        }
        invalidateStudentTree();
        res.json({ ok: true });
      } catch (err) {
        console.error('Course DELETE error:', err);
        res.status(500).json({ error: 'Failed to delete course.' });
      }
    }
  );

  // -------------------------
  // Students (BST-indexed search, suggestions, profile, CRUD, bulk import)
  // -------------------------
  api.get('/students/batches', requireAuth, async (_req: AuthenticatedRequest, res: Response) => {
    try {
      const rows = await db
        .selectDistinct({ batch: students.batch })
        .from(students)
        .orderBy(desc(students.batch));
      res.json(rows.map((r) => r.batch));
    } catch (error) {
      console.error('Batches GET error:', error);
      res.status(500).json({ error: 'Failed to load student batches.' });
    }
  });

  api.get(
    '/students/suggestions',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        res.json(await getSearchSuggestions(q));
      } catch (error) {
        console.error('Suggestions GET error:', error);
        res.status(500).json({ error: 'Failed to fetch suggestions.' });
      }
    }
  );

  api.get(
    '/students/export-data',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const filters = parseSearchFilters(req.query);
        res.json({
          items: await exportFilteredStudents(filters),
          metadata: {
            source: 'Cloud SQL (PostgreSQL) · StudentBST In-Order Index',
            exportedAt: new Date().toISOString(),
          },
        });
      } catch (error) {
        console.error('Export data GET error:', error);
        res.status(500).json({ error: 'Failed to prepare export data.' });
      }
    }
  );

  api.get('/students', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const filters = parseSearchFilters(req.query);
      if (req.user?.role === 'student') {
        if (!req.user.studentId) {
          res.json({ items: [], total: 0, page: 1, limit: 10, totalPages: 1, bstTrace: null });
          return;
        }
        res.json(await searchStudents(filters, req.user.studentId));
        return;
      }
      res.json(await searchStudents(filters));
    } catch (error) {
      console.error('Students GET error:', error);
      res.status(500).json({ error: 'Failed to search student records.' });
    }
  });

  api.get('/students/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const studentId = Number(req.params.id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      res.status(400).json({ error: 'Invalid student ID.' });
      return;
    }
    if (!canAccessStudent(req.user!, studentId)) {
      res.status(403).json({ error: 'Students may only view their own academic record.' });
      return;
    }
    try {
      const profile = await getStudentProfileById(studentId);
      if (!profile) {
        res.status(404).json({ error: 'Student record not found.' });
        return;
      }
      res.json(profile);
    } catch (error) {
      console.error('Student profile GET error:', error);
      res.status(500).json({ error: 'Failed to load student profile.' });
    }
  });

  api.post(
    '/students',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = studentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid student details.' });
        return;
      }
      const d = parsed.data;
      const idCheck = inspectStudentId(d.rollNo);
      if (!idCheck.valid) {
        res.status(400).json({ error: idCheck.reason ?? 'Invalid student ID format.' });
        return;
      }
      const rollNo = idCheck.normalized;

      // Reject duplicate normalized ID via the BST first
      if (await checkDuplicateIdInBst(rollNo)) {
        res.status(409).json({ error: `Duplicate ID "${rollNo}" rejected by BST index.` });
        return;
      }

      const safePhoto = sanitizePhotoUrl(d.photoUrl);

      try {
        const [dept] = await db
          .select({ id: departments.id })
          .from(departments)
          .where(eq(departments.id, d.departmentId))
          .limit(1);
        if (!dept) {
          res.status(400).json({ error: 'Selected department does not exist.' });
          return;
        }

        const pw = d.password && d.password.length >= 6 ? d.password : 'Student@123';
        const hash = bcrypt.hashSync(pw, 10);
        const normalizedEmail = d.email.toLowerCase();

        const createdId = await db.transaction(async (tx) => {
          const [userRow] = await tx
            .insert(users)
            .values({
              uid: `manual:student:${rollNo}:${crypto.randomUUID().slice(0, 8)}`,
              name: d.name,
              email: normalizedEmail,
              passwordHash: hash,
              role: 'student',
              photoUrl: safePhoto,
            })
            .returning({ id: users.id });

          const [stRow] = await tx
            .insert(students)
            .values({
              userId: userRow.id,
              rollNo,
              name: d.name,
              dob: d.dob,
              gender: d.gender,
              email: normalizedEmail,
              phone: d.phone,
              departmentId: d.departmentId,
              batch: d.batch,
              currentSemester: d.currentSemester,
              photoUrl: safePhoto,
              address: d.address ?? null,
            })
            .returning({ id: students.id });

          return Number(stRow.id);
        });

        invalidateStudentTree();
        const created = await getStudentProfileById(createdId);
        res.status(201).json(created);
      } catch (err) {
        if (isPgCode(err, '23505')) {
          res.status(409).json({ error: 'A student with that roll number or email already exists.' });
          return;
        }
        console.error('Student POST error:', err);
        res.status(500).json({ error: 'Unable to create student record.' });
      }
    }
  );

  api.put(
    '/students/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        res.status(400).json({ error: 'Invalid student ID.' });
        return;
      }
      const parsed = studentSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid student details.' });
        return;
      }
      const d = parsed.data;
      const idCheck = inspectStudentId(d.rollNo);
      if (!idCheck.valid) {
        res.status(400).json({ error: idCheck.reason ?? 'Invalid student ID format.' });
        return;
      }
      const rollNo = idCheck.normalized;
      const safePhoto = sanitizePhotoUrl(d.photoUrl);

      try {
        const [existing] = await db
          .select({ id: students.id, userId: students.userId, rollNo: students.rollNo })
          .from(students)
          .where(eq(students.id, studentId))
          .limit(1);
        if (!existing) {
          res.status(404).json({ error: 'Student not found.' });
          return;
        }

        if (normalizeStudentId(existing.rollNo) !== rollNo && (await checkDuplicateIdInBst(rollNo))) {
          res.status(409).json({ error: `Duplicate ID "${rollNo}" rejected by BST index.` });
          return;
        }

        await db.transaction(async (tx) => {
          await tx
            .update(students)
            .set({
              rollNo,
              name: d.name,
              dob: d.dob,
              gender: d.gender,
              email: d.email.toLowerCase(),
              phone: d.phone,
              departmentId: d.departmentId,
              batch: d.batch,
              currentSemester: d.currentSemester,
              photoUrl: safePhoto,
              address: d.address ?? null,
            })
            .where(eq(students.id, studentId));

          if (existing.userId) {
            await tx
              .update(users)
              .set({
                name: d.name,
                email: d.email.toLowerCase(),
                photoUrl: safePhoto,
              })
              .where(eq(users.id, existing.userId));
          }
        });

        invalidateStudentTree();
        res.json(await getStudentProfileById(studentId));
      } catch (err) {
        if (isPgCode(err, '23505')) {
          res
            .status(409)
            .json({ error: 'Roll number or email is already assigned to another record.' });
          return;
        }
        console.error('Student PUT error:', err);
        res.status(500).json({ error: 'Unable to update student record.' });
      }
    }
  );

  api.delete(
    '/students/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        res.status(400).json({ error: 'Invalid student ID.' });
        return;
      }
      try {
        const [existing] = await db
          .select({ userId: students.userId, rollNo: students.rollNo })
          .from(students)
          .where(eq(students.id, studentId))
          .limit(1);
        if (!existing) {
          res.status(404).json({ error: 'Student not found.' });
          return;
        }

        // Execute real BST delete first to capture leaf / 1-child / 2-child case telemetry
        const bstDelete = await deleteStudentFromBst(existing.rollNo);

        await db.transaction(async (tx) => {
          await tx.delete(students).where(eq(students.id, studentId));
          if (existing.userId) {
            await tx
              .delete(users)
              .where(and(eq(users.id, existing.userId), eq(users.role, 'student')));
          }
        });

        invalidateStudentTree();
        res.json({
          ok: true,
          bstDelete: {
            caseType: bstDelete.caseType,
            replacedByKey: bstDelete.replacedByKey,
            comparisons: bstDelete.comparisons,
            hops: bstDelete.hops,
            treeHeight: bstDelete.treeHeight,
          },
        });
      } catch (err) {
        console.error('Student DELETE error:', err);
        res.status(500).json({ error: 'Failed to delete student record.' });
      }
    }
  );

  api.post(
    '/students/bulk-import',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const rows = req.body?.rows;
      if (!Array.isArray(rows) || rows.length === 0) {
        res.status(400).json({ error: 'Provide a non-empty list of student rows.' });
        return;
      }
      if (rows.length > 500) {
        res.status(400).json({ error: 'Maximum 500 rows allowed per import batch.' });
        return;
      }

      try {
        const depts = await db
          .select({ id: departments.id, code: departments.code })
          .from(departments);
        const deptMap = new Map(depts.map((d) => [d.code.toUpperCase(), Number(d.id)]));
        const defaultHash = bcrypt.hashSync('Student@123', 10);

        let imported = 0;
        let normalizedIds = 0;
        const errors: { row: number; message: string }[] = [];
        const warnings: { row: number; message: string }[] = [];
        const seenBatchIds = new Set<string>();

        for (let idx = 0; idx < rows.length; idx += 1) {
          const parsed = bulkStudentRowSchema.safeParse(rows[idx]);
          if (!parsed.success) {
            errors.push({
              row: idx + 1,
              message: parsed.error.issues[0]?.message ?? 'Invalid or missing row fields.',
            });
            continue;
          }
          const d = parsed.data;
          const idCheck = inspectStudentId(d.rollNo);
          if (!idCheck.valid) {
            errors.push({
              row: idx + 1,
              message: idCheck.reason ?? `Invalid ID "${d.rollNo}".`,
            });
            continue;
          }
          const rollNo = idCheck.normalized;
          if (idCheck.wasNormalized) {
            normalizedIds += 1;
            warnings.push({
              row: idx + 1,
              message: `Normalized ID "${d.rollNo}" → "${rollNo}".`,
            });
          }

          if (seenBatchIds.has(rollNo)) {
            errors.push({
              row: idx + 1,
              message: `Duplicate ID "${rollNo}" repeated within this import batch.`,
            });
            continue;
          }

          const deptId = deptMap.get(d.departmentCode.toUpperCase());
          if (!deptId) {
            errors.push({
              row: idx + 1,
              message: `Unknown department code "${d.departmentCode}".`,
            });
            continue;
          }

          try {
            const email = d.email.toLowerCase();
            const dupInBst = await checkDuplicateIdInBst(rollNo);
            const [dupInDb] = await db
              .select({ id: students.id })
              .from(students)
              .where(or(eq(students.rollNo, rollNo), eq(students.email, email)))
              .limit(1);

            if (dupInBst || dupInDb) {
              errors.push({
                row: idx + 1,
                message: `Skipped duplicate roll no. "${rollNo}" or email.`,
              });
              continue;
            }

            await db.transaction(async (tx) => {
              const [userRes] = await tx
                .insert(users)
                .values({
                  uid: `manual:student:${rollNo}:${crypto.randomUUID().slice(0, 8)}`,
                  name: d.name,
                  email,
                  passwordHash: defaultHash,
                  role: 'student',
                  photoUrl: null,
                })
                .returning({ id: users.id });

              await tx.insert(students).values({
                userId: userRes.id,
                rollNo,
                name: d.name,
                dob: d.dob,
                gender: d.gender,
                email,
                phone: d.phone,
                departmentId: deptId,
                batch: d.batch,
                currentSemester: d.currentSemester,
                photoUrl: null,
                address: d.address ?? null,
              });
            });
            seenBatchIds.add(rollNo);
            imported += 1;
          } catch {
            errors.push({
              row: idx + 1,
              message: `Database error importing "${rollNo}".`,
            });
          }
        }

        if (imported > 0) invalidateStudentTree();
        res.json({ imported, skipped: errors.length, normalizedIds, errors, warnings });
      } catch (err) {
        console.error('Bulk import error:', err);
        res.status(500).json({ error: 'Bulk import failed.' });
      }
    }
  );

  // -------------------------
  // Marks & Attendance (Admin / Faculty)
  // -------------------------
  api.post(
    '/marks',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = markSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid marks input.' });
        return;
      }
      const { studentId, courseId, semester, internal, external } = parsed.data;
      const graded = calculateGrade(internal, external);

      try {
        const [stExists] = await db
          .select({ id: students.id })
          .from(students)
          .where(eq(students.id, studentId))
          .limit(1);
        const [courseExists] = await db
          .select({ id: courses.id, code: courses.code })
          .from(courses)
          .where(eq(courses.id, courseId))
          .limit(1);

        if (!stExists || !courseExists) {
          res.status(404).json({ error: 'Student or course not found.' });
          return;
        }

        const access = assertCourseEditAccess(req.user, courseExists.code);
        if (!access.allowed) {
          res.status(403).json({ error: access.message });
          return;
        }

        const [existing] = await db
          .select({ id: marks.id })
          .from(marks)
          .where(
            and(
              eq(marks.studentId, studentId),
              eq(marks.courseId, courseId),
              eq(marks.semester, semester)
            )
          )
          .limit(1);

        if (existing) {
          await db
            .update(marks)
            .set({
              internal,
              external,
              total: graded.total,
              grade: graded.grade,
              gradePoint: graded.gradePoint,
              status: graded.status,
            })
            .where(eq(marks.id, existing.id));
          invalidateStudentTree();
          res.json({
            id: Number(existing.id),
            studentId,
            courseId,
            semester,
            internal,
            external,
            ...graded,
          });
          return;
        }

        const [inserted] = await db
          .insert(marks)
          .values({
            studentId,
            courseId,
            semester,
            internal,
            external,
            total: graded.total,
            grade: graded.grade,
            gradePoint: graded.gradePoint,
            status: graded.status,
          })
          .returning({ id: marks.id });

        invalidateStudentTree();
        res.status(201).json({
          id: Number(inserted.id),
          studentId,
          courseId,
          semester,
          internal,
          external,
          ...graded,
        });
      } catch (err) {
        console.error('Marks POST error:', err);
        res.status(500).json({ error: 'Failed to save marks.' });
      }
    }
  );

  api.delete(
    '/marks/:id',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid mark record ID.' });
        return;
      }
      try {
        const [existingMark] = await db
          .select({ id: marks.id, courseCode: courses.code })
          .from(marks)
          .innerJoin(courses, eq(courses.id, marks.courseId))
          .where(eq(marks.id, id))
          .limit(1);
        if (!existingMark) {
          res.status(404).json({ error: 'Mark record not found.' });
          return;
        }

        const access = assertCourseEditAccess(req.user, existingMark.courseCode);
        if (!access.allowed) {
          res.status(403).json({ error: access.message });
          return;
        }

        await db.delete(marks).where(eq(marks.id, id));
        invalidateStudentTree();
        res.json({ ok: true });
      } catch (err) {
        console.error('Marks DELETE error:', err);
        res.status(500).json({ error: 'Failed to delete mark record.' });
      }
    }
  );

  api.post(
    '/attendance',
    requireAuth,
    requireRole('admin', 'faculty'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = attendanceSchema.safeParse(req.body);
      if (!parsed.success) {
        res
          .status(400)
          .json({ error: parsed.error.issues[0]?.message ?? 'Invalid attendance input.' });
        return;
      }
      const { studentId, courseId, classesAttended, classesTotal } = parsed.data;
      if (classesAttended > classesTotal) {
        res.status(400).json({ error: 'Classes attended cannot exceed total classes.' });
        return;
      }
      const percentage = Math.round((classesAttended / classesTotal) * 10000) / 100;

      try {
        const [stExists] = await db
          .select({ id: students.id })
          .from(students)
          .where(eq(students.id, studentId))
          .limit(1);
        const [courseExists] = await db
          .select({ id: courses.id, code: courses.code })
          .from(courses)
          .where(eq(courses.id, courseId))
          .limit(1);

        if (!stExists || !courseExists) {
          res.status(404).json({ error: 'Student or course not found.' });
          return;
        }

        const access = assertCourseEditAccess(req.user, courseExists.code);
        if (!access.allowed) {
          res.status(403).json({ error: access.message });
          return;
        }

        const [existing] = await db
          .select({ id: attendance.id })
          .from(attendance)
          .where(and(eq(attendance.studentId, studentId), eq(attendance.courseId, courseId)))
          .limit(1);

        if (existing) {
          await db
            .update(attendance)
            .set({ classesAttended, classesTotal, percentage })
            .where(eq(attendance.id, existing.id));
          invalidateStudentTree();
          res.json({
            id: Number(existing.id),
            studentId,
            courseId,
            classesAttended,
            classesTotal,
            percentage,
          });
          return;
        }

        const [inserted] = await db
          .insert(attendance)
          .values({ studentId, courseId, classesAttended, classesTotal, percentage })
          .returning({ id: attendance.id });

        invalidateStudentTree();
        res.status(201).json({
          id: Number(inserted.id),
          studentId,
          courseId,
          classesAttended,
          classesTotal,
          percentage,
        });
      } catch (err) {
        console.error('Attendance POST error:', err);
        res.status(500).json({ error: 'Failed to save attendance.' });
      }
    }
  );

  // -------------------------
  // Users management (Admin only)
  // -------------------------
  api.get(
    '/users',
    requireAuth,
    requireRole('admin'),
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const rows = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            role: users.role,
            photoUrl: users.photoUrl,
            createdAt: users.createdAt,
            linkedRollNo: students.rollNo,
          })
          .from(users)
          .leftJoin(students, eq(students.userId, users.id))
          .orderBy(
            sql`CASE ${users.role} WHEN 'admin' THEN 1 WHEN 'faculty' THEN 2 ELSE 3 END`,
            asc(users.name)
          );

        res.json(
          rows.map((r) => ({
            id: Number(r.id),
            name: r.name,
            email: r.email,
            role: r.role,
            photoUrl: sanitizePhotoUrl(r.photoUrl),
            createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
            linkedRollNo: r.linkedRollNo ?? null,
          }))
        );
      } catch (error) {
        console.error('Users GET error:', error);
        res.status(500).json({ error: 'Failed to load user accounts.' });
      }
    }
  );

  api.post(
    '/users',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = userCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid user details.' });
        return;
      }
      const hash = bcrypt.hashSync(parsed.data.password, 10);
      const email = parsed.data.email.toLowerCase();
      try {
        const [inserted] = await db
          .insert(users)
          .values({
            uid: `manual:${parsed.data.role}:${crypto.randomUUID().slice(0, 12)}`,
            name: parsed.data.name,
            email,
            passwordHash: hash,
            role: parsed.data.role,
            photoUrl: null,
          })
          .returning();
        res.status(201).json({
          id: Number(inserted.id),
          name: inserted.name,
          email: inserted.email,
          role: inserted.role,
        });
      } catch (err) {
        if (isPgCode(err, '23505')) {
          res.status(409).json({ error: 'An account with this email already exists.' });
          return;
        }
        console.error('User POST error:', err);
        res.status(500).json({ error: 'Failed to create user account.' });
      }
    }
  );

  api.put(
    '/users/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const parsed = userUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
        return;
      }
      try {
        const [existing] = await db
          .select({ id: users.id, name: users.name, role: users.role })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        if (!existing) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        const nextName = parsed.data.name ?? existing.name;
        const nextRole = parsed.data.role ?? existing.role;
        const updatePayload: { name: string; role: typeof nextRole; passwordHash?: string } = {
          name: nextName,
          role: nextRole,
        };
        if (parsed.data.password) {
          updatePayload.passwordHash = bcrypt.hashSync(parsed.data.password, 10);
        }

        await db.update(users).set(updatePayload).where(eq(users.id, userId));
        res.json({ id: userId, name: nextName, role: nextRole });
      } catch (err) {
        console.error('User PUT error:', err);
        res.status(500).json({ error: 'Failed to update user account.' });
      }
    }
  );

  api.delete(
    '/users/:id',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      if (req.user?.id === userId) {
        res.status(400).json({ error: 'You cannot delete your own active account.' });
        return;
      }
      try {
        const deleted = await db
          .delete(users)
          .where(eq(users.id, userId))
          .returning({ id: users.id });
        if (deleted.length === 0) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }
        res.json({ ok: true });
      } catch (err) {
        console.error('User DELETE error:', err);
        res.status(500).json({ error: 'Failed to delete user account.' });
      }
    }
  );

  app.use('/api', api);

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[Server Error]', err.message);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Student Academic Record Searching System running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
