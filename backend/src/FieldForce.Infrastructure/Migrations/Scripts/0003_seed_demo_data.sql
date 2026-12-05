-- 0003 – Demo data so the system is usable straight after `docker compose up`.
-- DEMO ONLY: every demo account password is  Demo@123  (BCrypt hash below).
-- Job dates are relative to the day the database is created, so the demo always has
-- "yesterday / today / this week". Reset before a demo with:  docker compose down -v
-- CURDATE()/NOW() use the MySQL container time zone (APP_TIMEZONE); stored timestamps are UTC.

SET @pwd = '$2b$11$t76XP/icOJLinWKxKvIp2uxIfBbDZTqDhwb3zQQiS5S8noO9VINJi';
SET @today = CURDATE();
-- minutes between local company time and UTC (e.g. 300 for UTC+5); converts local job times to UTC timestamps
SET @utc_offset_min = ROUND(TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) / 60);

-- ---------------------------------------------------------------- users (ids 1–9)
INSERT INTO users (id, full_name, email, password_hash, role, phone, is_active) VALUES
 (1, 'Ayesha Siddiqui', 'admin@fieldforce.local',    @pwd, 'Admin',      '+92 300 1110001', 1),
 (2, 'Hamza Qureshi',   'planner@fieldforce.local',  @pwd, 'Planner',    '+92 300 1110002', 1),
 (3, 'Fatima Noor',     'planner2@fieldforce.local', @pwd, 'Planner',    '+92 300 1110003', 1),
 (4, 'Usman Tariq',     'staff1@fieldforce.local',   @pwd, 'FieldStaff', '+92 301 2220004', 1),
 (5, 'Zainab Malik',    'staff2@fieldforce.local',   @pwd, 'FieldStaff', '+92 301 2220005', 1),
 (6, 'Ali Raza',        'staff3@fieldforce.local',   @pwd, 'FieldStaff', '+92 301 2220006', 1),
 (7, 'Hira Javed',      'staff4@fieldforce.local',   @pwd, 'FieldStaff', '+92 301 2220007', 1),
 (8, 'Omar Farooq',     'staff5@fieldforce.local',   @pwd, 'FieldStaff', '+92 301 2220008', 1),
 (9, 'Kamran Iqbal',    'former.staff@fieldforce.local', @pwd, 'FieldStaff', '+92 301 2220009', 0);  -- inactive: cannot log in

-- ---------------------------------------------------------------- customers (ids 1–6, fictional)
INSERT INTO customers (id, name, contact_name, contact_phone, contact_email, notes) VALUES
 (1, 'Green Valley Apartments', 'Imran Shah',    '+92 42 3570 1001', 'facilities@greenvalley.example', 'Residential complex, 3 towers. Gate pass needed.'),
 (2, 'Ravi Textiles Ltd',       'Saima Butt',    '+92 42 3570 1002', 'ops@ravitextiles.example',       'Factory – safety shoes required on site.'),
 (3, 'City Care Hospital',      'Dr. Naveed Akhtar', '+92 42 3570 1003', 'admin@citycare.example',     'Work in patient areas only after 10:00.'),
 (4, 'Shalimar Foods',          'Adeel Rana',    '+92 42 3570 1004', 'maintenance@shalimarfoods.example', NULL),
 (5, 'Canal View Offices',      'Mehwish Khan',  '+92 42 3570 1005', 'reception@canalview.example',    'Shared office building, park in basement B2.'),
 (6, 'Model Town Schools Trust','Tahir Mehmood', '+92 42 3570 1006', 'estates@mtschools.example',      'Visits on school days 08:00–14:00 only.');

