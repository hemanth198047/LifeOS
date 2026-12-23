# Health API (`/api/v1/me/health`, signed-in user only)
| Method and path | Purpose |
|---|---|
| GET `/profile` | Profile, consent state, disclaimer, measurement kinds |
| POST `/consent` `{agree:true}` / DELETE `/consent` | Give or withdraw consent |
| PUT `/profile` | Update profile and goals |
| GET, POST `/{res}`; PATCH, DELETE `/{res}/{id}` | `res`: activities, water, sleep, meals, measurements (`?kind=`), symptoms, medications, appointments |
| POST `/doses` `{medicationId,date?,time,status}` | taken, skipped or null (undo); adjusts stock |
| GET `/summary`, `/trends?days=7..366`, `/report?days=` | Dashboard, daily series, plain-text doctor summary |
| GET `/export` | All health data as JSON (works without consent) |
| DELETE `/data?confirm=DELETE` | Delete all health data |

Record routes return 409 without consent. Lists return at most 500 rows (no pagination yet). POST is not idempotent.
