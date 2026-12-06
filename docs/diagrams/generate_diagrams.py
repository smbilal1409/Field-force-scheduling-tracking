"""Generates the PNG diagrams in docs/diagrams with matplotlib.  Run:  python docs/diagrams/generate_diagrams.py docs/diagrams"""
import sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT = sys.argv[1]
INDIGO, TEAL, GREY, TEXT, MUTED, BORDER = "#3949ab", "#00897b", "#f5f7fb", "#1f2937", "#5b6474", "#c9cfdb"
plt.rcParams["font.family"] = "DejaVu Sans"


def box(ax, x, y, w, h, title, lines=(), fc="#ffffff", ec=BORDER, title_color=TEXT, size=11, lw=1.4, radius=0.02):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0.004,rounding_size={radius}", fc=fc, ec=ec, lw=lw))
    ax.text(x + w / 2, y + h - 0.025, title, ha="center", va="top", fontsize=size, fontweight="bold", color=title_color)
    for i, line in enumerate(lines):
        ax.text(x + w / 2, y + h - 0.065 - i * 0.032, line, ha="center", va="top", fontsize=size - 2.5, color=MUTED)


def arrow(ax, x1, y1, x2, y2, label="", color=MUTED, style="-|>", ls="-", lx=0, ly=0, rad=0.0):
    ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle=style, mutation_scale=14, color=color, lw=1.5, ls=ls,
                                 connectionstyle=f"arc3,rad={rad}"))
    if label:
        ax.text((x1 + x2) / 2 + lx, (y1 + y2) / 2 + ly, label, fontsize=8.5, color=color, ha="center", va="center",
                bbox=dict(fc="white", ec="none", pad=1.5))


def canvas(w, h, title):
    fig = plt.figure(figsize=(w, h), dpi=150)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, 1); ax.set_ylim(0, 1); ax.axis("off")
    fig.patch.set_facecolor("white")
    ax.text(0.02, 0.975, title, fontsize=16, fontweight="bold", color=INDIGO, va="top")
    return fig, ax


# ------------------------------------------------------------------ architecture
fig, ax = canvas(15, 10, "FieldForce – system architecture")
ax.text(0.02, 0.935, "Angular SPA  →  nginx  →  ASP.NET Core API (Api → Core → Infrastructure)  →  MySQL 8.4 + uploads volume   ·   all in Docker Compose",
        fontsize=10, color=MUTED, va="top")

# clients
box(ax, 0.03, 0.70, 0.20, 0.18, "Office browser", ["Planner / Admin", "Dashboard · Schedule · Jobs", "Live map · Customers · Staff"], fc="#eef1fb", ec=INDIGO)
box(ax, 0.03, 0.46, 0.20, 0.20, "Field phone (PWA)", ["Field staff · one-handed UI", "Today · Job · Report", "GPS while on duty", "IndexedDB outbox (offline)"], fc="#e7f5f3", ec=TEAL)
box(ax, 0.03, 0.30, 0.20, 0.12, "Service worker", ["app shell + recent", "field reads cached"], fc="#f3f4f6")

# angular
box(ax, 0.28, 0.30, 0.20, 0.58, "Angular 21 SPA", ["core/  auth · interceptor · guards", "       outbox · tracker · models", "shared/  state-view · status-chip", "       maps (Leaflet) · signature pad", "layout/  office shell · field shell", "features/office/*", "features/field/*", "", "JWT in Authorization header", "Material 3 design system"], fc="#ffffff", ec=INDIGO)
ax.text(0.38, 0.33, "served as static files by nginx", fontsize=8, color=MUTED, ha="center")

# nginx
box(ax, 0.53, 0.70, 0.13, 0.18, "nginx (web)", ["static Angular build", "/api/* → api:8080", "/swagger → api"], fc="#f3f4f6")

