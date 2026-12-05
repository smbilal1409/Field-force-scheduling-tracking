# FieldForce – Entity Relationship Diagram

GitHub renders this Mermaid diagram as a picture. (A PNG export for the submission is made in M12.)
Source of truth: `backend/src/FieldForce.Infrastructure/Migrations/Scripts/0001_initial_schema.sql`.

```mermaid
erDiagram
    USERS ||--o{ JOBS : "is assigned"
    USERS ||--o{ JOBS : "created"
    USERS ||--o{ JOB_STATUS_HISTORY : "changed"
    USERS ||--o{ JOB_REPORTS : "submitted"
    USERS ||--o{ DUTY_SESSIONS : "works"
    USERS ||--o{ LOCATION_PINGS : "sends"
    CUSTOMERS ||--|{ SITES : "has"
    SITES ||--o{ JOBS : "hosts"
    JOBS ||--|{ JOB_STATUS_HISTORY : "trail (append-only)"
    JOBS ||--o| JOB_REPORTS : "has at most one"
    JOB_REPORTS ||--|{ JOB_REPORT_PHOTOS : "includes"
    JOBS |o--o{ LOCATION_PINGS : "in progress during"

    USERS {
        int id PK
        varchar full_name
        varchar email UK
        varchar password_hash "BCrypt"
        enum role "Admin | Planner | FieldStaff"
        varchar phone
        bool is_active
        bool is_on_duty
        datetime duty_changed_at
    }
    CUSTOMERS {
        int id PK
        varchar name
        varchar contact_name
        varchar contact_phone
        varchar contact_email
        varchar notes
        bool is_active
    }
    SITES {
        int id PK
        int customer_id FK
        varchar name
        varchar address_line
        varchar city
        decimal latitude
        decimal longitude
        varchar access_notes
        bool is_active
    }
    JOBS {
        int id PK
        varchar title
        varchar description
        int site_id FK
        date scheduled_date
        time window_start
        time window_end "CHECK > window_start"
        enum priority "Low | Normal | High | Urgent"
        int assigned_user_id FK "NULL = unassigned"
        enum status "Created | Assigned | Started | Completed | Failed"
        varchar failure_reason "required when Failed"
        datetime started_at
        datetime completed_at
        int created_by FK
        int row_version "optimistic concurrency"
    }
    JOB_STATUS_HISTORY {
        int id PK
        int job_id FK
        enum old_status "NULL on creation"
        enum new_status
        int changed_by FK
        datetime changed_at
        varchar reason
        char client_request_id UK "offline idempotency"
    }
    JOB_REPORTS {
        int id PK
        int job_id FK,UK
        text notes
        varchar signature_path
        varchar signed_by_name
        int submitted_by FK
        datetime submitted_at
        char client_submission_id UK "offline idempotency"
    }
    JOB_REPORT_PHOTOS {
        int id PK
        int report_id FK
        varchar file_path
        varchar content_type
        int size_bytes
    }
    DUTY_SESSIONS {
        int id PK
        int user_id FK
        datetime started_at
        datetime ended_at "NULL = on duty now"
        enum ended_reason "Manual | AutoEndOfDay | Deactivated"
    }
    LOCATION_PINGS {
        bigint id PK
        int user_id FK
        decimal latitude
        decimal longitude
        decimal accuracy_m
        datetime recorded_at "UK with user_id"
        datetime received_at
        int job_id FK
    }
```
