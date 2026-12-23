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
| P1-10 | Trademark/domain check for "Livoriyo" before commercial branding | Discovered | needs user involvement; "Livoriyo" is a generic name, likely contested |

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

## Batch B4 items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B4-01 | Flyway V5 (projects, goals, vision, habits, routines, focus, time tracking) | Implemented | Applied cleanly on a real PostgreSQL 16 in the authoring sandbox |
| B4-02 | Projects: status, phase, objectives, budget, milestones, risks/issues/decisions/meetings/notes/deliverables log, task linking, cross-project dependencies (cycle-checked), explainable health, duplicate, archive, retrospective, portfolio + timeline view, workload vs capacity | Implemented | Per-project templates, documents, hierarchical phases, dependency arrows in the Gantt not built |
| B4-03 | Goals: 10 horizons, SMART/OKR/simple, measurable progress, hierarchy (cycle-checked), links to tasks/projects/habits, milestones, progress journal/history, "no actions" and "stalled 30d" signals with factual suggestions | Implemented | Goal-to-goal dependencies, supporting documents, review reminders not built |
| B4-04 | Vision: vision/mission/purpose/values, dreams, bucket list, travel, skills, books, experiences, quotes, legacy, letters (hidden until date), convert to goal/habit/task | Implemented | Mind maps, image upload (links only, https), annual vision review not built |
| B4-05 | Habits: build/reduce, binary/count/duration, day/week/month frequency, schedule days, groups, stacking (loop-checked), streak/longest/rate with flexible recovery messaging, heatmap, milestones, rest/vacation pauses, difficulty suggestions, correlations (association only), templates | Implemented | Accountability partners, per-habit reminders delivery, habit notes UI beyond log note not built |
| B4-06 | Routines: ordered steps with minutes, optional, weekday-conditional, checklists, linked habit auto-log, guided runner with timers, run history, duplicate, templates | Implemented | Routine reminders not delivered yet |
| B4-07 | Focus: pomodoro/deep/custom/countdown/stopwatch, task link, interruptions + distraction log, session recovery after reload (timestamp-based), full-screen mode, generated ambient noise, reports; completed sessions become time entries | Implemented | No app/website blocking (not claimed); no music source; notification silencing not available in a web app |
| B4-08 | Time tracking: one running timer, manual entries, categories (productive flag, billable default, weekly budget), overlap warnings, idle discard, task actual-minutes sync, reports (category/project/day/timesheet/estimate vs actual/budgets/leakage/focus/calendar busy), CSV export with formula neutralisation | Implemented | No automatic/device tracking (by design: must be opt-in); calendar-based entry creation not built |
| B4-09 | Generic whitelist CRUD helper (`common/Crud`) + DB constraint violations mapped to 400/409 | Implemented | |
| B4-10 | Smoke script extended for all B4 modules | Implemented | Passed locally against real Postgres; CI to confirm |

## Batch B5 items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B5-01 | Flyway V6 (notes, folders, tags/links/refs/versions, journal, wellness, wheel snapshots, reviews, user settings, rewards, saved searches, custom templates) | Implemented | Applied on top of existing V5 data on a real PostgreSQL 16 (upgrade path exercised) |
| B5-02 | Time-zone fix: `UserZone` (planning prefs, else user, else UTC) used for habit/routine/journal/review/analytics day boundaries; existing prefs seeded from user zone; streak start fix | Implemented | Fixes a defect found while reviewing B4 |
| B5-03 | Notes: folders (cycle-checked), rich text (Mantine Tiptap), server-side HTML sanitising (jsoup), `[[Title]]` backlinks, tags, pin, lock, version history (restore), daily note, meeting kind, duplicate, archive, links to tasks/goals/projects, Markdown import/export, full-text search | Implemented | No graph view UI (API `/notes/graph` only); attachments arrive with B6 file storage |
| B5-04 | Journal: private per user (not workspace-shared), kinds, mood, hide-content flag (excluded from search), prompts, on-this-day, calendar API, Markdown export | Implemented | Hidden entries are not encrypted at rest (see KI-014) |
| B5-05 | Wellbeing: configurable metrics (10 defaults), daily logging with range validation, trends, descriptive associations, Wheel of Life snapshots + radar chart | Implemented | Descriptive only; no medical claims |
| B5-06 | Reviews: 16 kinds, prepared data from your own records, guided questions, drafts, search, findings to tasks | Implemented | |
| B5-07 | Analytics: tasks, priorities, deadlines, estimate vs actual, focus, time by category, habit consistency, routines, mood/energy/stress; CSV export | Implemented | Charts via Mantine Charts |
| B5-08 | Progress/rewards: derived XP, level, achievements, personal records, user-defined rewards claimed with points; off by default | Implemented | No streak-loss penalties by design |
| B5-09 | Universal search + Ctrl/Cmd+K spotlight, saved searches API | Implemented | Keyword + prefix + trigram only; semantic search in B7 |
| B5-10 | Template library: 16 built-in + custom, instantiate into real records | Implemented | |
| B5-11 | Habit and routine reminder delivery (idempotent per item/day, skips logged days and pauses, honours quiet hours) | Implemented | Closes KI-012 |
| B5-12 | Web: route-level lazy loading for all pages except Today (main bundle 2.8 MB to 0.9 MB minified) | Implemented | |
| B5-13 | Smoke script extended for all B5 modules incl. sanitising, backlinks, locking, journal privacy, search isolation, rewards guard | Implemented | Passed locally against real Postgres; CI to confirm |