# API layers
box(ax, 0.53, 0.25, 0.44, 0.42, "", [], fc="#fbfbfe", ec=INDIGO, lw=1.6)
ax.text(0.75, 0.655, "ASP.NET Core 10 API (container: api)", ha="center", va="top", fontsize=11.5, fontweight="bold", color=INDIGO)
box(ax, 0.55, 0.40, 0.13, 0.22, "FieldForce.Api", ["Controllers (thin)", "JWT + roles", "Exception → 409/400", "Swagger · Serilog", "Background service"], size=10)
box(ax, 0.70, 0.40, 0.13, 0.22, "FieldForce.Core", ["Services (rules)", "JobStateMachine", "Validators · DTOs", "Interfaces", "no SQL / no HTTP"], size=10, fc="#eef1fb", ec=INDIGO)
box(ax, 0.85, 0.40, 0.11, 0.22, "Infrastructure", ["Dapper repos", "Transactions", "DbUp migrations", "File storage"], size=10)
arrow(ax, 0.68, 0.51, 0.70, 0.51)
arrow(ax, 0.83, 0.51, 0.85, 0.51)
ax.text(0.75, 0.375, "Api depends on Core · Infrastructure implements Core's interfaces (dependency inversion)", fontsize=8.5, color=MUTED, ha="center")
box(ax, 0.55, 0.265, 0.41, 0.085, "Tests: 111 xUnit tests", ["state machine (all transitions) · job rules · privacy · reports · users"], size=9.5, fc="#ffffff")

# data
box(ax, 0.62, 0.02, 0.18, 0.17, "MySQL 8.4 (db)", ["9 tables · FKs · CHECKs", "append-only history trigger", "row_version concurrency", "volume: db_data"], fc="#fff7e6", ec="#e3a008")
box(ax, 0.84, 0.02, 0.13, 0.17, "uploads volume", ["report photos", "signatures", "served only via", "/api/files (auth)"], fc="#fff7e6", ec="#e3a008")
box(ax, 0.30, 0.02, 0.25, 0.17, "OpenStreetMap tiles", ["map background (Leaflet)", "loaded by the browser", "no API key"], fc="#f3f4f6")

arrow(ax, 0.23, 0.79, 0.28, 0.79, "HTTPS")
arrow(ax, 0.23, 0.56, 0.28, 0.56, "HTTPS")
arrow(ax, 0.13, 0.46, 0.13, 0.42, "")
arrow(ax, 0.48, 0.79, 0.53, 0.79, "/api JSON")
arrow(ax, 0.595, 0.70, 0.595, 0.62, "proxy", lx=0.03)
arrow(ax, 0.75, 0.25, 0.72, 0.19, "Dapper SQL", lx=0.045)
arrow(ax, 0.905, 0.25, 0.905, 0.19, "files", lx=0.03)
arrow(ax, 0.38, 0.30, 0.42, 0.19, "tiles", lx=0.03)
fig.savefig(f"{OUT}/architecture.png", bbox_inches="tight", facecolor="white"); plt.close(fig)

# ------------------------------------------------------------------ job state diagram
fig, ax = canvas(13, 5.6, "Job status flow (enforced by JobStateMachine)")
colors = {"Created": "#6b7280", "Assigned": "#1e88e5", "Started": "#f59e0b", "Completed": "#2e7d32", "Failed": "#c62828"}
pos = {"Created": (0.08, 0.45), "Assigned": (0.33, 0.45), "Started": (0.58, 0.45), "Completed": (0.83, 0.62), "Failed": (0.83, 0.18)}
for name, (x, y) in pos.items():
    ax.add_patch(FancyBboxPatch((x, y), 0.14, 0.16, boxstyle="round,pad=0.005,rounding_size=0.03", fc=colors[name], ec="none"))
    ax.text(x + 0.07, y + 0.08, name, ha="center", va="center", color="white", fontsize=13, fontweight="bold")
