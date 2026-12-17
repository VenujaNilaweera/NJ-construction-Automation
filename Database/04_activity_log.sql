-- Run once in MySQL Workbench (as root).
-- Saves WHO did what: commands, users added or removed, logins, settings, server start and shut down.
USE nj_bms;

-- 1. The activity log
CREATE TABLE IF NOT EXISTS audit (
    id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    happened_at   DATETIME     NOT NULL,
    kind          VARCHAR(10)  NOT NULL,              -- command, user, login, settings, server
    action        VARCHAR(200) NOT NULL,              -- e.g. Water pump ON
    who           VARCHAR(40)  NOT NULL,              -- the person who did it
    authorized_by VARCHAR(40)  NOT NULL DEFAULT '',   -- the admin who gave that person the permission
    device        VARCHAR(60)  NOT NULL DEFAULT '',   -- PC or phone name
    INDEX (happened_at)
);

-- 2. Also note the person beside each equipment change
ALTER TABLE events ADD COLUMN done_by VARCHAR(90) NULL;

-- Check: you should see the columns of the new table
DESCRIBE audit;
