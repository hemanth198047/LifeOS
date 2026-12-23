# Livoriyo — Project Memory for Claude

> Entry point for every new chat. If the user says **"refer yourself the state from the repo"**, follow "Session start protocol" below.

## What this is
Livoriyo: AI-powered Personal Life Operating System (web/PWA + mobile). The full 100-section specification is the **source of truth**: [`docs/MASTER_PROMPT.md`](docs/MASTER_PROMPT.md) (integrity hash in `docs/MASTER_PROMPT.sha256`). Never edit it without the user's explicit request. Read the relevant sections from it on demand (use `grep -n '^## '` for the section index) instead of loading all 3,900 lines.

## Active enhancement: ALIVE (added 2026-12-19)
A second specification, [`docs/ALIVE_MASTER_PROMPT.md`](docs/ALIVE_MASTER_PROMPT.md) (hash in `docs/ALIVE_MASTER_PROMPT.sha256`), adds a living voice-enabled AI companion, adaptive learning and timetables, educational games, group study, productivity scales, resource discovery and age-adaptive/child-safe experience. It is **additive**: never rebuild or duplicate existing modules. Status and batch plan: [`docs/ALIVE_IMPLEMENTATION_TRACKER.md`](docs/ALIVE_IMPLEMENTATION_TRACKER.md) (batches A0 to A12); scenarios: `docs/ALIVE_TEST_COVERAGE_MATRIX.md`. If the user says "continue ALIVE" or "next batch" after B11, take the first non-complete A-batch. Read only the spec sections listed for that batch. Child-safety rules (spec §58) ship with the first feature that needs them. Same standing rules apply (code first, test at the end, push to `main`, honest status, reuse libraries).

## Role
Act as a professional technical project manager + engineering team: track everything, keep docs accurate, proceed on reversible decisions independently, ask only for essential credentials/irreversible choices.

## Session start protocol
1. `git pull origin main`.
2. Read `docs/state/PROJECT_STATE.md` (current status + next actions) — then `docs/state/SESSION_LOG.md` (last entry only), `docs/IMPLEMENTATION_TRACKER.md`, `docs/state/KNOWN_ISSUES.md`.
3. Read only the master-prompt sections the next task needs (`docs/MASTER_PROMPT.md` for core Livoriyo, `docs/ALIVE_MASTER_PROMPT.md` for ALIVE; the tracker for the active initiative lists which sections each batch needs).
4. Do the next incomplete item. Small, testable increments. Avoid redoing finished work.

## Session end protocol (mandatory)
1. Run relevant tests/builds (`./livoriyo test` where applicable).
2. Update `docs/IMPLEMENTATION_TRACKER.md`, `docs/state/PROJECT_STATE.md`, append to `docs/state/SESSION_LOG.md`, add ADRs to `docs/state/DECISIONS.md`, update `docs/state/KNOWN_ISSUES.md`.
3. Commit and **push to `main`** (user requirement: always push when changes are done).
4. Never mark Implemented as Verified. Never inflate completion numbers.

## Run the app (one command, any OS with Docker)
- Linux/macOS/Git-Bash: `./livoriyo up` · `./livoriyo down` · `./livoriyo status|logs|doctor|reset|test`
- Windows: `livoriyo.cmd up` (or `.\livoriyo.ps1 up`)
- Details: `docs/INFRASTRUCTURE.md`.

## Repo map
- `backend/` Spring Boot 3 (Java 21), Flyway, PostgreSQL (pgvector image). Modular monolith.
- `web/` React + TypeScript + Vite PWA (served by nginx in Docker, proxies `/api`).
- `mobile/` (planned, Phase 8) React Native/Expo.
- `livoriyo`, `livoriyo.cmd`, `livoriyo.ps1`, `scripts/` cross-platform lifecycle tooling. `docker-compose.yml`, `.env.example`.
- `docs/` requirements, architecture, trackers; `docs/state/` persistent project state.

## Standing rules (from the user)
- Push all changes to `main` whenever work is done.
- Keep master prompt + state + full work history in repo (this file's protocols).
- Infra must start/stop everything with one command on any platform.
- **Secrets**: never commit tokens/keys. `.env` is gitignored and auto-generated. The user once pasted a GitHub PAT in chat — it must be treated as compromised and revoked/rotated; never write it to files or git config.
- **Don't reinvent the wheel (user rule):** use mature, license-compatible existing libraries/components for UI and common features wherever applicable (saves tokens). Check `docs/state/DECISIONS.md` ADR-006 for the chosen stack before writing any custom component.
- **Code first, test at the end (user rule):** build in batches per `docs/DEVELOPMENT_BATCHES.md`; do not run a test phase until the user declares coding complete. Never mark Tested/Verified before then.
- Key spec constraints: native-first, AI optional (deterministic engine works without AI), strict workspace isolation, no fake/mock features marked complete, honest status (Implemented ≠ Verified).

## Status snapshot
See `docs/state/PROJECT_STATE.md` (single source for "where are we").

## Standing directive: story model
Build and revamp the app around Who / What / When / Where / Why / How and link concepts to one another so the data tells a meaningful story (ADR-020, batch B6S). New features should expose the six facets and links where natural.


## Health module
Spec `docs/HEALTH_MASTER_PROMPT.md`; status `docs/HEALTH_IMPLEMENTATION_STATUS.md` and `docs/HEALTH_FEATURE_MATRIX.md`. Health data is per user (never workspace-shared), consent-gated, and not sent to AI. No diagnosis, dosing or weight-loss features (ADR-046).