ax.plot([0.035, 0.07], [0.53, 0.53], color=TEXT, lw=1.5); ax.add_patch(plt.Circle((0.03, 0.53), 0.008, color=TEXT))
arrow(ax, 0.22, 0.57, 0.33, 0.57, "assign (planner)", ly=0.035)
arrow(ax, 0.33, 0.49, 0.22, 0.49, "unassign (planner)", ly=-0.035)
ax.add_patch(FancyArrowPatch((0.37, 0.61), (0.43, 0.61), arrowstyle="-|>", mutation_scale=14, color=MUTED, lw=1.5, connectionstyle="arc3,rad=-1.4"))
ax.text(0.40, 0.75, "reassign", fontsize=8.5, color=MUTED, ha="center")
arrow(ax, 0.47, 0.53, 0.58, 0.53, "start (assigned staff)", ly=0.035)
arrow(ax, 0.72, 0.58, 0.83, 0.68, "complete\n(report required)", lx=-0.01, ly=0.045)
arrow(ax, 0.72, 0.48, 0.83, 0.26, "fail + reason", lx=0.02, ly=0.03)
arrow(ax, 0.40, 0.45, 0.83, 0.22, "fail + reason (e.g. no access)", rad=0.25, lx=0.02, ly=-0.08)
ax.text(0.5, 0.05, "Completed and Failed are final. Any other request → 409 invalid_transition.  Every arrow writes one append-only job_status_history row in the same transaction.",
        ha="center", fontsize=9.5, color=MUTED)
fig.savefig(f"{OUT}/job-state.png", bbox_inches="tight", facecolor="white"); plt.close(fig)

# ------------------------------------------------------------------ ERD
fig, ax = canvas(15, 10.5, "FieldForce – data model (MySQL)")
tables = {
    "users": (0.03, 0.52, ["PK id", "full_name", "email  UK", "password_hash (BCrypt)", "role  Admin|Planner|FieldStaff", "phone", "is_active", "is_on_duty", "duty_changed_at"]),
    "customers": (0.38, 0.72, ["PK id", "name", "contact_name", "contact_phone", "contact_email", "notes", "is_active"]),
    "sites": (0.38, 0.40, ["PK id", "FK customer_id", "name", "address_line", "city", "latitude DECIMAL(9,6)", "longitude DECIMAL(9,6)", "access_notes", "is_active"]),
    "jobs": (0.70, 0.40, ["PK id", "title", "description", "FK site_id", "scheduled_date", "window_start / window_end", "priority", "FK assigned_user_id (null)", "status  Created→…", "failure_reason", "started_at / completed_at", "FK created_by", "row_version"]),
    "job_status_history": (0.70, 0.06, ["PK id", "FK job_id", "old_status / new_status", "FK changed_by", "changed_at", "reason", "client_request_id  UK", "(append-only: triggers)"]),
    "job_reports": (0.38, 0.06, ["PK id", "FK job_id  UK", "notes", "signature_path", "signed_by_name", "FK submitted_by", "client_submission_id  UK"]),
    "job_report_photos": (0.38, -0.02, []),
    "duty_sessions": (0.03, 0.27, ["PK id", "FK user_id", "started_at", "ended_at (null = on duty)", "ended_reason"]),
    "location_pings": (0.03, 0.02, ["PK id (BIGINT)", "FK user_id", "latitude / longitude", "accuracy_m", "recorded_at  (UK with user)", "received_at", "FK job_id (null)"]),
}
del tables["job_report_photos"]
W = 0.25
for name, (x, y, cols) in tables.items():
    h = 0.045 + 0.026 * len(cols)
    ax.add_patch(FancyBboxPatch((x, y), W, h, boxstyle="round,pad=0.002,rounding_size=0.01", fc="white", ec=INDIGO, lw=1.3))
    ax.add_patch(FancyBboxPatch((x, y + h - 0.04), W, 0.04, boxstyle="round,pad=0.002,rounding_size=0.01", fc=INDIGO, ec=INDIGO))
    ax.text(x + 0.01, y + h - 0.02, name, color="white", fontsize=10.5, fontweight="bold", va="center")
    for i, c in enumerate(cols):
        ax.text(x + 0.01, y + h - 0.058 - i * 0.026, c, fontsize=8.6, color=TEXT if c.startswith(("PK", "FK")) else MUTED, va="center",
                fontweight="bold" if c.startswith("PK") else "normal")
