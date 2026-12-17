USE nj_bms;

-- ADD a row: a maintenance job
INSERT INTO maintenance (equipment, title, due_date, start_time)
VALUES ('gen', 'Test: generator service', '2026-12-15', '09:00');

-- READ: show all jobs (* means every column)
SELECT * FROM maintenance;

-- CHANGE: mark it done. WHERE picks which rows.
UPDATE maintenance SET done_at = NOW() WHERE title = 'Test: generator service';

SELECT id, title, due_date, done_at FROM maintenance;