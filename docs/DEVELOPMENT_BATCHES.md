# Development Batches (coding first, testing at the end)

**Working agreement (user, 2026-12-19):** finish all coding in batches; once the user declares coding complete, a dedicated test phase runs (unit/integration/e2e/a11y/perf/security per spec §54-55). Until then features reach at most **Implemented** (compiles, wired end to end). CI still builds backend + web and runs a smoke check of the Docker stack on every push as a guard against broken builds; this does not upgrade any feature to Tested/Verified.

| Batch | Scope (spec §) | Status |
|---|---|---|
| B1 | Accounts, JWT auth, workspaces, life areas, web shell (§9, §45 partial, §47) | **Implemented** (email verification, password reset, MFA/passkeys, device list, invitations, workspace member management, mobile nav deferred to later batches) |
| B2 | Inbox + quick capture + NL parsing, tasks (all fields, subtasks, recurrence, views), tags (§10, §11) | **Implemented** (deferred within §10/§11: voice, camera/OCR, clipboard, email-forward/bookmarklet/share-sheet, custom statuses, saved filters, location reminders, attachments/voice notes, rich-text editor, Calendar/Timeline views, redo, drag-ordering) |
| B3 | Calendar (native, ICS, recurrence), daily planner, deterministic scheduler, reminders/notifications (§13-15, §36) | Implemented (not Tested) — deferred: see IMPLEMENTATION_TRACKER B3 |
| B4 | Projects, goals, vision board, habits, routines, focus timer, time tracking (§16-22) | Implemented (not Tested) — deferred: see IMPLEMENTATION_TRACKER B4 |
| B5 | Notes/PKM, journaling, wellbeing, reviews, analytics, gamification, search + command palette, templates (§23-25, §37-41) | Implemented (not Tested) — see IMPLEMENTATION_TRACKER B5 |
| B6 | Family, relationships, finance, learning, career, documents, travel (§26-32) | Implemented (not Tested) — see IMPLEMENTATION_TRACKER B6 |
| B6S | Story layer: universal links, places, Story panel, Who/What/When/Where/Why/How across modules (ADR-020) | Implemented |
| B7 | AI gateway with free-first provider failover and bring-your-own keys, assistant with citations, approval-first proposals (§33-34) | Implemented |
| B7b | Automation rules (§35). Embeddings, agents and long-term memory remain deferred (KI-019/020) | Implemented (rules) |
| B8 | Offline-first sync, PWA, import/export, integrations, mobile app (Expo) (§5, §42-44) | Planned |
| B11 | Mobile app (Expo, offline-first, independent) with sync to the web app (ADR-023): V11 sync API, local store, 5W1H story, reminders | Implemented (not Tested on device) |
| B9 | Admin tools, feature flags/entitlements, security hardening, i18n/RTL/a11y polish, deployment docs (§50-53, §56) | Planned |
| B10 | Declare coding complete -> TEST PHASE (§54-55, §99) -> fixes -> release readiness | Planned |

Each batch ends with: build passes, tracker + state docs updated, pushed to `main`.

B10 (test phase): started 2026-12-19, results in docs/TESTING.md.


## ALIVE enhancement batches (A0-A12)
A second initiative (ALIVE spec, added 2026-12-19) is planned in `docs/ALIVE_IMPLEMENTATION_TRACKER.md`. Core batches B1-B11 are unchanged; ALIVE batches build on them and are tracked there.