ax.text(0.645, 0.03, "+ job_report_photos (PK id, FK report_id, file_path, content_type, size_bytes)", fontsize=8.5, color=MUTED, ha="center")
rel = [((0.505, 0.72), (0.505, 0.68), "1 → many"),        # customers → sites
       ((0.63, 0.55), (0.70, 0.55), "1 → many"),          # sites → jobs
       ((0.825, 0.40), (0.825, 0.32), "1 → many (trail)"),  # jobs → history
       ((0.70, 0.45), (0.63, 0.20), "1 → 0..1 report"),   # jobs → report
       ((0.155, 0.52), (0.155, 0.445), "1 → many")]       # users → duty_sessions
for (a, b, label) in rel:
    arrow(ax, a[0], a[1], b[0], b[1], label, style="-", lx=0.045 if a[0] == b[0] else 0, ly=0.0 if a[0] == b[0] else 0.018)
# users → location_pings, drawn along the left margin so it does not cross duty_sessions
ax.plot([0.03, 0.017, 0.017, 0.03], [0.60, 0.60, 0.12, 0.12], color=MUTED, lw=1.5)
ax.text(0.012, 0.36, "1 → many", rotation=90, fontsize=8.5, color=MUTED, va="center", ha="center", bbox=dict(fc="white", ec="none", pad=1))
ax.text(0.70, 0.93, "users (1) is referenced by (many):\n  - jobs.assigned_user_id, jobs.created_by\n  - job_status_history.changed_by\n  - job_reports.submitted_by\n  - duty_sessions.user_id\n  - location_pings.user_id",
        fontsize=9.5, color=MUTED, va="top", linespacing=1.5)
fig.savefig(f"{OUT}/erd.png", bbox_inches="tight", facecolor="white"); plt.close(fig)

# ------------------------------------------------------------------ wireframes
fig, ax = canvas(16, 9.5, "Wireframes of the main screens")


def phone(x, title, rows):
    ax.add_patch(FancyBboxPatch((x, 0.06), 0.17, 0.80, boxstyle="round,pad=0.004,rounding_size=0.03", fc="white", ec=TEXT, lw=1.6))
    ax.add_patch(FancyBboxPatch((x, 0.80), 0.17, 0.06, boxstyle="round,pad=0.004,rounding_size=0.03", fc=INDIGO, ec=INDIGO))
    ax.text(x + 0.085, 0.83, title, color="white", fontsize=9.5, fontweight="bold", ha="center", va="center")
    for (yy, hh, text, fc) in rows:
        ax.add_patch(FancyBboxPatch((x + 0.012, yy), 0.146, hh, boxstyle="round,pad=0.002,rounding_size=0.01", fc=fc, ec=BORDER))
        ax.text(x + 0.085, yy + hh / 2, text, fontsize=7.6, ha="center", va="center", color=TEXT)


# office schedule (wide)
ax.add_patch(FancyBboxPatch((0.02, 0.06), 0.40, 0.80, boxstyle="round,pad=0.004,rounding_size=0.015", fc="white", ec=TEXT, lw=1.6))
ax.add_patch(FancyBboxPatch((0.02, 0.06), 0.07, 0.80, boxstyle="square,pad=0", fc=GREY, ec=BORDER))
for i, item in enumerate(["Dashboard", "Schedule", "Jobs", "Live map", "Customers", "Sites", "Staff"]):
    ax.text(0.025, 0.80 - i * 0.045, item, fontsize=7.5, color=INDIGO if item == "Schedule" else TEXT, fontweight="bold" if item == "Schedule" else "normal")
