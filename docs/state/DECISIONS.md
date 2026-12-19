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
