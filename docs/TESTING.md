# Testing (batch B10)

Status words: **Verified** = run and passed in the environment named. Anything not listed is **not verified**.

## What is run
| Layer | How | Where it ran | Result |
|---|---|---|---|
| API and data (all modules, isolation, upload round trip, CSV safety, AI failover with a fake provider, automation, export/import, admin, sign-in throttle, Who/What/When/Where/Why/How links) | `scripts/smoke.sh` | Real PostgreSQL 16 locally; the full Docker stack in CI on every push | Passed |
| Migrations V1-V10 applied on top of existing data | Local DB upgraded step by step | Local | Passed |
| Browser end to end (Chrome via Playwright): register, quick capture with who/where/why creating links, Story drawer shows all six answers, goal shows the work that serves it, all 32 pages render with no console or 5xx errors, Today nudges for a missing why, AI settings lists providers, mobile has no horizontal overflow | `scripts/e2e/e2e.py` (needs `pip install playwright`, backend on :8080, `npx vite --port 5173`) | Local, Chrome | Passed |
| Accessibility scan (axe-core, WCAG 2 A and AA, serious/critical) on 14 pages | `scripts/e2e/axe.py` (`npm i axe-core` first) | Local, Chrome | 0 violations after fixes |

## Defects found and fixed in this phase
1. Quick capture's contact picker called a non-existent route (`/contacts`, real route `/people/contacts`).
2. Data & admin page made a request that returned 403 for ordinary users (console error); now asks `/admin/me` first.
3. Schema version endpoint compared versions as text, so 9 sorted above 10.
4. Mobile header overflowed and overlapped page titles.
5. Notification bell put dialog ARIA attributes on a non-interactive element; secondary text and "free/local/paid" badges failed contrast.

## 5W1H (Who/What/When/Where/Why/How) coverage
Story panel (all six answers, link/unlink, linked records open their page) is available for: tasks, projects, goals, notes, events, habits, routines, vision items, places, trips, family members, maintenance, contacts, documents, learning items, career records, savings goals. Quick capture can set who, where and why. Today nudges for important tasks without a why. Reviews and journal prompts ask the six questions. The AI assistant receives each record's linked who/where/why as context. Journal entries and finance transactions are intentionally not linkable (private data).

## Not verified yet
- `livoriyo.ps1` / `livoriyo.cmd` on Windows, and macOS; Docker on Windows.
- Any real AI provider or key (only a fake local server was exercised); real free-tier limits.
- Reminder delivery for the Life Admin date sources (bills, expiries, birthdays) beyond spot checks (KI-018).
- Load and performance (many users, 10k+ tasks), backup/restore drills, long-running scheduler behaviour.
- Screen-reader and keyboard-only manual pass; non-English locales (KI-025).
- Firefox/Safari.
- **Mobile app (B11):** only the core sync is verified (Node tests, live backend). Not verified: any screen on a device/emulator, expo-sqlite adapter, SecureStore, local notifications, date pickers, iOS, EAS builds, https/cleartext behaviour.