ax.text(0.10, 0.83, "Schedule – Day  |  Week     ‹ Today ›  Sun 6 December     [+ New job]", fontsize=8, color=TEXT)
ax.add_patch(FancyBboxPatch((0.10, 0.70), 0.31, 0.10, boxstyle="round,pad=0.002,rounding_size=0.01", fc="#fffaf2", ec="#f0b35b", ls="--"))
ax.text(0.105, 0.785, "Unassigned (3) – drag a job onto a person", fontsize=7.5, color="#b45309")
for i in range(3):
    ax.add_patch(FancyBboxPatch((0.11 + i * 0.10, 0.71), 0.09, 0.055, boxstyle="round,pad=0.002,rounding_size=0.006", fc="white", ec=BORDER))
    ax.text(0.155 + i * 0.10, 0.737, ["Door access", "Leaking pipe", "Projector"][i], fontsize=6.8, ha="center", va="center")
for r, name in enumerate(["Ali Raza", "Hira Javed", "Omar Farooq", "Usman Tariq", "Zainab Malik"]):
    y = 0.60 - r * 0.10
    ax.plot([0.10, 0.41], [y - 0.02, y - 0.02], color=BORDER, lw=0.8)
    ax.text(0.105, y + 0.02, name, fontsize=7.5)
    for (start, width, col) in [((r * 0.03) % 0.12 + 0.17, 0.06, "#1e88e5"), ((r * 0.05) % 0.1 + 0.27, 0.07, ["#2e7d32", "#f59e0b"][r % 2])]:
        ax.add_patch(FancyBboxPatch((start, y - 0.005), width, 0.05, boxstyle="round,pad=0.001,rounding_size=0.005", fc=col, ec="none", alpha=0.85))
ax.plot([0.33, 0.33], [0.10, 0.66], color="#c62828", lw=1.2)
ax.text(0.22, 0.03, "Office: day view (staff × hours, colour = status, red line = now)", fontsize=9, ha="center", color=MUTED)

phone(0.44, "FieldForce · Sun 6 Dec   [On duty]", [
    (0.74, 0.04, "Good afternoon, Usman · 2 of 5 done", GREY),
    (0.60, 0.12, "UP NEXT  10:00–12:00  In progress\nUPS battery replacement\nCanal View · 3 Canal Road", "#eef1fb"),
    (0.46, 0.12, "13:00–15:00  Assigned\nPump motor inspection\nRavi Textiles · Spinning Unit", "white"),
    (0.32, 0.12, "15:00–18:00  Assigned\nEmergency lighting test", "white"),
])
ax.text(0.525, 0.03, "Field: today's jobs (ordered)", fontsize=9, ha="center", color=MUTED)

phone(0.625, "‹ Today's jobs", [
    (0.73, 0.05, "In progress · Urgent\nBoiler safety check  08:30–10:30", "white"),
    (0.55, 0.16, "SITE  Shalimar Foods · Plant\n[small map]\n[ Directions ]", GREY),
    (0.44, 0.09, "CONTACT  Adeel Rana\n[ Call +92 … ]", "white"),
    (0.30, 0.12, "WHAT TO DO\nAnnual safety check…", "white"),
    (0.08, 0.06, "[ Can't do it ]  [ Record report ]", "#e8eaf6"),
])
ax.text(0.71, 0.03, "Field: job + sticky action bar", fontsize=9, ha="center", color=MUTED)

phone(0.81, "‹ Back to job", [
    (0.72, 0.06, "1  Notes", "white"),
    (0.52, 0.18, "2  Photos 2/5\n[thumb] [thumb]\n[ Take photo ] [ Gallery ]", "white"),
    (0.26, 0.24, "3  Customer signature\nName: Imran Shah\n\n~~~~ signature pad ~~~~\n\n[ Clear ]", "white"),
    (0.08, 0.06, "[ Send report & complete job ]", "#e8eaf6"),
])
ax.text(0.895, 0.03, "Field: report (photos + signature)", fontsize=9, ha="center", color=MUTED)
fig.savefig(f"{OUT}/wireframes.png", bbox_inches="tight", facecolor="white"); plt.close(fig)
print("ok")
