# Health API (`/api/v1/me/health`, signed-in user only)
| Method and path | Purpose |
|---|---|
| GET `/profile` | Profile, consent state, disclaimer, measurement kinds |
| POST `/consent` `{agree:true}` / DELETE `/consent` | Give or withdraw consent |
| PUT `/profile` | Update profile and goals |
| GET, POST `/{res}`; PATCH, DELETE `/{res}/{id}` | `res`: activities, water, sleep, meals, measurements (`?kind=`), symptoms, medications, appointments, sets, routines, mealplan, labs, records, cycles, sessions, reminders, checkins |
| POST `/doses` `{medicationId,date?,time,status}` | taken, skipped or null (undo); adjusts stock |
| GET `/summary`, `/trends?days=7..366`, `/report?days=` | Dashboard, daily series, plain-text doctor summary |
| GET `/export` | All health data as JSON (works without consent) |
| DELETE `/data?confirm=DELETE` | Delete all health data |

Record routes return 409 without consent. Lists return at most 500 rows (no pagination yet). POST is not idempotent.

## `/api/v1/me/health/x`
| Path | Purpose |
|---|---|
| GET `/exercises`, `/workout`, `/fitness` | Library, suggested session, bests and volume |
| GET `/foods`, `/grocery` | Repeat foods, shopping list |
| GET `/food-search?q=`, `/barcode?code=` | Open Food Facts lookup |
| GET `/symptom-summary` | 90-day symptom counts |
| POST `/import` | Daily steps, sleep, weight and resting heart rate from Health Connect (up to 31 days; safe to repeat) |
| GET `/workout?gentle=true` | Balance and seated session |
| GET `/cycle`, `/labs` | Estimate; latest results against typed ranges |
| GET `/insights`, `/plan`, `/achievements` | Suggestions, plan, badges |
| GET `/reminders` | Notifications the phone should hold |
| GET `/csv?res=` | CSV export |
| POST `/shares`, POST `/shares/claim`, GET `/shares`, GET `/shares/{id}/view`, DELETE `/shares/{id}` | Read-only sharing by one-time code (24 h) |
| POST `/coach` | Opt-in AI; fixed safety replies work without opt-in |
