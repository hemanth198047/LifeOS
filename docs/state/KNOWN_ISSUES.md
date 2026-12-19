# Known Issues & Risks

| ID | Severity | Issue | Action |
|---|---|---|---|
| KI-001 | **High (security)** | A GitHub PAT was pasted in chat in plain text. | User: revoke it at github.com/settings/tokens and create a new fine-grained token scoped to this repo only (Contents: read/write) for future sessions. |
| KI-002 | Resolved | Compose stack + `./lifeos up` + Flyway V1 against real Postgres now verified on Linux by CI (run 50452341446 green: app, API and schema v1 checked). | macOS/Windows paths still unverified (see KI-003). |
| KI-003 | Low | `lifeos.ps1` untested (no PowerShell in sandbox). | Verify on Windows or via CI windows runner (add later). |
| KI-004 | Info | "LifeOS" name may collide with existing trademarks. | Trademark/domain search before commercial launch (spec §2). |
| KI-005 | Medium | Web stores JWT access+refresh tokens in localStorage (XSS-exposed). | Before launch (B9): move refresh token to httpOnly SameSite cookie with CSRF handling, keep access token in memory; add CSP headers in nginx. |
| KI-006 | Low | No login rate limiting or email verification/password reset yet (spec §45, §50). | Planned B9 (rate limit) and with email service in B2/B3. |
| KI-007 | Low | Main web bundle is ~0.9 MB minified (278 kB gzip) after route-level lazy loading; vendor chunk splitting still to do. | B9 performance pass. |
| KI-008 | Medium | Reminders are in-app only (no push, email, SMS, escalation); engine scans reminder rows each 30 s. | B7/B9 notifications channels + index-driven scan. |
| KI-009 | Low | Single-occurrence edit of repeating events and ICS EXDATE/RECURRENCE-ID not supported. | B4+ calendar polish. |
| KI-010 | Low | `max_consecutive_meetings` / `no_meetings_after` preferences are stored but not enforced by the scheduler. | Scheduler v2. |
| KI-011 | Low | Vision letters are only hidden in the UI until their date; stored as plain text (not sealed/encrypted). | B9 security pass (E2E option). |
| KI-012 | Closed | Habit/routine reminders now delivered (B5-11). Not yet exercised by the automated smoke script (manually checked once). | Add to test phase. |
| KI-013 | Low | Focus/ambient audio is generated noise only; no OS notification silencing or app/website blocking (not possible in a web app). | Native apps (B8). |
| KI-014 | Low | Hidden journal entries and locked notes are access-controlled but stored unencrypted. | B9 security pass (optional E2E). |
| KI-015 | Low | Notes graph view and attachments are not in the UI yet (graph API exists; attachments need B6 file storage). | B6/B8. |

## Notes
- Git auth: in Claude sessions, pushes go through the session git proxy once the repo is attached via `add_repo` (access=push); the pasted PAT is **not needed** and was not used for the successful push. Revoke it (KI-001).
