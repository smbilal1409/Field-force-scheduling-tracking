-- 0001 – Initial schema for FieldForce.
-- Conventions: snake_case, InnoDB, utf8mb4, all timestamps DATETIME(3) in UTC.
-- Business times (job date and time window) are local company time, stored as DATE / TIME.

-- ---------------------------------------------------------------- users
-- Users are deactivated, never deleted: history, reports and pings reference them.
CREATE TABLE users (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    full_name        VARCHAR(120) NOT NULL,
    email            VARCHAR(190) NOT NULL,
    password_hash    VARCHAR(100) NOT NULL,                 -- BCrypt hash, never the password
    role             ENUM('Admin', 'Planner', 'FieldStaff') NOT NULL,
    phone            VARCHAR(30)  NULL,
    is_active        TINYINT(1)   NOT NULL DEFAULT 1,
    is_on_duty       TINYINT(1)   NOT NULL DEFAULT 0,       -- location is accepted only while 1
    duty_changed_at  DATETIME(3)  NULL,
    created_at       DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    updated_at       DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    CONSTRAINT uq_users_email UNIQUE (email),
    INDEX ix_users_role_active (role, is_active)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- customers
CREATE TABLE customers (
    id             INT AUTO_INCREMENT PRIMARY KEY,
    name           VARCHAR(150) NOT NULL,
    contact_name   VARCHAR(120) NULL,
    contact_phone  VARCHAR(30)  NULL,
    contact_email  VARCHAR(190) NULL,
    notes          VARCHAR(1000) NULL,
    is_active      TINYINT(1)   NOT NULL DEFAULT 1,
    created_at     DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    updated_at     DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    INDEX ix_customers_name (name)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- sites
CREATE TABLE sites (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    customer_id   INT           NOT NULL,
    name          VARCHAR(150)  NOT NULL,
    address_line  VARCHAR(255)  NOT NULL,
    city          VARCHAR(100)  NOT NULL,
    latitude      DECIMAL(9, 6) NOT NULL,                   -- ~10 cm precision, enough for a map pin
    longitude     DECIMAL(9, 6) NOT NULL,
    access_notes  VARCHAR(500)  NULL,
    is_active     TINYINT(1)    NOT NULL DEFAULT 1,
    created_at    DATETIME(3)   NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    updated_at    DATETIME(3)   NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    CONSTRAINT fk_sites_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
    CONSTRAINT ck_sites_latitude  CHECK (latitude BETWEEN -90 AND 90),
    CONSTRAINT ck_sites_longitude CHECK (longitude BETWEEN -180 AND 180),
    INDEX ix_sites_customer (customer_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- jobs
-- One job = one staff member on one date. row_version implements optimistic concurrency
-- (two planners editing the same job): every UPDATE checks and increments it.
CREATE TABLE jobs (
    id                INT AUTO_INCREMENT PRIMARY KEY,
    title             VARCHAR(150) NOT NULL,
    description       VARCHAR(2000) NULL,
    site_id           INT          NOT NULL,
    scheduled_date    DATE         NOT NULL,
    window_start      TIME         NOT NULL,
    window_end        TIME         NOT NULL,
    priority          ENUM('Low', 'Normal', 'High', 'Urgent') NOT NULL DEFAULT 'Normal',
    assigned_user_id  INT          NULL,
    status            ENUM('Created', 'Assigned', 'Started', 'Completed', 'Failed') NOT NULL DEFAULT 'Created',
    failure_reason    VARCHAR(500) NULL,
    started_at        DATETIME(3)  NULL,
    completed_at      DATETIME(3)  NULL,                     -- set for Completed and Failed (finished)
    created_by        INT          NOT NULL,
    row_version       INT          NOT NULL DEFAULT 1,
    created_at        DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    updated_at        DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    CONSTRAINT fk_jobs_site          FOREIGN KEY (site_id)          REFERENCES sites (id) ON DELETE RESTRICT,
    CONSTRAINT fk_jobs_assigned_user FOREIGN KEY (assigned_user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_jobs_created_by    FOREIGN KEY (created_by)       REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT ck_jobs_window        CHECK (window_end > window_start),
    -- a job that is assigned or further along must have a staff member
    CONSTRAINT ck_jobs_assignee      CHECK (status = 'Created' OR assigned_user_id IS NOT NULL),
    CONSTRAINT ck_jobs_failure       CHECK (status <> 'Failed' OR failure_reason IS NOT NULL),
    INDEX ix_jobs_date_status   (scheduled_date, status),           -- planner: date range + status
    INDEX ix_jobs_assignee_date (assigned_user_id, scheduled_date)  -- field app: my jobs today
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- job_status_history
-- The status trail. Append-only: script 0002 adds triggers that reject UPDATE and DELETE.
CREATE TABLE job_status_history (
    id                 INT AUTO_INCREMENT PRIMARY KEY,
    job_id             INT          NOT NULL,
    old_status         ENUM('Created', 'Assigned', 'Started', 'Completed', 'Failed') NULL,  -- NULL = job created
    new_status         ENUM('Created', 'Assigned', 'Started', 'Completed', 'Failed') NOT NULL,
    changed_by         INT          NOT NULL,
    changed_at         DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    reason             VARCHAR(500) NULL,
    client_request_id  CHAR(36)     NULL,                    -- offline retries: same id = same change
    -- CASCADE: deleting a (not yet started) job removes its trail. MySQL does not fire
    -- triggers for cascaded deletes, so the append-only triggers do not block this.
    CONSTRAINT fk_history_job  FOREIGN KEY (job_id)     REFERENCES jobs (id)  ON DELETE CASCADE,
    CONSTRAINT fk_history_user FOREIGN KEY (changed_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_history_client_request UNIQUE (client_request_id),
    INDEX ix_history_job (job_id, changed_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- job_reports
CREATE TABLE job_reports (
    id                    INT AUTO_INCREMENT PRIMARY KEY,
    job_id                INT          NOT NULL,
    notes                 TEXT         NULL,
    signature_path        VARCHAR(300) NOT NULL,             -- PNG on the uploads volume
    signed_by_name        VARCHAR(120) NULL,
    submitted_by          INT          NOT NULL,
    submitted_at          DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    client_submission_id  CHAR(36)     NOT NULL,             -- offline retries never create duplicates
    CONSTRAINT fk_reports_job  FOREIGN KEY (job_id)       REFERENCES jobs (id)  ON DELETE RESTRICT,
    CONSTRAINT fk_reports_user FOREIGN KEY (submitted_by) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT uq_reports_job UNIQUE (job_id),               -- one report per job
    CONSTRAINT uq_reports_client_submission UNIQUE (client_submission_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

CREATE TABLE job_report_photos (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    report_id     INT          NOT NULL,
    file_path     VARCHAR(300) NOT NULL,
    content_type  VARCHAR(60)  NOT NULL,
    size_bytes    INT          NOT NULL,
    created_at    DATETIME(3)  NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    CONSTRAINT fk_photos_report FOREIGN KEY (report_id) REFERENCES job_reports (id) ON DELETE CASCADE,
    INDEX ix_photos_report (report_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- duty_sessions
-- Audit of on/off duty periods – evidence for the privacy answer (when could someone be tracked?).
CREATE TABLE duty_sessions (
    id            INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT         NOT NULL,
    started_at    DATETIME(3) NOT NULL,
    ended_at      DATETIME(3) NULL,                          -- NULL = currently on duty
    ended_reason  ENUM('Manual', 'AutoEndOfDay', 'Deactivated') NULL,
    CONSTRAINT fk_duty_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    INDEX ix_duty_user_started (user_id, started_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- ---------------------------------------------------------------- location_pings
-- Only written while the user is on duty; purged after the retention period.
CREATE TABLE location_pings (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id      INT           NOT NULL,
    latitude     DECIMAL(9, 6) NOT NULL,
    longitude    DECIMAL(9, 6) NOT NULL,
    accuracy_m   DECIMAL(7, 1) NULL,
    recorded_at  DATETIME(3)   NOT NULL,                     -- when the phone took the reading
    received_at  DATETIME(3)   NOT NULL DEFAULT (UTC_TIMESTAMP(3)),  -- later than recorded_at if sent from the offline queue
    job_id       INT           NULL,                         -- job in progress at the time, if any
    CONSTRAINT fk_pings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT,
    CONSTRAINT fk_pings_job  FOREIGN KEY (job_id)  REFERENCES jobs (id)  ON DELETE SET NULL,
    CONSTRAINT uq_pings_user_recorded UNIQUE (user_id, recorded_at),     -- dedupes offline retries; also "latest per user" index
    INDEX ix_pings_recorded (recorded_at)                                -- retention purge
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
