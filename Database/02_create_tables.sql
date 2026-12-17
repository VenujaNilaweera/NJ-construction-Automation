-- Step 2: make the tables (run as root)
USE nj_bms;

-- 1. Electricity: one row per meter, every minute
CREATE TABLE IF NOT EXISTS meter_readings (
    meter     VARCHAR(8)  NOT NULL,   -- ceb, gen, ac, solar
    taken_at  DATETIME    NOT NULL,   -- when it was read
    volts     FLOAT       NOT NULL,
    amps      FLOAT       NOT NULL,
    hz        FLOAT       NOT NULL,
    pf        FLOAT       NOT NULL,   -- power factor
    kw        FLOAT       NOT NULL,   -- power
    PRIMARY KEY (meter, taken_at)     -- no two rows for the same meter and time
);

-- 2. Water and equipment: one row every minute
CREATE TABLE IF NOT EXISTS site_readings (
    taken_at      DATETIME NOT NULL PRIMARY KEY,
    water_total_l BIGINT,             -- water meter total in litres
    tank_m        FLOAT,              -- tank level in metres
    sump_pct      FLOAT,              -- sump level in %
    pump_on       BOOLEAN  NOT NULL,
    valve_on      BOOLEAN  NOT NULL,
    indoor_on     BOOLEAN  NOT NULL,  -- indoor lights
    outdoor_on    BOOLEAN  NOT NULL
);

-- 3. The log: a row only when something happens
CREATE TABLE IF NOT EXISTS events (
    id          BIGINT      NOT NULL AUTO_INCREMENT PRIMARY KEY,  -- numbers itself 1, 2, 3...
    happened_at DATETIME    NOT NULL,
    kind        ENUM('alarm', 'equipment') NOT NULL,
    name        VARCHAR(80) NOT NULL,     -- e.g. Water pump trip
    state       VARCHAR(20) NOT NULL      -- Alarm / Normal, or On / Off
);

-- 4. Maintenance schedule: one row per job
CREATE TABLE IF NOT EXISTS maintenance (
    id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
    equipment   VARCHAR(10)  NOT NULL,    -- lift, gen, ac, filter, panel
    title       VARCHAR(100) NOT NULL,
    place       VARCHAR(100) NOT NULL DEFAULT '',
    due_date    DATE         NOT NULL,
    start_time  TIME         NOT NULL,
    end_time    TIME,
    repeat_rule VARCHAR(30)  NOT NULL DEFAULT '',   -- e.g. Every 1 month
    remind      VARCHAR(30)  NOT NULL DEFAULT '',
    notes       VARCHAR(500) NOT NULL DEFAULT '',
    done_at     DATETIME,                 -- empty = not done yet
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Check: you should see 4 tables
SHOW TABLES;