import { and, eq, notLike } from 'drizzle-orm';
import { db } from './index.ts';
import { students, users } from './schema.ts';
import type { AuthUser, UserRole } from '../types/index.ts';

function sanitizeUrl(url: string | null | undefined): string | null {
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

export async function getOrCreateAuthUser(input: {
  uid: string;
  email: string;
  name?: string | null;
  photoUrl?: string | null;
}): Promise<AuthUser> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const safeName = (input.name ?? '').trim() || normalizedEmail.split('@')[0] || 'User';
  const safePhoto = sanitizeUrl(input.photoUrl);

  try {
    // 1. Check if an account already exists with this exact email (e.g. seeded or admin-created)
    const [existingByUid] = await db
      .select()
      .from(users)
      .where(eq(users.uid, input.uid))
      .limit(1);

    let activeUser = existingByUid;

    if (!activeUser) {
      const [existingByEmail] = await db
        .select()
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);

      if (existingByEmail) {
        // Attach the verified Firebase UID to the existing matching email record
        const [linked] = await db
          .update(users)
          .set({
            uid: input.uid,
            name: existingByEmail.name || safeName,
            photoUrl: existingByEmail.photoUrl || safePhoto,
          })
          .where(eq(users.id, existingByEmail.id))
          .returning();
        activeUser = linked;
      } else {
        // Bootstrap the very first non-seeded Google user as admin so the owner can manage the registry
        const realUsers = await db
          .select({ id: users.id })
          .from(users)
          .where(and(notLike(users.uid, 'seed:%'), notLike(users.uid, 'manual:%')))
          .limit(1);
        const initialRole: UserRole = realUsers.length === 0 ? 'admin' : 'faculty';

        const [upserted] = await db
          .insert(users)
          .values({
            uid: input.uid,
            email: normalizedEmail,
            name: safeName,
            role: initialRole,
            photoUrl: safePhoto,
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: {
              email: normalizedEmail,
              name: safeName,
            },
          })
          .returning();
        activeUser = upserted;
      }
    }

    let studentId: number | null = null;
    let rollNo: string | null = null;
    if (activeUser.role === 'student') {
      const [st] = await db
        .select({ id: students.id, rollNo: students.rollNo })
        .from(students)
        .where(eq(students.userId, activeUser.id))
        .limit(1);
      if (st) {
        studentId = Number(st.id);
        rollNo = st.rollNo;
      }
    }

    return {
      id: Number(activeUser.id),
      name: activeUser.name,
      email: activeUser.email,
      role: activeUser.role,
      photoUrl: sanitizeUrl(activeUser.photoUrl),
      studentId,
      rollNo,
    };
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Unable to synchronize user account.', { cause: error });
  }
}
