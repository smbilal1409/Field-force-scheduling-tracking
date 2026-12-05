# FieldForce – System Specification (draft)

> Draft written before the build; finalised in module M12. Decisions and details are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## 1. Purpose and users
A company sends field staff to customer sites. **Planners** (office) decide who goes where each day; **field staff** work from their phones; **administrators** manage accounts. The office needs to see where staff are and whether the day is going to plan.

## 2. Scope
- Users with roles (Admin, Planner, FieldStaff) and active status; login with role-based landing pages.
- Customers and their sites (address + map coordinates).
- Jobs: one staff member, one date, a time window, priority, status flow Created → Assigned → Started → Completed / Failed (with reason), enforced by the API; full status history.
- Planner day and week views with unassigned jobs visible; assignment.
- Field app (responsive web): today's ordered jobs, job details, start/complete/fail, report with notes, photos and on-screen customer signature.
- Location sharing while on duty only; live map for the office.
- Dashboard: completed today, in progress, overdue, unassigned (computed on the server).
- Swagger API documentation; Docker Compose setup.

## 3. Out of scope (deliberately)
Skills matching, route optimisation, billing/invoicing, multi-day or multi-staff jobs, recurring jobs, push notifications, native mobile apps, multi-company tenancy, password reset by email.

## 4. Assumptions
One company, one time zone; staff have a smartphone with a modern browser and GPS; the demo runs on a laptop with Docker; HTTPS is provided by a tunnel for the phone demo.

## 5. Data model
_ERD image: `diagrams/erd.png` (M01)._ See plan §4.

## 6. Job state diagram
_Image: `diagrams/job-state.png` (M05)._ See plan §4.

## 7. Screens
| Screen | Purpose |
|---|---|
| Login | Sign in and land on the page for your role |
| Office dashboard | Today's key figures and overdue jobs at a glance |
| Schedule – day view | Who is doing what today, hour by hour; unassigned jobs on top |
| Schedule – week view | The week per staff member; spot gaps and unassigned days |
| Jobs | Search, create, edit, assign jobs; see status history and reports |
| Live map | Where on-duty staff are now and which job each is on |
| Customers / Sites | Manage customers and their sites (pick location on a map) |
| Staff | Manage user accounts and active status |
| Field – Today | Today's jobs in the order to do them |
| Field – Job detail | Site, contact, task; start / complete / fail |
| Field – Report | Notes, photos, customer signature |
_Wireframes: `diagrams/wireframes/` (M12)._

## 8. Privacy
See plan §6.1 – finalised in M09/M12.

## 9. Offline behaviour
See plan §6.2 – finalised in M11.

## 10. Two planners, one job
See plan §6.3 – finalised in M05/M06.

## 11. With another month
_To be written in M12_ (e.g. SignalR live updates, route suggestions, push notifications, recurring jobs, customer notification SMS, audit reports, native wrapper).
