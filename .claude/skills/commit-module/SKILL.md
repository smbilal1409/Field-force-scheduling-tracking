---
name: commit-module
description: Commit a finished FieldForce module as small Conventional Commits split by layer, after checking for secrets. Use when the user types /commit-module Mxx.
argument-hint: "M00..M12"
disable-model-invocation: true
---

# Commit module $ARGUMENTS

1. `git status` and `git diff --stat`. If nothing changed, say so and stop.
2. **Secret check** before staging: never stage `.env`, `*.pfx`, `appsettings.*.local.json`, `uploads/`, `node_modules/`, `bin/`, `obj/`, `dist/`. Grep the diff for things that look like real keys or passwords (`password=`, `Jwt:Key`, `BEGIN PRIVATE KEY`). Demo seed passwords documented in README are fine. If anything suspicious is found, stop and show it to the user.
3. Split into small commits, in this order, only those that apply (lowercase module scope, e.g. `m05`):
   - `feat(mxx): ...` or `chore(mxx): ...` – database migration scripts
   - `feat(mxx): ...` – backend (Core + Infrastructure + Api)
   - `test(mxx): ...` – backend tests
   - `feat(mxx): ...` – frontend
   - `docs(mxx): ...` – `docs/modules/...` and the plan tick
   Stage with explicit paths (`git add backend/src/...`), never `git add -A`.
4. Each message: imperative subject ≤ 72 chars, blank line, 1–4 bullet lines on what and why. End every message with the attribution trailer from the session's instructions, if one is given.
5. Show `git log --oneline -8`. Do **not** push unless the user asks; if they ask, `git push` (never `--force`).
