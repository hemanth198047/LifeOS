# ALIVE performance, cost and integration notes (A12, spec 60-64)

Honest scope: figures below were measured on a 2-core sandbox with a local Postgres and fake AI/search sources. They are **not** device, network or production measurements. Nothing here is Verified.

## Measured (2026-12-20, sandbox, 20-call average, warm JVM)
| Call | Result |
|---|---|
| scores, tasks, library, rooms, curricula, nudges, study today, guardian overview | 9-26 ms |
| Resource search, 6 fake sources, uncached | ~960 ms (dominated by the fake sources; real sources will be slower, each has a timeout) |
| Resource search, cached (6 h cache) | ~65 ms |
| Sudoku generation | ~37 ms |
| Year-long study plan creation | ~26 ms |
| Backend resident memory | ~300 MB |
| Web: main bundle | 294 KB gzipped; ALIVE pages are lazy chunks of 3-7 KB gzipped each |
| Web: largest chunk (calendar/holidays) | 241 KB gzipped, loaded only on its page |

## Budgets (targets, not yet proven)
- Interactive API reads under 200 ms p95 on a small host; searches under 5 s with partial results if a source times out.
- Study room polling: clients poll every 4 s, so N open rooms cost about N x participants / 4 requests per second. Rate limit is 20 messages per minute. Move to SSE/WebSocket if a single host sees more than a few hundred concurrent room users (ADR-022).
- AI cost: all AI is optional and off by default. Free providers come first with failover; paid use needs the user's own key. Child-safe mode never uses paid providers. Prompts carry only the minimum context (resource AI sees metadata only, rooms use anonymised names). The user's per-provider token use is recorded by the existing AI gateway usage log.
- Operating cost of the app itself: one JVM, one Postgres, static web files. No external paid service is required.

## Offline and mobile (spec 60, 61)
- Existing offline-first core (tasks, notes, calendar etc. with sync) is unchanged and its sync test passes.
- Every ALIVE screen on the phone (see `ALIVE_MOBILE_PARITY.md`) is **online-only**: rooms, discovery, guardian controls, curriculum, plans and games all need the server. They show a clear "connect your server" message offline. Games are generated and checked on the server on web as well, so there is no offline game play anywhere yet.
- Voice: phone text-to-speech works (expo-speech); built-in push-to-talk does not (use keyboard dictation).
- Not tested on a physical device (KI-027/032).

## Integration (spec 62)
Done: study plan to calendar events (idempotent, own "Study" calendar, removable); completed plan item to a time entry (once); scheduled room to calendar; insights and nudges on Today; guardian ceilings enforced across AI, games, rooms, links, search.
Not done: game results feeding mastery, learning goals linked to the Goals module, habit/routine creation from a plan, revision reminders through the notification job.
