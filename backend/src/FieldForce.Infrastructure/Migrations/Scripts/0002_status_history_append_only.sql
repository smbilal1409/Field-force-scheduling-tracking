-- 0002 – Make job_status_history append-only at the database level.
-- The application only ever INSERTs into this table, but the brief says the status trail is
-- "never overwritten", so we also stop it in MySQL itself: a bug, a manual query in Adminer,
-- or a future developer cannot change or remove history rows.
-- (Cascaded deletes from jobs are not affected: MySQL does not fire triggers for FK cascades.)

-- Each trigger body is a single statement, so no BEGIN...END / DELIMITER is needed
-- (MySqlConnector, used by DbUp, does not support the DELIMITER client command).

CREATE TRIGGER trg_job_status_history_no_update
BEFORE UPDATE ON job_status_history
FOR EACH ROW
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'job_status_history is append-only: rows cannot be updated';

CREATE TRIGGER trg_job_status_history_no_delete
BEFORE DELETE ON job_status_history
FOR EACH ROW
    SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'job_status_history is append-only: rows cannot be deleted';