## Batch B6 items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B6-01 | Flyway V7 (family, relationships, finance, learning, career, documents, travel) | Implemented | Applied on top of V6 data on real PostgreSQL 16 |
| B6-02 | Declarative record helper (`common/Res`, `ResourceController`) with whitelisted columns, workspace/owner scoping and parent-ownership checks | Implemented | Used by all B6 modules; ADR-019 |
| B6-03 | Family: members (records), chores with rotation and recurrence, shopping/grocery lists, recipes to list, meal plan, household/vehicle/appliance maintenance, warranties, family notes (meetings, school, activities, appointments, vacation), upcoming view | Implemented | Family calendar/tasks/goals reuse the shared workspace modules; no personal data is exposed |
| B6-04 | People: contacts (private), categories, birthdays, anniversaries, custom dates, interactions, follow-ups, reconnect cadence, tags, search, CSV import/export | Implemented | No scraping or auto-messaging; vCard import not done |
| B6-05 | Finance: accounts/net worth, income/expense, budgets (monthly/annual) with variance, bills/EMIs/subscriptions/insurance/tax as recurring items with "paid", savings/emergency/debt goals, wishlist, loans with EMI and amortisation, cash flow, CSV import (dry run) and export | Implemented | Per-currency, no conversion, no bank credentials, no advice; disclaimer in API and UI. Statement (PDF/bank) import and receipt capture: not done |
| B6-06 | Finance completion (ADR-045): quick add, transfers, balances that follow entries, search, charts, insights (forecast, repeating payments, duplicates, suggested budgets, debt payoff comparison), bank statement CSV import, receipt files on entries and bills, opt-in AI summary; phone and web | Implemented | Unit tests (FinanceMathTest), smoke.sh finance block, browser run of phone and web screens with sample data. Not tried on a phone or with a real bank statement |
| B6-06 | Learning: library, skills, study log, flashcards with SM-2 spaced repetition, report and streak, resource to study-plan tasks | Implemented | Practice questions/quizzes use cards; AI generation is B7 |
| B6-07 | Career: roadmap, goals, accomplishments, applications, interview prep, networking, certifications with expiry, review prep, portfolio, reflection | Implemented | Single generic record type |
| B6-08 | Documents: categories, expiry reminders, tags, search, versions, upload up to 25 MB, AES-256-GCM encryption at rest, random storage names, attachment-only downloads with nosniff | Implemented | No OCR or in-app preview (KI-016); sharing is not offered (private by design) |
| B6-09 | Travel and events: trips/events, bookings, flights/hotels/trains, schedule, journal, packing/prep checklists, expenses vs budget, guests and RSVP, time-zone-aware reminders | Implemented | Event templates are the seeded prep list |
| B6-10 | Reminder engine extended: bills, documents, certifications, follow-ups, birthdays/anniversaries, flashcards due, chores, maintenance, warranties, trip items | Implemented | Titles only, never amounts or document content |
| B6-11 | Infra: uploads volume, container user ownership, nginx 30 MB body limit, Spring multipart limits, `LIFEOS_FILE_KEY` (optional) | Implemented | Back up the `lifeos-files` volume together with the database |
| B6-12 | Smoke script extended for all B6 modules incl. upload/download round trip, 413, isolation, CSV neutralisation, loan maths | Implemented | Passed locally against real Postgres; CI to confirm |

