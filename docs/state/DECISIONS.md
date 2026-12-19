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
