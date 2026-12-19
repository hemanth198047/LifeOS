# Known Issues & Risks

| ID | Severity | Issue | Action |
|---|---|---|---|
| KI-001 | **High (security)** | A GitHub PAT was pasted in chat in plain text. | User: revoke it at github.com/settings/tokens and create a new fine-grained token scoped to this repo only (Contents: read/write) for future sessions. |
| KI-002 | Medium (CI run 1: db+backend healthy; web healthcheck failed - wget localhost resolved to IPv6, fixed by using 127.0.0.1; awaiting CI re-run) | Compose stack, `./lifeos up`, and Flyway against real Postgres not executed yet (authoring sandbox has no Docker daemon). | CI `stack` job is the first verification; check Actions tab; fix findings. |
| KI-003 | Low | `lifeos.ps1` untested (no PowerShell in sandbox). | Verify on Windows or via CI windows runner (add later). |
| KI-004 | Info | "LifeOS" name may collide with existing trademarks. | Trademark/domain search before commercial launch (spec §2). |

## Notes
- Git auth: in Claude sessions, pushes go through the session git proxy once the repo is attached via `add_repo` (access=push); the pasted PAT is **not needed** and was not used for the successful push. Revoke it (KI-001).