## Batch B6S items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B6S-01 | V8: `places`, `entity_links` (role who/what/when/where/why/how/related, private flag) | Implemented | Smoke passed locally |
| B6S-02 | Story API: link/unlink, `GET /story/{type}/{id}`, `/story/gaps`, link-type registry | Implemented | Isolation checked in smoke |
| B6S-03 | Story panel in task/note/project/goal/document drawers and generic tables; Story page with Places and "missing a why" | Implemented | Quick-capture six questions still open (see ADR-020) |

## Batch B7 items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B7-01 | V9: ai_settings (off by default, consent), ai_providers, ai_usage, ai_cache, ai_proposals | Implemented | |
| B7-02 | Provider catalogue (Groq, Cerebras, OpenRouter :free, Gemini, Mistral, GitHub Models, NVIDIA, SambaNova, Ollama, Pollinations, LLM7, OpenAI, Anthropic, custom) | Implemented | Limits are guidance only; Test button is the truth |
| B7-03 | Encrypted keys (AES-GCM, `common/Secrets`), write-only API, masked hint | Implemented | |
| B7-04 | Gateway: free-first chain, priority order, cooldown on 429/5xx/timeout, auth failures rest longer, paid only by "full power", paid-first mode or opt-in fallback | Implemented | Verified against a fake local provider in smoke |
| B7-05 | SSRF guard (https only except local providers, metadata/link-local blocked, no redirects, size cap) | Implemented | |
| B7-06 | Limits (daily requests, monthly tokens), activity log without prompt text, cost estimate | Implemented | |
| B7-07 | Assistant: chat with numbered sources and citations, digest fallback when no AI, run tasks (decompose, extract actions, summarise note, weekly summary, plan day), approval-first proposals | Implemented | |
| B7-08 | Web: AI settings page (connect, test, model picker, order, usage, activity) and Assistant page | Implemented | |
| B7-09 | Smoke: failover, key never leaked, proposals need approval, isolation, limits (scripts/fake_llm.py) | Implemented | Passed locally |

## Batches B7b / B8 / B9 items (Implemented, not Tested)
| ID | Item | Status | Notes |
|---|---|---|---|
| B7b-01 | Automation rules (task created/completed/overdue -> create task, notify, webhook), once per task, loop-proof, run log | Implemented | Polling about once a minute |
| B8-01 | PWA: manifest, icon, service worker caching the app shell (API never cached) | Implemented | Offline data not supported (KI-023) |
| B8-02 | Workspace JSON export; tasks CSV export/import with dry run and formula neutralising | Implemented | Full restore not built (KI-024) |
| B9-01 | Instance admin: overview, accounts, disable, grant admin; first user is admin; optional closed registration | Implemented | |
| B9-02 | Sign-in throttle, disabled accounts blocked at sign-in and refresh | Implemented | |
| B9-03 | Security headers and CSP in nginx; SSRF-guarded webhooks | Implemented | |
| B9-04 | Deployment/admin guide (docs/DEPLOYMENT.md) | Implemented | |
| B11-01 | Sync API: V11 triggers/tombstones, pull/push with cursors, LWW conflicts, sanitised notes | Implemented | Smoke + Node tests pass |
| B11-02 | Mobile core: local SQLite store, outbox, syncer, story model, capture parser | Implemented | 27/27 Node tests pass against live backend |
| B11-04 | Mobile web-parity: online screens for every other web module (see KI-032), wired into a grouped More menu; server task editor inside TaskEdit | Implemented | tsc clean, Android bundle OK, endpoint probe vs live backend; not run on device |
| B11-03 | Mobile UI: Today, Tasks, Notes, Habits, Goals, Inbox, People, Places, Story section, Settings/sync, reminders | Implemented | Type-checks and bundles; not run on device |

## Phone usability fixes (2026-12-22)
Implemented, not Verified on a device. See ADR-037, KI-098, KI-099.

## Phone redesign, stage 1 (2026-12-22)
Implemented, not Verified on a device. See ADR-038, KI-100. Stages 2 and 3 not started.

## Health module
| H-1 | Health first increment (ADR-046, V31) | Implemented | Partial against spec; see `docs/HEALTH_FEATURE_MATRIX.md`. Not tried on a phone |

| H-2 | Health second increment (ADR-047, V32) | Implemented | Partial against spec; not tried on a phone |

| H-3A | Health third increment, no new app build (ADR-048, V33) | Implemented | Not tried on a phone |
| H-3B | New APK: Health Connect, barcode, screen lock, PDF | Implemented on `health-native`, not built | See `docs/HEALTH_APK_BUILD.md` |
