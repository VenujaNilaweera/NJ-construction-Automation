-- Run once in MySQL Workbench (as root).
-- The PLC's water counter starts again at midnight, so its last value of a day is that day's litres.
-- This table keeps one row per day for ever (the size limit never trims it). Cumulative = all days added up.
USE nj_bms;

CREATE TABLE IF NOT EXISTS water_daily (
    day        DATE     NOT NULL PRIMARY KEY,
    litres     BIGINT   NOT NULL,      -- the biggest counter value of that day
    updated_at DATETIME NOT NULL
);

-- Fill it from the readings already recorded (safe to run again).
INSERT INTO water_daily (day, litres, updated_at)
SELECT DATE(taken_at), MAX(water_total_l), NOW() FROM site_readings
WHERE water_total_l IS NOT NULL GROUP BY DATE(taken_at)
ON DUPLICATE KEY UPDATE litres = GREATEST(litres, VALUES(litres)), updated_at = VALUES(updated_at);

-- Check
SELECT COUNT(*) AS days, MIN(day) AS first_day, SUM(litres) AS total_litres FROM water_daily;
