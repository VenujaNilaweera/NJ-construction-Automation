-- Step 1: make the database and a login for the app (run once, as root)

-- An empty database called nj_bms
CREATE DATABASE IF NOT EXISTS nj_bms CHARACTER SET utf8mb4;

-- A login just for the app. Change the password in Workbench, not in this file.
CREATE USER IF NOT EXISTS 'nj_app'@'localhost' IDENTIFIED BY 'ChooseYourPassword';

-- The app may read and write this database only. It cannot delete tables.
GRANT SELECT, INSERT, UPDATE, DELETE ON nj_bms.* TO 'nj_app'@'localhost';

-- Check: nj_bms should be in the list
SHOW DATABASES;