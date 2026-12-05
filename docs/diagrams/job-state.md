# Job state diagram

Enforced in code by `backend/src/FieldForce.Core/StateMachine/JobStateMachine.cs` and tested exhaustively in
`backend/tests/FieldForce.Tests/JobStateMachineTests.cs` (every status × action pair). GitHub renders this as a picture;
a PNG export for the submission is made in M12.

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Created : planner creates job
    Created --> Assigned : assign (planner)
    Assigned --> Assigned : reassign (planner)
    Assigned --> Created : unassign (planner)
    Assigned --> Started : start (assigned staff)
    Assigned --> Failed : fail + reason (assigned staff)
    Started --> Completed : complete (assigned staff,<br/>report required)
    Started --> Failed : fail + reason (assigned staff)
    Completed --> [*]
    Failed --> [*]
```

| From \ action | assign | unassign | start | complete | fail |
|---|---|---|---|---|---|
| **Created** | → Assigned | 409 | 409 | 409 | 409 |
| **Assigned** | → Assigned (reassign) | → Created | → Started | 409 | → Failed |
| **Started** | 409 | 409 | 409 | → Completed* | → Failed |
| **Completed** | 409 | 409 | 409 | 409 | 409 |
| **Failed** | 409 | 409 | 409 | 409 | 409 |

\* also requires a submitted job report (409 `report_required`). Every arrow writes one append-only `job_status_history` row
in the same transaction as the job update. Office changes also check `row_version` (409 `concurrency_conflict`).