-- ---------------------------------------------------------------- sites (ids 1–12, Lahore)
INSERT INTO sites (id, customer_id, name, address_line, city, latitude, longitude, access_notes) VALUES
 (1,  1, 'Tower A',               '12 Main Boulevard, Gulberg III',      'Lahore', 31.520400, 74.358700, 'Ask for the caretaker at the lobby.'),
 (2,  1, 'Tower C',               '14 Main Boulevard, Gulberg III',      'Lahore', 31.521900, 74.360100, NULL),
 (3,  2, 'Spinning Unit',         'Plot 45, Sundar Industrial Estate',   'Lahore', 31.301000, 74.143000, 'Report to security gate 2.'),
 (4,  2, 'Head Office',           '88 Ferozepur Road, Township',         'Lahore', 31.450500, 74.307500, NULL),
 (5,  3, 'Main Hospital',         '5 Jail Road, Shadman',                'Lahore', 31.538000, 74.335200, 'Use the service entrance at the back.'),
 (6,  3, 'DHA Clinic',            '21 Y Block, DHA Phase 3',             'Lahore', 31.477300, 74.381600, NULL),
 (7,  4, 'Production Plant',      'Multan Road, Thokar Niaz Baig',       'Lahore', 31.470500, 74.242000, 'Hairnet and coat provided at reception.'),
 (8,  4, 'Cold Storage',          'Canal Bank Road, Wapda Town',         'Lahore', 31.430000, 74.265000, NULL),
 (9,  5, 'Canal View Block 1',    '3 Canal Road, Garden Town',           'Lahore', 31.502500, 74.321800, 'Basement parking B2.'),
 (10, 5, 'Canal View Block 2',    '5 Canal Road, Garden Town',           'Lahore', 31.503800, 74.323500, NULL),
 (11, 6, 'Junior Campus',         '7 C Block, Model Town',               'Lahore', 31.483400, 74.326600, 'School hours only.'),
 (12, 6, 'Senior Campus',         '19 J Block, Johar Town',              'Lahore', 31.469700, 74.272800, NULL);

