# Implementation Tracker

Statuses: Discovered · Designed · In Progress · Implemented · Tested · Verified · Blocked · Not Applicable. Section-level detail: `docs/FEATURE_COVERAGE_MATRIX.md` (100 spec sections, 0 Verified).

## Phases (spec §58)
| Phase | Scope | Status |
|---|---|---|
| P1 | Research, requirements, architecture, design system, infra foundation | **In Progress** — infra + repo memory done; research/docs pending |
| P2 | Auth, workspaces, DB, sync foundation | **B1 Implemented (partial)**; sync foundation pending (B8) |
| P3 | Dashboard, inbox, tasks, calendar, daily planner | Not started |
| P4 | Projects, goals, habits, routines, focus | Not started |
| P5 | Notes, journaling, reviews | Not started |
| P6 | Family, relationships, finance, career, learning, admin | Not started |
| P7 | Scheduling engine, AI, automation, analytics | Not started |
| P8 | Mobile, offline sync, integrations | Not started |
| P9 | Hardening, a11y, perf, testing | Not started |
| P10 | Production deploy, commercial readiness | Not started |

## P1 work items
| ID | Item | Status | Evidence / notes |
|---|---|---|---|
| P1-01 | Master prompt stored in repo | Implemented | `docs/MASTER_PROMPT.md` + sha256 |
| P1-02 | CLAUDE.md + persistent state docs | Implemented | `CLAUDE.md`, `docs/state/*` |
| P1-03 | One-command start/stop (bash, PowerShell, cmd, Makefile) | Verified (Linux only) | bash syntax-checked, `doctor` path run; bash path **Verified on Linux CI** (run 50452341446); PowerShell/macOS unverified |
| P1-04 | Docker Compose stack (pgvector db, backend, web) | Verified | CI run green; healthcheck bug found and fixed |
| P1-05 | Backend skeleton (Spring Boot 3.4, Flyway V1, /api/v1/system/info) | Tested | `mvn test` passes; runtime vs. Postgres verified in CI |
| P1-06 | Web shell (React/Vite/TS) | Tested | `npm run build` passes |
| P1-07 | CI workflow | Verified | green on GitHub |
| P1-08 | Competitor research + master feature inventory (§4) | In Progress | Batch 1: 8 of ~80 products researched (Todoist, TickTick, Motion, Sunsama, Reclaim, Obsidian, Habitica, Day One); 42 inventory rows; remaining queue listed in `docs/COMPETITOR_RESEARCH.md` |
| P1-09 | PRD, system architecture, ERD, UX design system, AI architecture docs (§4 list) | Discovered | |
| P1-10 | Trademark/domain check for "LifeOS" before commercial branding | Discovered | needs user involvement; "LifeOS" is a generic name, likely contested |

## Batch B1 items (coding-first; nothing is Tested/Verified until test phase)
| ID | Item | Status | Notes |
|---|---|---|---|
| B1-01 | Registration, login, refresh rotation w/ reuse detection, logout, /me | Implemented | BCrypt, HS256 JWT; CI smoke script exercises it |
| B1-02 | Workspaces (personal/work/business/family/shared), membership roles | Implemented | Isolation via `WorkspaceService.requireRole` (404 on foreign workspace) |
| B1-03 | Life areas CRUD (18 defaults seeded, nesting, archive) | Implemented | |
| B1-04 | Web shell: Mantine theme, auth screens, workspace switcher, Today v0, Life Areas page | Implemented | Mantine 9 + React 19 (ADR-007) |
| B1-05 | Email verification, password reset, MFA, passkeys, session/device management, invitations | Discovered | later batches |

## Batch B2 items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B2-01 | Quick capture (modal, hotkey `q`), NL parsing (chrono-node + rrule), interpretation chips, batch capture, duplicate warning (pg_trgm) | Implemented | Parser spot-checked on 5 inputs incl. the spec example |
| B2-02 | Inbox: capture, review, convert to task (atomic), dismiss | Implemented | |
| B2-03 | Tasks: all spec fields except custom statuses/attachments/location; subtasks (nested), checklists, comments, activity, dependencies w/ cycle check, tags, reminders (stored), templates | Implemented | Reminder delivery is B3 |
| B2-04 | Recurrence via ical4j: calendar/completion modes, until, skip occurrence, completion history | Implemented | "This vs future vs all" editing: edits apply to the series; per-occurrence reschedule via postpone keeps schedule anchor |
| B2-05 | Views: List(agenda-grouped), Board(drag), Matrix, Table(bulk), Tree; filters Today/Upcoming/Overdue/Unscheduled/Waiting/Someday/Completed/All/Trash | Implemented | Calendar + Timeline views in B3 |
| B2-06 | Bulk edit, duplicate, split, merge (API), trash/restore, undo-style toasts | Implemented | Merge has no UI yet; redo not built |
| B2-07 | Today page v1 (top three, due/overdue, upcoming, unscheduled, inbox count) | Implemented | |

## Batch B3 items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B3-01 | Flyway V4: calendars, events (+exceptions, reminders), time_blocks, planning_prefs, daily_notes, notifications | Implemented | |
| B3-02 | Native calendar: events timed (instant + IANA zone) and all-day (floating dates), RRULE expansion via ical4j in the event zone (DST-safe), cancel single occurrence, travel time, busy/free, multiple calendars with visibility | Implemented | Editing one occurrence (vs series) is not built: only cancel-this-occurrence or edit the series |
| B3-03 | ICS import (preview, idempotent by UID, rollback by batch) and export | Implemented | No subscription URLs/sync; imported recurrence exceptions (EXDATE/RECURRENCE-ID) are ignored |
| B3-04 | Calendar UI on FullCalendar v6: day / 3-day / week / month / quarter / year / agenda, drag-create, drag/resize one-off events, tasks + time blocks overlay, public holidays (date-holidays) by country | Implemented | FullCalendar pinned to v6 (ADR-010) |
| B3-05 | Deterministic scheduler (`planner/Scheduler`): free slots minus events/lunch/blocks with buffers, ranked tasks, max focus block, hard tasks in morning, protected evening, due-time limits, explanations, preview/apply/undo | Implemented | Sanity-run on one sample day (deterministic=true). Meeting-load limits and no-meetings-after are stored but not enforced yet |
| B3-06 | Planner UI: day timeline, conflicts, lock/remove blocks, Plan my day wizard, morning intention, evening notes, rollover, close the day, preferences | Implemented | Manual block creation by drag in the planner not built (blocks come from auto-plan or API) |
| B3-07 | Reminder engine: scheduled job turns task/event reminder offsets into notifications; idempotent (unique dedupe key), 24 h catch-up, quiet hours defer delivery; bell UI with read/snooze | Implemented | In-app only: no push/email/SMS/escalation yet. Job scans per user each 30 s, fine at personal scale |
| B3-08 | Smoke script extended: recurring expansion, cancelled occurrence, conflicts, ICS preview/import/idempotency/export/rollback, scheduler placement, plan apply/undo, reminder created exactly once | Implemented | Runs in CI stack job |
