import { relations } from 'drizzle-orm';
import {
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export type UserRoleType = 'admin' | 'faculty' | 'student';
export type GenderType = 'Male' | 'Female' | 'Non-Binary' | 'Other';
export type PassStatusType = 'Pass' | 'Fail';

// 1. Users table (Firebase Auth UID linkage & RBAC)
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    role: text('role').$type<UserRoleType>().notNull().default('student'),
    photoUrl: text('photo_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_role').on(table.role)]
);

// 2. Departments table
export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull().unique(),
  headName: text('head_name').notNull(),
});

// 3. Courses table
export const courses = pgTable(
  'courses',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    credits: integer('credits').notNull().default(3),
    departmentId: integer('department_id')
      .notNull()
      .references(() => departments.id, { onDelete: 'restrict' }),
    semester: integer('semester').notNull(),
  },
  (table) => [index('idx_courses_dept_sem').on(table.departmentId, table.semester)]
);

// 4. Students table
export const students = pgTable(
  'students',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .unique()
      .references(() => users.id, { onDelete: 'set null' }),
    rollNo: text('roll_no').notNull().unique(),
    name: text('name').notNull(),
    dob: text('dob').notNull(), // YYYY-MM-DD
    gender: text('gender').$type<GenderType>().notNull(),
    email: text('email').notNull().unique(),
    phone: text('phone').notNull(),
    departmentId: integer('department_id')
      .notNull()
      .references(() => departments.id, { onDelete: 'restrict' }),
    batch: text('batch').notNull(),
    currentSemester: integer('current_semester').notNull().default(1),
    photoUrl: text('photo_url'),
    address: text('address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_students_name').on(table.name),
    index('idx_students_dept_batch').on(table.departmentId, table.batch),
  ]
);

// 5. Marks table (semester-wise internal + external assessments)
export const marks = pgTable(
  'marks',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    semester: integer('semester').notNull(),
    internal: doublePrecision('internal').notNull(),
    external: doublePrecision('external').notNull(),
    total: doublePrecision('total').notNull(),
    grade: text('grade').notNull(),
    gradePoint: integer('grade_point').notNull(),
    status: text('status').$type<PassStatusType>().notNull(),
  },
  (table) => [
    uniqueIndex('uq_student_course_sem').on(table.studentId, table.courseId, table.semester),
    index('idx_marks_student').on(table.studentId),
    index('idx_marks_grade_status').on(table.grade, table.status),
  ]
);

// 6. Attendance table
export const attendance = pgTable(
  'attendance',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .notNull()
      .references(() => students.id, { onDelete: 'cascade' }),
    courseId: integer('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    classesAttended: integer('classes_attended').notNull().default(0),
    classesTotal: integer('classes_total').notNull().default(0),
    percentage: doublePrecision('percentage').notNull(),
  },
  (table) => [
    uniqueIndex('uq_att_student_course').on(table.studentId, table.courseId),
    index('idx_attendance_student').on(table.studentId),
    index('idx_att_percentage').on(table.percentage),
  ]
);

// Relations
export const usersRelations = relations(users, ({ one }) => ({
  student: one(students, {
    fields: [users.id],
    references: [students.userId],
  }),
}));

export const departmentsRelations = relations(departments, ({ many }) => ({
  courses: many(courses),
  students: many(students),
}));

export const coursesRelations = relations(courses, ({ one, many }) => ({
  department: one(departments, {
    fields: [courses.departmentId],
    references: [departments.id],
  }),
  marks: many(marks),
  attendance: many(attendance),
}));

export const studentsRelations = relations(students, ({ one, many }) => ({
  user: one(users, {
    fields: [students.userId],
    references: [users.id],
  }),
  department: one(departments, {
    fields: [students.departmentId],
    references: [departments.id],
  }),
  marks: many(marks),
  attendance: many(attendance),
}));

export const marksRelations = relations(marks, ({ one }) => ({
  student: one(students, {
    fields: [marks.studentId],
    references: [students.id],
  }),
  course: one(courses, {
    fields: [marks.courseId],
    references: [courses.id],
  }),
}));

export const attendanceRelations = relations(attendance, ({ one }) => ({
  student: one(students, {
    fields: [attendance.studentId],
    references: [students.id],
  }),
  course: one(courses, {
    fields: [attendance.courseId],
    references: [courses.id],
  }),
}));
