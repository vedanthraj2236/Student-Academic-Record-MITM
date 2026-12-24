-- Student Academic Record Searching System
-- Standalone MySQL 8+ Seed Script (24 students, 5 departments, 25 courses)
-- Default demo password for all accounts below (bcrypt hash for demonstration): replace in production!

USE academic_records;

-- Departments (5)
INSERT INTO departments (code, name, head_name) VALUES
  ('CSE', 'Computer Science & Engineering', 'Dr. Margaret Holloway'),
  ('DS',  'Data Science & Artificial Intelligence', 'Dr. Sanjay Kulkarni'),
  ('ECE', 'Electronics & Communication', 'Dr. Claire Beaumont'),
  ('ME',  'Mechanical Engineering', 'Dr. Henrik Lindholm'),
  ('CE',  'Civil Engineering', 'Dr. Rajeshwar Rao')
ON DUPLICATE KEY UPDATE head_name = VALUES(head_name);

-- Courses (25 across 5 departments & semesters 1-4)
INSERT INTO courses (code, name, credits, department_id, semester) VALUES
  ('CS101', 'Programming & Problem Solving', 4, (SELECT id FROM departments WHERE code='CSE'), 1),
  ('CS201', 'Data Structures & Algorithms', 4, (SELECT id FROM departments WHERE code='CSE'), 2),
  ('CS301', 'Operating Systems', 4, (SELECT id FROM departments WHERE code='CSE'), 3),
  ('CS302', 'Database Management Systems', 4, (SELECT id FROM departments WHERE code='CSE'), 3),
  ('CS401', 'Computer Networks', 3, (SELECT id FROM departments WHERE code='CSE'), 4),
  ('DS101', 'Linear Algebra & Probability', 4, (SELECT id FROM departments WHERE code='DS'), 1),
  ('DS201', 'Statistical Inference', 3, (SELECT id FROM departments WHERE code='DS'), 2),
  ('DS301', 'Machine Learning Foundations', 4, (SELECT id FROM departments WHERE code='DS'), 3),
  ('DS302', 'Data Visualization & Mining', 3, (SELECT id FROM departments WHERE code='DS'), 3),
  ('DS401', 'Deep Learning Systems', 4, (SELECT id FROM departments WHERE code='DS'), 4),
  ('EC101', 'Circuit Theory & Networks', 4, (SELECT id FROM departments WHERE code='ECE'), 1),
  ('EC201', 'Analog Electronic Circuits', 4, (SELECT id FROM departments WHERE code='ECE'), 2),
  ('EC301', 'Signals & Systems', 4, (SELECT id FROM departments WHERE code='ECE'), 3),
  ('EC302', 'Digital Logic Design', 3, (SELECT id FROM departments WHERE code='ECE'), 3),
  ('EC401', 'Microprocessors & Controllers', 4, (SELECT id FROM departments WHERE code='ECE'), 4),
  ('ME101', 'Engineering Mechanics', 4, (SELECT id FROM departments WHERE code='ME'), 1),
  ('ME201', 'Thermodynamics', 4, (SELECT id FROM departments WHERE code='ME'), 2),
  ('ME301', 'Fluid Mechanics', 3, (SELECT id FROM departments WHERE code='ME'), 3),
  ('ME302', 'Strength of Materials', 4, (SELECT id FROM departments WHERE code='ME'), 3),
  ('ME401', 'Manufacturing Processes', 3, (SELECT id FROM departments WHERE code='ME'), 4),
  ('CE101', 'Engineering Graphics & Surveying', 3, (SELECT id FROM departments WHERE code='CE'), 1),
  ('CE201', 'Structural Analysis I', 4, (SELECT id FROM departments WHERE code='CE'), 2),
  ('CE301', 'Geotechnical Engineering', 4, (SELECT id FROM departments WHERE code='CE'), 3),
  ('CE302', 'Hydraulics & Hydrology', 3, (SELECT id FROM departments WHERE code='CE'), 3),
  ('CE401', 'Concrete Technology', 4, (SELECT id FROM departments WHERE code='CE'), 4)
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- 24 Sample Students
INSERT INTO students (roll_no, name, dob, gender, email, phone, department_id, batch, current_semester, address) VALUES
  ('CSE2023001', 'Aarav Mehta', '2004-03-14', 'Male', 'aarav.mehta@university.edu', '+1 (415) 555-0142', (SELECT id FROM departments WHERE code='CSE'), '2023-2027', 4, '412 Oakwood Avenue, North Campus'),
  ('CSE2023002', 'Ananya Sharma', '2004-07-22', 'Female', 'ananya.sharma@university.edu', '+1 (415) 555-0183', (SELECT id FROM departments WHERE code='CSE'), '2023-2027', 4, '128 Maple Terrace, West Wing'),
  ('DS2023001',  'Daniel Chen', '2003-11-05', 'Male', 'daniel.chen@university.edu', '+1 (415) 555-0194', (SELECT id FROM departments WHERE code='DS'), '2023-2027', 4, '89 Cedar Court, South Hall'),
  ('ECE2023001', 'Hannah Brooks', '2004-01-30', 'Female', 'hannah.brooks@university.edu', '+1 (415) 555-0167', (SELECT id FROM departments WHERE code='ECE'), '2023-2027', 4, '205 Birch Lane, East Residence'),
  ('CSE2023003', 'Lucas Fernandez', '2004-05-19', 'Male', 'lucas.fernandez@university.edu', '+1 (415) 555-0211', (SELECT id FROM departments WHERE code='CSE'), '2023-2027', 4, '17 Elm Grove, North Campus'),
  ('CSE2024004', 'Priya Nair', '2005-02-09', 'Female', 'priya.nair@university.edu', '+1 (415) 555-0224', (SELECT id FROM departments WHERE code='CSE'), '2024-2028', 3, '304 Pinecrest Rd, West Wing'),
  ('CSE2022005', 'Ethan Wallace', '2003-08-27', 'Male', 'ethan.wallace@university.edu', '+1 (415) 555-0238', (SELECT id FROM departments WHERE code='CSE'), '2022-2026', 4, '66 Highland St, South Hall'),
  ('CSE2024006', 'Meera Krishnan', '2005-04-12', 'Female', 'meera.krishnan@university.edu', '+1 (415) 555-0245', (SELECT id FROM departments WHERE code='CSE'), '2024-2028', 3, '150 Laurel Way, East Residence'),
  ('DS2023002',  'Sofia Morales', '2004-06-03', 'Female', 'sofia.morales@university.edu', '+1 (415) 555-0256', (SELECT id FROM departments WHERE code='DS'), '2023-2027', 4, '78 Chestnut Ave, North Campus'),
  ('DS2022003',  'Noah Patel', '2003-09-15', 'Male', 'noah.patel@university.edu', '+1 (415) 555-0269', (SELECT id FROM departments WHERE code='DS'), '2022-2026', 4, '219 Aspen Blvd, West Wing'),
  ('DS2024004',  'Grace Okafor', '2005-01-18', 'Female', 'grace.okafor@university.edu', '+1 (415) 555-0273', (SELECT id FROM departments WHERE code='DS'), '2024-2028', 3, '41 Willow Rd, South Hall'),
  ('DS2023005',  'Kieran OConnor', '2004-10-25', 'Male', 'kieran.oconnor@university.edu', '+1 (415) 555-0288', (SELECT id FROM departments WHERE code='DS'), '2023-2027', 4, '95 Summit Dr, East Residence'),
  ('ECE2023002', 'Vikram Deshmukh', '2004-02-14', 'Male', 'vikram.deshmukh@university.edu', '+1 (415) 555-0301', (SELECT id FROM departments WHERE code='ECE'), '2023-2027', 4, '302 Valley View, North Campus'),
  ('ECE2022003', 'Chloe Park', '2003-12-07', 'Female', 'chloe.park@university.edu', '+1 (415) 555-0317', (SELECT id FROM departments WHERE code='ECE'), '2022-2026', 4, '14 Alder St, West Wing'),
  ('ECE2024004', 'Omar Al-Mansoor', '2005-03-29', 'Male', 'omar.almansoor@university.edu', '+1 (415) 555-0329', (SELECT id FROM departments WHERE code='ECE'), '2024-2028', 3, '520 Sycamore Way, South Hall'),
  ('ECE2023005', 'Lakshmi Iyer', '2004-08-11', 'Female', 'lakshmi.iyer@university.edu', '+1 (415) 555-0341', (SELECT id FROM departments WHERE code='ECE'), '2023-2027', 4, '82 Magnolia Pl, East Residence'),
  ('ME2023001',  'Benjamin Carter', '2004-04-05', 'Male', 'benjamin.carter@university.edu', '+1 (415) 555-0354', (SELECT id FROM departments WHERE code='ME'), '2023-2027', 4, '190 Redwood Ave, North Campus'),
  ('ME2022002',  'Rohan Joshi', '2003-07-17', 'Male', 'rohan.joshi@university.edu', '+1 (415) 555-0368', (SELECT id FROM departments WHERE code='ME'), '2022-2026', 4, '27 Spruce Terrace, West Wing'),
  ('ME2024003',  'Amara Nwosu', '2005-05-02', 'Female', 'amara.nwosu@university.edu', '+1 (415) 555-0375', (SELECT id FROM departments WHERE code='ME'), '2024-2028', 3, '112 Juniper Ct, South Hall'),
  ('ME2023004',  'David Kowalski', '2004-11-23', 'Male', 'david.kowalski@university.edu', '+1 (415) 555-0389', (SELECT id FROM departments WHERE code='ME'), '2023-2027', 4, '63 Cypress Ln, East Residence'),
  ('CE2023001',  'Maya Lin', '2004-09-04', 'Female', 'maya.lin@university.edu', '+1 (415) 555-0402', (SELECT id FROM departments WHERE code='CE'), '2023-2027', 4, '408 Hawthorne Dr, North Campus'),
  ('CE2022002',  'Arjun Verma', '2003-06-21', 'Male', 'arjun.verma@university.edu', '+1 (415) 555-0416', (SELECT id FROM departments WHERE code='CE'), '2022-2026', 4, '75 Dogwood Rd, West Wing'),
  ('CE2024003',  'Isabella Conti', '2005-02-28', 'Female', 'isabella.conti@university.edu', '+1 (415) 555-0428', (SELECT id FROM departments WHERE code='CE'), '2024-2028', 3, '231 Hemlock St, South Hall'),
  ('CE2023004',  'Samuel Adeyemi', '2004-12-16', 'Male', 'samuel.adeyemi@university.edu', '+1 (415) 555-0440', (SELECT id FROM departments WHERE code='CE'), '2023-2027', 4, '15 Poplar Ave, East Residence')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- Sample marks entries (illustrative subset for MySQL import; runtime SQLite auto-seeds all semesters)