-- ---------------------------------------------------------------- jobs
-- d = days from today. Status and assignee are set as if the work had really happened;
-- the matching status history is generated from these rows further down.
INSERT INTO jobs (title, description, site_id, scheduled_date, window_start, window_end, priority, assigned_user_id, status, failure_reason, created_by, created_at) VALUES
 -- yesterday
 ('Lift inspection',           'Quarterly inspection of both passenger lifts. Record certificate numbers.', 1,  DATE_ADD(@today, INTERVAL -1 DAY), '09:00', '11:00', 'Normal', 4, 'Completed', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 4 DAY),
 ('Generator service',         'Oil and filter change on the 250 kVA standby generator.',                  3,  DATE_ADD(@today, INTERVAL -1 DAY), '10:00', '13:00', 'High',   5, 'Completed', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 4 DAY),
 ('Fire alarm test',           'Weekly test of all call points on floors 1–4.',                           5,  DATE_ADD(@today, INTERVAL -1 DAY), '14:00', '16:00', 'High',   6, 'Failed', 'Site contact unavailable; building access refused by security.', 3, UTC_TIMESTAMP(3) - INTERVAL 3 DAY),
 ('Water tank cleaning',       'Clean and disinfect the rooftop tanks. Photos before and after.',          2,  DATE_ADD(@today, INTERVAL -1 DAY), '15:00', '17:00', 'Normal', 7, 'Assigned', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 3 DAY),  -- overdue
 -- today
 ('Chiller maintenance',       'Check refrigerant pressure and clean condenser coils.',                    8,  @today, '08:00', '10:00', 'High',   4, 'Completed', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 2 DAY),
 ('Boiler safety check',       'Annual safety check. Customer needs the signed report for insurance.',     7,  @today, '08:30', '10:30', 'Urgent', 5, 'Completed', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 2 DAY),
 ('UPS battery replacement',   'Replace 8 batteries in the server-room UPS. Dispose of old ones.',          9,  @today, '10:00', '12:00', 'High',   4, 'Started',   NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 2 DAY),
 ('CCTV camera repair',        'Two cameras at the car park show no picture.',                             10, @today, '11:00', '13:00', 'Normal', 6, 'Started',   NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 2 DAY),
 ('Air conditioner service',   'Service 6 split units in the staff room and library.',                     11, @today, '09:00', '10:00', 'Normal', 7, 'Assigned',  NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 2 DAY),  -- overdue by the afternoon
 ('Pump motor inspection',     'Vibration and temperature readings on both pumps.',                        3,  @today, '13:00', '15:00', 'Normal', 5, 'Assigned',  NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Electrical panel survey',   'Thermal scan of main distribution boards.',                                4,  @today, '14:00', '16:30', 'High',   8, 'Assigned',  NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Emergency lighting test',   '3-hour duration test of emergency lights, east wing.',                     6,  @today, '15:00', '18:00', 'Normal', 6, 'Assigned',  NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Door access fault',         'Main entrance card reader rejects valid cards.',                           12, @today, '12:00', '14:00', 'Urgent', NULL, 'Created', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 5 HOUR),  -- unassigned
 ('Leaking pipe in kitchen',   'Ground floor kitchen, under the sink.',                                    1,  @today, '15:00', '17:00', 'High',   NULL, 'Created', NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 3 HOUR),  -- unassigned
 ('Projector installation',    'Mount and connect projector in room 204.',                                 11, @today, '16:00', '17:30', 'Low',    NULL, 'Created', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 2 HOUR),  -- unassigned
 -- rest of the week
 ('Lift inspection',           'Quarterly inspection, Tower C.',                                           2,  DATE_ADD(@today, INTERVAL 1 DAY), '09:00', '11:00', 'Normal', 4, 'Assigned', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Compressor overhaul',       'Planned overhaul of compressor #2. Bring the spare kit.',                  7,  DATE_ADD(@today, INTERVAL 1 DAY), '10:00', '15:00', 'High',   5, 'Assigned', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Solar panel cleaning',      'Clean 40 panels on the roof; note any cracked glass.',                     12, DATE_ADD(@today, INTERVAL 1 DAY), '08:00', '10:00', 'Low',    NULL, 'Created', NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 6 HOUR),
 ('Network cabinet tidy-up',   'Re-label and tidy cables in floor 3 cabinet.',                             9,  DATE_ADD(@today, INTERVAL 2 DAY), '11:00', '13:00', 'Low',    6, 'Assigned', NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Fire extinguisher refill',  'Refill and tag 25 extinguishers.',                                         5,  DATE_ADD(@today, INTERVAL 2 DAY), '09:00', '12:00', 'Normal', 7, 'Assigned', NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Cold room temperature fault','Cold room 2 is 4 °C above set point.',                                    8,  DATE_ADD(@today, INTERVAL 2 DAY), '13:00', '15:00', 'Urgent', NULL, 'Created', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 1 HOUR),
 ('Roof leak survey',          'Survey after rain; mark leak points on the plan.',                         10, DATE_ADD(@today, INTERVAL 3 DAY), '10:00', '12:00', 'Normal', 8, 'Assigned', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Generator load test',       '2-hour load bank test.',                                                   4,  DATE_ADD(@today, INTERVAL 3 DAY), '14:00', '17:00', 'High',   4, 'Assigned', NULL, 2, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Playground equipment check','Monthly safety check of swings and slides.',                               11, DATE_ADD(@today, INTERVAL 4 DAY), '08:00', '09:30', 'Normal', 5, 'Assigned', NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 1 DAY),
 ('Water pressure complaint',  'Residents on floors 10–12 report low pressure.',                           1,  DATE_ADD(@today, INTERVAL 5 DAY), '10:00', '12:00', 'Normal', NULL, 'Created', NULL, 3, UTC_TIMESTAMP(3) - INTERVAL 30 MINUTE);

-- Realistic start/finish timestamps (local window times converted to UTC)
UPDATE jobs SET started_at = TIMESTAMP(scheduled_date, window_start) + INTERVAL 10 MINUTE - INTERVAL @utc_offset_min MINUTE
 WHERE status IN ('Started', 'Completed');
UPDATE jobs SET completed_at = TIMESTAMP(scheduled_date, window_end) - INTERVAL 15 MINUTE - INTERVAL @utc_offset_min MINUTE
 WHERE status = 'Completed';
UPDATE jobs SET completed_at = TIMESTAMP(scheduled_date, window_start) + INTERVAL 20 MINUTE - INTERVAL @utc_offset_min MINUTE
 WHERE status = 'Failed';   -- failed before starting work
UPDATE jobs SET row_version = CASE status
        WHEN 'Created' THEN 1 WHEN 'Assigned' THEN 2 WHEN 'Started' THEN 3 ELSE 4 END;

-- ---------------------------------------------------------------- status history (derived from the jobs above)
INSERT INTO job_status_history (job_id, old_status, new_status, changed_by, changed_at)
SELECT id, NULL, 'Created', created_by, created_at FROM jobs;

INSERT INTO job_status_history (job_id, old_status, new_status, changed_by, changed_at)
SELECT id, 'Created', 'Assigned', created_by, created_at + INTERVAL 10 MINUTE
  FROM jobs WHERE status IN ('Assigned', 'Started', 'Completed', 'Failed');

INSERT INTO job_status_history (job_id, old_status, new_status, changed_by, changed_at)
SELECT id, 'Assigned', 'Started', assigned_user_id, started_at
  FROM jobs WHERE started_at IS NOT NULL;

INSERT INTO job_status_history (job_id, old_status, new_status, changed_by, changed_at)
SELECT id, 'Started', 'Completed', assigned_user_id, completed_at
  FROM jobs WHERE status = 'Completed';

INSERT INTO job_status_history (job_id, old_status, new_status, changed_by, changed_at, reason)
SELECT id, IF(started_at IS NULL, 'Assigned', 'Started'), 'Failed', assigned_user_id, completed_at, failure_reason
  FROM jobs WHERE status = 'Failed';
