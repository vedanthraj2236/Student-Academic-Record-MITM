-- Student Academic Record Searching System
-- Relational Database Schema (MySQL 8+ / MariaDB compatible)

CREATE DATABASE IF NOT EXISTS academic_records
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE academic_records;

-- 1. Users table (authentication & role-based access control)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'faculty', 'student') NOT NULL DEFAULT 'student',
  photo_url VARCHAR(512) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
);

-- 2. Departments table
CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(16) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL UNIQUE,
  head_name VARCHAR(120) NOT NULL
);

-- 3. Courses table
CREATE TABLE IF NOT EXISTS courses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  credits TINYINT UNSIGNED NOT NULL DEFAULT 3,
  department_id INT NOT NULL,
  semester TINYINT UNSIGNED NOT NULL,
  CONSTRAINT fk_courses_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  INDEX idx_courses_dept_sem (department_id, semester)
);

-- 4. Students table
CREATE TABLE IF NOT EXISTS students (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL UNIQUE,
  roll_no VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  dob DATE NOT NULL,
  gender ENUM('Male', 'Female', 'Non-Binary', 'Other') NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(32) NOT NULL,
  department_id INT NOT NULL,
  batch VARCHAR(16) NOT NULL,
  current_semester TINYINT UNSIGNED NOT NULL DEFAULT 1,
  photo_url VARCHAR(512) NULL,
  address VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_students_dept FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT,
  INDEX idx_students_name (name),
  INDEX idx_students_dept_batch (department_id, batch)
);

-- 5. Marks table (semester-wise internal + external assessments)
CREATE TABLE IF NOT EXISTS marks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  course_id INT NOT NULL,
  semester TINYINT UNSIGNED NOT NULL,
  internal DECIMAL(5,2) NOT NULL CHECK (internal >= 0 AND internal <= 40),
  external DECIMAL(5,2) NOT NULL CHECK (external >= 0 AND external <= 60),
  total DECIMAL(5,2) NOT NULL CHECK (total >= 0 AND total <= 100),
  grade VARCHAR(4) NOT NULL,
  grade_point TINYINT UNSIGNED NOT NULL,
  status ENUM('Pass', 'Fail') NOT NULL,
  UNIQUE KEY uq_student_course_sem (student_id, course_id, semester),
  CONSTRAINT fk_marks_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_marks_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  INDEX idx_marks_grade_status (grade, status)
);

-- 6. Attendance table
CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id INT NOT NULL,
  course_id INT NOT NULL,
  classes_attended INT UNSIGNED NOT NULL DEFAULT 0,
  classes_total INT UNSIGNED NOT NULL DEFAULT 0,
  percentage DECIMAL(5,2) NOT NULL CHECK (percentage >= 0 AND percentage <= 100),
  UNIQUE KEY uq_att_student_course (student_id, course_id),
  CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  INDEX idx_att_percentage (percentage)
);
