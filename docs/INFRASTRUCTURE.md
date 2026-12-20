# Infrastructure — start/stop everything in one command

**Only prerequisite:** Docker with Compose v2 (Docker Desktop on Windows/macOS; Docker Engine + compose plugin on Linux). Java, Node and Postgres do **not** need to be installed — they run in containers.

| Action | Linux / macOS / WSL / Git Bash | Windows |
|---|---|---|
| Start all (db + backend + web) | `./livoriyo up` | `livoriyo.cmd up` |
| Stop all (data kept) | `./livoriyo down` | `livoriyo.cmd down` |
| Status / logs | `./livoriyo status` · `./livoriyo logs [svc]` | `livoriyo.cmd status` · `livoriyo.cmd logs` |
| Check prerequisites | `./livoriyo doctor` | `livoriyo.cmd doctor` |
| Run backend tests | `./livoriyo test` | `livoriyo.cmd test` |
| Wipe everything incl. data | `./livoriyo reset` | `livoriyo.cmd reset` |

Shortcuts: `./start.sh` / `./stop.sh` (Linux/macOS) and `start.cmd` / `stop.cmd` (Windows, double-clickable) call the same CLI.

`up` creates `.env` automatically with a randomly generated DB password (gitignored), builds images, starts services in dependency order, waits for health checks, and prints URLs. Defaults: app `http://localhost:8088`, API `http://localhost:8080/api/v1/system/info`; override ports in `.env`.

## Services (`docker-compose.yml`)
- `db` — `pgvector/pgvector:pg16` (PostgreSQL + vector extension for later RAG), volume `lifeos-db`.
- `backend` — Spring Boot 3.4, Java 21, Flyway migrations on start, readiness health check.
- `web` — React/Vite build served by nginx; `/api` proxied to backend.

Future services (Redis, object storage, Ollama, etc.) are added to the same compose file only when justified (see `docs/state/DECISIONS.md`).

## Local dev without Docker for app code (optional)
`cd backend && mvn spring-boot:run` (needs a Postgres, env `DB_URL/DB_USER/DB_PASSWORD`) · `cd web && npm install && npm run dev` (proxies `/api` to :8080).

## Verification status
See `docs/state/KNOWN_ISSUES.md`: the compose stack and `livoriyo.ps1` have not yet been executed end-to-end (authoring sandbox has no Docker daemon / PowerShell). CI (`.github/workflows/ci.yml`) builds backend + web and runs the full compose stack with a health check on every push, which will provide the first real verification.
