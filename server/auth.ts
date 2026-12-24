import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { db } from '../src/db/index.ts';
import { students, users } from '../src/db/schema.ts';
import type { AuthUser, UserRole } from '../src/types/index.ts';
import {
  canUserEditCourse,
  getAssignedCourseCodes,
  getCourseOwnerLabel,
} from '../src/lib/timetable.ts';

// Use process.env.JWT_SECRET when provided, else ephemeral in-memory random secret
const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const JWT_EXPIRES_IN = '8h';

export interface TokenPayload {
  sub: number;
  role: UserRole;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function signToken(user: { id: number; role: UserRole; email: string }): string {
  const payload: TokenPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function sanitizePhotoUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

export async function loadUserById(userId: number): Promise<AuthUser | null> {
  const [userRow] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      photoUrl: users.photoUrl,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!userRow) return null;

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

  return {
    id: Number(userRow.id),
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    photoUrl: sanitizePhotoUrl(userRow.photoUrl),
    studentId,
    rollNo,
    assignedCourseCodes: getAssignedCourseCodes(userRow.role, userRow.email),
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  let decoded: TokenPayload;
  try {
    decoded = jwt.verify(token, JWT_SECRET) as unknown as TokenPayload;
  } catch {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const userId = Number(decoded.sub);
  if (!Number.isInteger(userId) || userId <= 0) {
    res.status(401).json({ error: 'Invalid session token.' });
    return;
  }

  try {
    const user = await loadUserById(userId);
    if (!user) {
      res.status(401).json({ error: 'Account no longer exists.' });
      return;
    }
    req.user = user;
    next();
  } catch (error) {
    console.error('Failed to load authenticated user from database:', error);
    res.status(500).json({ error: 'Unable to verify account status. Please try again.' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export function canAccessStudent(user: AuthUser, studentId: number): boolean {
  if (user.role === 'admin' || user.role === 'faculty') return true;
  return user.role === 'student' && user.studentId === studentId;
}

export function assertCourseEditAccess(
  user: AuthUser | undefined,
  courseCode: string
): { allowed: true } | { allowed: false; message: string } {
  if (!user) {
    return { allowed: false, message: 'Authentication required.' };
  }
  if (canUserEditCourse(user, courseCode)) {
    return { allowed: true };
  }
  const owner = getCourseOwnerLabel(courseCode);
  return {
    allowed: false,
    message: `Restricted: only ${owner} (or Administrator) may modify ${courseCode.toUpperCase()} records.`,
  };
}