INSERT INTO marks (student_id, course_id, semester, internal, external, total, grade, grade_point, status) VALUES
  ((SELECT id FROM students WHERE roll_no='CSE2023001'), (SELECT id FROM courses WHERE code='CS101'), 1, 36, 54, 90, 'O', 10, 'Pass'),
  ((SELECT id FROM students WHERE roll_no='CSE2023001'), (SELECT id FROM courses WHERE code='CS201'), 2, 35, 52, 87, 'A+', 9, 'Pass'),
  ((SELECT id FROM students WHERE roll_no='CSE2023002'), (SELECT id FROM courses WHERE code='CS101'), 1, 39, 57, 96, 'O', 10, 'Pass'),
  ((SELECT id FROM students WHERE roll_no='CSE2023002'), (SELECT id FROM courses WHERE code='CS201'), 2, 38, 55, 93, 'O', 10, 'Pass'),
  ((SELECT id FROM students WHERE roll_no='CSE2022005'), (SELECT id FROM courses WHERE code='CS301'), 3, 14, 17, 31, 'F', 0, 'Fail'),
  ((SELECT id FROM students WHERE roll_no='DS2023001'),  (SELECT id FROM courses WHERE code='DS101'), 1, 36, 53, 89, 'A+', 9, 'Pass'),
  ((SELECT id FROM students WHERE roll_no='ECE2023001'), (SELECT id FROM courses WHERE code='EC101'), 1, 34, 51, 85, 'A+', 9, 'Pass'),
  ((SELECT id FROM students WHERE roll_no='ME2023001'),  (SELECT id FROM courses WHERE code='ME101'), 1, 32, 48, 80, 'A+', 9, 'Pass'),
  ((SELECT id FROM students WHERE roll_no='CE2023001'),  (SELECT id FROM courses WHERE code='CE101'), 1, 35, 52, 87, 'A+', 9, 'Pass')
ON DUPLICATE KEY UPDATE total = VALUES(total);

-- Sample attendance entries
INSERT INTO attendance (student_id, course_id, classes_attended, classes_total, percentage) VALUES
  ((SELECT id FROM students WHERE roll_no='CSE2023001'), (SELECT id FROM courses WHERE code='CS101'), 47, 50, 94.00),
  ((SELECT id FROM students WHERE roll_no='CSE2023002'), (SELECT id FROM courses WHERE code='CS101'), 48, 50, 96.00),
  ((SELECT id FROM students WHERE roll_no='CSE2022005'), (SELECT id FROM courses WHERE code='CS301'), 30, 45, 66.67),
  ((SELECT id FROM students WHERE roll_no='DS2023001'),  (SELECT id FROM courses WHERE code='DS101'), 46, 50, 92.00),
  ((SELECT id FROM students WHERE roll_no='ECE2023001'), (SELECT id FROM courses WHERE code='EC101'), 45, 50, 90.00)
ON DUPLICATE KEY UPDATE percentage = VALUES(percentage);
