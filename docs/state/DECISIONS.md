# Architecture Decision Records

## ADR-001 Backend: Spring Boot 3.4 / Java 21 modular monolith (accepted)
Matches spec §48 baseline. Package root `app.lifeos`, one package per module. No microservices.

## ADR-002 One-command infra via Docker Compose + thin CLI wrappers (accepted)
Docker is the only cross-platform common denominator that bundles db + JVM + node. Wrappers (`lifeos` bash, `lifeos.ps1`/`.cmd`) add prerequisite checks, auto-generated `.env` secrets, health-gated start. Trade-off: users must install Docker.

## ADR-003 Postgres image `pgvector/pgvector:pg16` from day one (accepted)
Spec §69 prefers pgvector; avoids a later DB swap. Extensions created in Flyway V1.

## ADR-004 Secrets never in repo; `.env` generated locally (accepted)
`.env` gitignored; `.env.example` has placeholder only.

## ADR-005 Master prompt is read-only reference in repo (accepted)
`docs/MASTER_PROMPT.md` + sha256; consult by section on demand.

## ADR-006 Reuse existing component libraries; do not hand-build UI primitives (accepted, user rule)
Default candidates (confirm in `UX_DESIGN_SYSTEM.md` before first use, check license/maintenance): Radix UI primitives + shadcn/ui (Tailwind) for base components and accessibility; FullCalendar for calendar views; dnd-kit for drag-and-drop; TipTap for rich-text notes; Recharts (or visx) for charts; TanStack Query/Table/Virtual for data, tables, virtualized lists; react-hook-form + zod for forms/validation; cmdk for the command palette; i18next for localization; date-fns/Temporal polyfill for time. Backend likewise: prefer Spring ecosystem and proven libs (e.g. ical4j, Timefold/OR-Tools) over custom code. Write custom code only where no suitable library exists, and record why.

## ADR-007 UI library: Mantine (accepted)
One cohesive, accessible library covering core components, forms, dates, notifications, spotlight (command palette), charts (recharts-based), tiptap rich text and dropzone — least custom UI code (ADR-006). Add FullCalendar (calendar), dnd-kit (drag/drop), TanStack Query + react-router. Theming via Mantine theme tokens from spec §46 palette.

## ADR-008 Code first, test at the end (accepted, user directive 2026-12-19)
See `docs/DEVELOPMENT_BATCHES.md`. Features cap at Implemented until the test phase. Risk: late defect discovery; mitigated by CI build + stack smoke check each push and by the spec's tenant-isolation tests being written in the test phase's first week.

## ADR-009 Auth design (accepted)
Spring Security resource server; HS256 JWT access tokens (15 min) signed with `JWT_SECRET` from `.env`; opaque 256-bit refresh tokens stored as SHA-256 hashes, rotated on every use with reuse detection (family revocation); BCrypt passwords. Web keeps tokens in localStorage for now (see KNOWN_ISSUES KI-005). No custom crypto.

## ADR-010 FullCalendar pinned to v6 (accepted)
`npm i` pulls FullCalendar 7 by default, which is a different package layout needing theme CSS. v6 is stable, widely documented and works with the existing setup; pin `@fullcalendar/*@6`. Revisit in the hardening batch.

## ADR-011 Scheduler is deterministic, rule-based and explainable (accepted)
Planning is a pure function (`planner/Scheduler`): same inputs give the same plan and each placement carries a reason. AI features (Part B) may later suggest inputs (estimates, priorities) but never place blocks silently; users preview, apply and can undo every auto-plan.

## ADR-012 Event time model (accepted)
Timed events store absolute instants plus an IANA zone; recurrence expands in that zone so wall-clock time survives DST. All-day events store floating dates with an exclusive end (iCalendar semantics). Task due dates remain floating date/time + zone (ADR in B2).

## ADR-013 Sandbox Postgres for pre-push sanity (accepted)
The authoring sandbox has PostgreSQL 16 server binaries but no pgvector; a stub `vector` extension lets Flyway V1 run locally. Used only to catch SQL/runtime errors before pushing (run backend jar + `scripts/smoke.sh http://localhost:8080`). Never shipped; CI uses the real pgvector image.

## ADR-014 Whitelist CRUD helper for plain resources (accepted)
`common/Crud` builds inserts/updates from declared `column:sqltype` lists and binds text with SQL casts, so Postgres validates dates/uuids/numerics and violations become 400/409 via `ApiExceptionHandler`. Used for B4 resources with simple fields; domain-heavy modules (tasks, calendar, planner) keep dedicated services.
