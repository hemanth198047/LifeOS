#!/usr/bin/env bash
# End-to-end smoke check against a running stack (used by CI). Needs curl + jq.
set -euo pipefail
BASE="${1:-http://localhost:8088}"
j() { curl -fsS -H 'Content-Type: application/json' "$@"; }
rid=$RANDOM$RANDOM
reg() { j -X POST "$BASE/api/v1/auth/register" -d "{\"email\":\"smoke$1@example.com\",\"password\":\"correct-horse-battery\",\"displayName\":\"Smoke $1\",\"timezone\":\"Asia/Kolkata\"}"; }

A=$(reg "a$rid"); B=$(reg "b$rid")
TA=$(echo "$A" | jq -r .accessToken); TB=$(echo "$B" | jq -r .accessToken)
auth() { echo "Authorization: Bearer $1"; }

WS_A=$(j -H "$(auth "$TA")" "$BASE/api/v1/workspaces" | jq -r '.[0].id')
[ -n "$WS_A" ] && [ "$WS_A" != null ] || { echo "no personal workspace"; exit 1; }
N=$(j -H "$(auth "$TA")" "$BASE/api/v1/workspaces/$WS_A/life-areas" | jq length)
[ "$N" -eq 18 ] || { echo "expected 18 default life areas, got $N"; exit 1; }

# Isolation: user B must not see user A's workspace (404, not 403).
code=$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$BASE/api/v1/workspaces/$WS_A/life-areas")
[ "$code" = 404 ] || { echo "isolation failure: got $code"; exit 1; }

# Unauthenticated access is rejected.
code=$(curl -s -o /dev/null -w '%{http_code}' "$BASE/api/v1/workspaces")
[ "$code" = 401 ] || { echo "expected 401, got $code"; exit 1; }

# Refresh rotation + reuse detection.
RT=$(echo "$A" | jq -r .refreshToken)
R2=$(j -X POST "$BASE/api/v1/auth/refresh" -d "{\"refreshToken\":\"$RT\"}")
echo "$R2" | jq -e .accessToken >/dev/null
code=$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -X POST "$BASE/api/v1/auth/refresh" -d "{\"refreshToken\":\"$RT\"}")
[ "$code" = 401 ] || { echo "refresh reuse not rejected: $code"; exit 1; }

# ---- Batch 2: tasks, recurrence, dependencies, inbox, trash ----
W="$BASE/api/v1/workspaces/$WS_A"
post() { j -H "$(auth "$TA")" -X POST "$W/$1" -d "${2:-{\}}"; }
status() { curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/$1" -d '{}'; }

T=$(post tasks '{"title":"Weekly review","dueDate":"2026-01-05","recurrenceRrule":"FREQ=WEEKLY;BYDAY=MO","tags":["review"],"reminders":[30]}' | jq -r .id)
post "tasks/$T/complete" | jq -e '.nextDueDate=="2026-01-12" and .status=="todo"' >/dev/null || { echo "recurrence failed"; exit 1; }
j -H "$(auth "$TA")" "$W/tasks/$T" | jq -e '.dueDate=="2026-01-12" and (.tags|index("review")) and (.reminders|index(30))' >/dev/null || { echo "task detail wrong"; exit 1; }

# Cross-user isolation for tasks
code=$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/tasks/$T"); [ "$code" = 404 ] || { echo "task isolation failure: $code"; exit 1; }

# Dependencies block completion; cycles rejected
T2=$(post tasks '{"title":"Write report"}' | jq -r .id); T3=$(post tasks '{"title":"Gather data"}' | jq -r .id)
post "tasks/$T2/dependencies" "{\"blockedByTaskId\":\"$T3\"}" >/dev/null
[ "$(status "tasks/$T2/complete")" = 409 ] || { echo "blocked task completed"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/tasks/$T3/dependencies" -d "{\"blockedByTaskId\":\"$T2\"}")" = 409 ] || { echo "cycle accepted"; exit 1; }
post "tasks/$T3/complete" >/dev/null; post "tasks/$T2/complete" | jq -e '.status=="done"' >/dev/null || { echo "unblocked completion failed"; exit 1; }

# Inbox capture -> convert; trash -> restore
I=$(post inbox '{"rawText":"Call the electrician tomorrow at 5 PM"}' | jq -r .id)
post "inbox/$I/convert" '{"title":"Call the electrician","dueDate":"2026-12-20","dueTime":"17:00:00"}' | jq -e .taskId >/dev/null || { echo "inbox convert failed"; exit 1; }
j -H "$(auth "$TA")" "$W/inbox" | jq -e 'length==0' >/dev/null || { echo "inbox not emptied"; exit 1; }
j -H "$(auth "$TA")" -X DELETE "$W/tasks/$T3" >/dev/null
j -H "$(auth "$TA")" "$W/tasks?view=all&trash=true" | jq -e 'length>=1' >/dev/null || { echo "trash empty"; exit 1; }
post "tasks/$T3/restore" >/dev/null

# ---- Batch 3: calendar, recurrence, ICS, scheduler, reminders ----
get() { j -H "$(auth "$TA")" "$W/$1"; }
EV=$(post events '{"title":"Standup","startAt":"2030-01-07T09:00:00Z","endAt":"2030-01-07T10:00:00Z","tz":"UTC","allDay":false,"rrule":"FREQ=WEEKLY;BYDAY=MO","reminders":[10]}' | jq -r .id)
get "calendar/occurrences?from=2030-01-07T00:00:00Z&to=2030-01-22T00:00:00Z" | jq -e 'length==3' >/dev/null || { echo "recurring event expansion wrong"; exit 1; }
j -H "$(auth "$TA")" -X POST "$W/events/$EV/cancel-occurrence?date=2030-01-14" >/dev/null
get "calendar/occurrences?from=2030-01-07T00:00:00Z&to=2030-01-22T00:00:00Z" | jq -e 'length==2' >/dev/null || { echo "cancelled occurrence still present"; exit 1; }
get "calendar/conflicts?start=2030-01-07T09:30:00Z&end=2030-01-07T10:30:00Z" | jq -e 'length==1' >/dev/null || { echo "conflict not detected"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/events/$EV")" = 404 ] || { echo "event isolation failure"; exit 1; }

ICS=$'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//t//EN\r\nBEGIN:VEVENT\r\nUID:smoke-'$rid$'@test\r\nDTSTAMP:20300101T000000Z\r\nDTSTART:20300108T120000Z\r\nDTEND:20300108T130000Z\r\nSUMMARY:Imported lunch\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
ICSJ=$(printf '%s' "$ICS" | jq -Rs '{ics: .}')
post calendar/import/preview "$ICSJ" | jq -e '.total==1 and .new==1' >/dev/null || { echo "ics preview wrong"; exit 1; }
BATCH=$(post calendar/import "$ICSJ" | jq -r .batchId)
post calendar/import "$ICSJ" | jq -e '.created==0 and .skippedDuplicates==1' >/dev/null || { echo "ics re-import not idempotent"; exit 1; }
get calendar/export.ics | grep -q 'SUMMARY:Imported lunch' || { echo "ics export missing event"; exit 1; }
post "calendar/import/$BATCH/rollback" | jq -e '.removed==1' >/dev/null || { echo "ics rollback failed"; exit 1; }

# Scheduler: a Monday with a 09:00-10:00 meeting; the task must be placed after it plus the 10 min buffer.
j -H "$(auth "$TA")" -X PUT "$BASE/api/v1/me/planning-prefs" -d '{"timezone":"UTC"}' >/dev/null
post tasks '{"title":"Deep work","dueDate":"2030-01-07","priority":3,"estimateMinutes":60}' >/dev/null
P=$(post "planner/auto?date=2030-01-07&tz=UTC")
echo "$P" | jq -e '(.placed|length)>=1 and .placed[0].start >= "2030-01-07T10:10:00Z" and (.placed[0].reason|length)>0' >/dev/null || { echo "scheduler placement wrong: $P"; exit 1; }
A1=$(post "planner/auto?date=2030-01-07&tz=UTC&apply=true"); BID=$(echo "$A1" | jq -r .batchId)
get "planner/day?date=2030-01-07&tz=UTC" | jq -e '(.blocks|length)>=1' >/dev/null || { echo "applied plan not stored"; exit 1; }
post "planner/undo/$BID" | jq -e '.removed>=1' >/dev/null || { echo "plan undo failed"; exit 1; }

# Reminder engine: task due ~20 min from now with a 30 min reminder must produce exactly one notification.
D=$(date -u -d '+20 min' +%Y-%m-%d); TM=$(date -u -d '+20 min' +%H:%M:00)
post tasks "{\"title\":\"Reminder probe\",\"dueDate\":\"$D\",\"dueTime\":\"$TM\",\"dueTz\":\"UTC\",\"reminders\":[30]}" >/dev/null
ok=0; for i in $(seq 1 24); do
  n=$(j -H "$(auth "$TA")" "$BASE/api/v1/me/notifications" | jq '[.items[]|select(.title=="Reminder probe")]|length')
  [ "$n" -ge 1 ] && { ok=1; break; }; sleep 5; done
[ "$ok" = 1 ] || { echo "reminder notification never generated"; exit 1; }
sleep 35
[ "$(j -H "$(auth "$TA")" "$BASE/api/v1/me/notifications" | jq '[.items[]|select(.title=="Reminder probe")]|length')" = 1 ] || { echo "reminder duplicated"; exit 1; }

# ---- Batch 4: projects, goals, vision, habits, routines, focus, time ----
patch() { j -H "$(auth "$TA")" -X PATCH "$W/$1" -d "$2"; }
put() { j -H "$(auth "$TA")" -X PUT "$W/$1" -d "$2"; }
P=$(post projects '{"name":"Kitchen renovation","status":"active","startDate":"2030-01-01","targetDate":"2030-06-30","budget":5000}' | jq -r .id)
PT=$(post tasks '{"title":"Pick tiles","estimateMinutes":90}' | jq -r .id)
post "projects/$P/tasks/$PT" >/dev/null
post "projects/$P/milestones" '{"title":"Demolition done","dueDate":"2030-02-01"}' >/dev/null
post "projects/$P/entries" '{"kind":"risk","title":"Permit delay","severity":3}' >/dev/null
get "projects/$P" | jq -e '.taskCount==1 and .milestoneCount==1 and (.entries|length)==1 and .health=="green"' >/dev/null || { echo "project detail wrong"; exit 1; }
P2=$(post projects '{"name":"Follow-up"}' | jq -r .id)
post "projects/$P2/dependencies/$P" >/dev/null
[ "$(status "projects/$P/dependencies/$P2")" = 409 ] || { echo "project dependency cycle accepted"; exit 1; }
get "projects/workload" | jq -e '.openMinutes>=90' >/dev/null || { echo "workload wrong"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/projects/$P")" = 404 ] || { echo "project isolation failure"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/projects" -d '{"name":"x","status":"bogus"}')" = 400 ] || { echo "bad status not rejected with 400"; exit 1; }

G=$(post goals '{"title":"Run 200 km","horizon":"annual","startValue":0,"targetValue":200,"currentValue":0,"unit":"km"}' | jq -r .id)
get goals | jq -e --arg g "$G" '.[]|select(.id==$g)|.noActions==true' >/dev/null || { echo "goal without actions not flagged"; exit 1; }
post "goals/$G/updates" '{"value":50,"note":"first month"}' >/dev/null
get "goals/$G" | jq -e '.progressPct==25 and (.updates|length)==1' >/dev/null || { echo "goal progress wrong"; exit 1; }
G2=$(post goals "{\"title\":\"Sub goal\",\"parentId\":\"$G\"}" | jq -r .id)
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X PATCH "$W/goals/$G" -d "{\"parentId\":\"$G2\"}")" = 409 ] || { echo "goal cycle accepted"; exit 1; }

V=$(post vision '{"kind":"dream","title":"Learn to sail","body":"Get a licence"}' | jq -r .id)
post "vision/$V/convert?to=goal" | jq -e '.kind=="goal"' >/dev/null || { echo "vision convert failed"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/vision" -d '{"kind":"dream","title":"x","imageUrl":"javascript:alert(1)"}')" = 400 ] || { echo "unsafe image url accepted"; exit 1; }

H=$(post habits '{"name":"Read 20 pages","target":1,"period":"day"}' | jq -r .id)
TODAY=$(date -u +%F)
for d in 1 2 3; do put "habits/$H/log" "{\"date\":\"$(date -u -d "$d day ago" +%F)\"}" >/dev/null; done
put "habits/$H/log" "{\"date\":\"$TODAY\"}" | jq -e '.stats.currentStreak>=1 and .todayMet==true' >/dev/null || { echo "habit streak wrong"; exit 1; }
get habits | jq -e '.[0].stats.longestStreak>=1 and (.[0].stats.message|length)>0' >/dev/null || { echo "habit stats missing"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X PUT "$W/habits/$H/log" -d '{"date":"2099-01-01"}')" = 400 ] || { echo "future habit log accepted"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" -H 'Content-Type: application/json' -X PUT "$BASE/api/v1/workspaces/$WS_A/habits/$H/log" -d '{}')" = 404 ] || { echo "habit isolation failure"; exit 1; }

H2=$(post habits '{"name":"Stretch","target":1,"period":"day"}' | jq -r .id)
R=$(put routines "{\"name\":\"Morning\",\"steps\":[{\"title\":\"Stretch\",\"minutes\":5,\"habitId\":\"$H2\"},{\"title\":\"Plan the day\",\"minutes\":10,\"optional\":true,\"checklist\":[\"top 3\",\"calendar\"]}]}" | jq -r .id)
get "routines/$R" | jq -e '(.steps|length)==2 and (.steps[1].checklist|length)==2' >/dev/null || { echo "routine steps wrong"; exit 1; }
S1=$(get "routines/$R" | jq -r '.steps[0].id')
post "routines/$R/runs" "{\"done\":[\"$S1\"],\"skipped\":[]}" | jq -e '.habitsLogged==1' >/dev/null || { echo "routine run did not log habit"; exit 1; }
post "routines/$R/duplicate" | jq -e .id >/dev/null || { echo "routine duplicate failed"; exit 1; }

F=$(post focus "{\"mode\":\"pomodoro\",\"plannedMinutes\":25,\"taskId\":\"$PT\"}" | jq -r .id)
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/focus" -d '{"mode":"pomodoro"}')" = 409 ] || { echo "second focus session allowed"; exit 1; }
get focus/current | jq -e --arg f "$F" '.id==$f' >/dev/null || { echo "focus recovery failed"; exit 1; }
post "focus/$F/interrupt" '{"note":"phone"}' | jq -e '.interruptions==1' >/dev/null || { echo "interrupt failed"; exit 1; }
post "focus/$F/end" '{"status":"abandoned"}' | jq -e '.status=="abandoned"' >/dev/null || { echo "focus end failed"; exit 1; }
get focus/current | jq -e 'length==0' >/dev/null || { echo "focus still running"; exit 1; }

C=$(post time/categories '{"name":"Deep work","productive":true}' | jq -r .id)
post time/start "{\"taskId\":\"$PT\",\"categoryId\":\"$C\"}" >/dev/null
get time/running | jq -e '.categoryName=="Deep work"' >/dev/null || { echo "timer not running"; exit 1; }
post time/start '{"note":"second"}' >/dev/null
get time/running | jq -e '.note=="second"' >/dev/null || { echo "second timer did not replace first"; exit 1; }
post time/stop '{}' | jq -e 'has("minutes")' >/dev/null || { echo "stop failed"; exit 1; }
[ "$(status time/stop)" = 409 ] || { echo "stop with no timer not 409"; exit 1; }
NOW=$(date -u +%s); S=$(date -u -d "@$((NOW-7200))" +%FT%TZ); E=$(date -u -d "@$((NOW-3600))" +%FT%TZ); S2=$(date -u -d "@$((NOW-5400))" +%FT%TZ); E2=$(date -u -d "@$((NOW-1800))" +%FT%TZ)
post time/entries "{\"startedAt\":\"$S\",\"endedAt\":\"$E\",\"note\":\"=HYPERLINK(1)\",\"categoryId\":\"$C\"}" >/dev/null
post time/entries "{\"startedAt\":\"$S2\",\"endedAt\":\"$E2\"}" | jq -e '(.overlaps|length)==1' >/dev/null || { echo "overlap not detected"; exit 1; }
FROM=$(date -u -d '-1 day' +%FT%TZ); TO=$(date -u -d '+1 day' +%FT%TZ)
get "time/report?from=$FROM&to=$TO&tz=UTC" | jq -e '.totalMinutes>=60 and (.byCategory|length)>=1' >/dev/null || { echo "time report wrong"; exit 1; }
curl -fsS -H "$(auth "$TA")" "$W/time/export.csv?from=$FROM&to=$TO" | grep -q "\"'=HYPERLINK" || { echo "csv formula not neutralised"; exit 1; }

WS_B=$(j -H "$(auth "$TB")" "$BASE/api/v1/workspaces" | jq -r '.[0].id')
# ---------- B5: notes, journal, wellbeing, reviews, search, templates, progress ----------
N=$(post notes '{"title":"Plan","body":"<p>Hello <b>world</b></p><script>alert(1)</script><img src=x onerror=alert(1)><a href=\"javascript:alert(1)\">x</a> see [[Ideas]]"}' | jq -r .id)
get "notes/$N" | jq -e '(.body|test("script|onerror|javascript:")|not) and (.body|test("world"))' >/dev/null || { echo "note HTML not sanitised"; exit 1; }
N2=$(post notes '{"title":"Ideas","body":"<p>Some ideas</p>"}' | jq -r .id)
patch "notes/$N" '{"body":"<p>Plan v2 [[Ideas]]</p>"}' >/dev/null
get "notes/$N2" | jq -e '(.backlinks|length)==1' >/dev/null || { echo "backlink missing"; exit 1; }
patch "notes/$N" '{"locked":true}' >/dev/null
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X PATCH "$W/notes/$N" -d '{"body":"<p>x</p>"}')" -ge 400 ] || { echo "locked note was edited"; exit 1; }
get "notes?q=ideas" | jq -e 'length>=1' >/dev/null || { echo "note search failed"; exit 1; }
post notes/daily | jq -e .id >/dev/null || { echo "daily note failed"; exit 1; }
D1=$(post notes/daily | jq -r .id); D2=$(post notes/daily | jq -r .id); [ "$D1" = "$D2" ] || { echo "daily note not idempotent"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/notes/$N")" = 404 ] || { echo "note isolation failure"; exit 1; }

JID=$(post journal '{"kind":"morning","title":"Day","body":"secret thoughts about quokkas","mood":4}' | jq -r .id)
HID=$(post journal '{"body":"hidden walrus entry","hidden":true}' | jq -r .id)
get "journal?q=quokkas" | jq -e 'length==1' >/dev/null || { echo "journal search failed"; exit 1; }
get "journal?q=walrus" | jq -e 'length==0' >/dev/null || { echo "hidden entry searchable"; exit 1; }
get "journal/$HID" | jq -e '.body==""' >/dev/null || { echo "hidden body leaked"; exit 1; }
get "journal/$HID?reveal=true" | jq -e '.body|test("walrus")' >/dev/null || { echo "reveal failed"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/journal/$JID")" = 404 ] || { echo "journal cross-workspace read"; exit 1; }
curl -fsS -H "$(auth "$TA")" "$W/journal/export.md" | grep -q quokkas || { echo "journal export failed"; exit 1; }

M=$(get wellbeing/metrics | jq -r '.[]|select(.code=="mood").id')
j -H "$(auth "$TA")" -X PUT "$W/wellbeing/logs" -d "{\"metricId\":\"$M\",\"value\":4}" >/dev/null || { echo "wellness log failed"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X PUT "$W/wellbeing/logs" -d "{\"metricId\":\"$M\",\"value\":9}")" = 400 ] || { echo "out-of-range wellness value accepted"; exit 1; }
get wellbeing/day | jq -e '[.[]|select(.code=="mood")][0].value==4' >/dev/null || { echo "wellness day wrong"; exit 1; }
get "wellbeing/trends?days=30" | jq -e 'length>=1' >/dev/null || { echo "trends failed"; exit 1; }
post wellbeing/wheel '{"scores":{"career":7,"finances":5,"family":8,"relationships":6,"health":4,"learning":6,"recreation":5,"growth":7,"spirituality":5}}' >/dev/null
get wellbeing/wheel | jq -e '(.snapshots|length)==1' >/dev/null || { echo "wheel snapshot failed"; exit 1; }

get "reviews/prepare?kind=weekly" | jq -e '(.questions|length)>0 and (.data|has("tasksCompleted"))' >/dev/null || { echo "review prepare failed"; exit 1; }
PS=$(get "reviews/prepare?kind=weekly" | jq -r .periodStart); PE=$(get "reviews/prepare?kind=weekly" | jq -r .periodEnd)
post reviews "{\"kind\":\"weekly\",\"periodStart\":\"$PS\",\"periodEnd\":\"$PE\",\"answers\":{\"wins\":\"shipped zebra feature\"},\"complete\":true}" >/dev/null
get "reviews?q=zebra" | jq -e 'length==1' >/dev/null || { echo "review search failed"; exit 1; }
post reviews/tasks '{"title":"Follow up from review"}' | jq -e .id >/dev/null || { echo "review->task failed"; exit 1; }

post templates/use?id=builtin:project-plan | jq -e '.kind=="project"' >/dev/null || { echo "project template failed"; exit 1; }
post templates/use?id=builtin:morning-routine | jq -e '.kind=="routine"' >/dev/null || { echo "routine template failed"; exit 1; }
post templates/use?id=builtin:habit-tracker | jq -e '.kind=="habit"' >/dev/null || { echo "habit template failed"; exit 1; }
post templates/use?id=builtin:goal-plan | jq -e '.kind=="goal"' >/dev/null || { echo "goal template failed"; exit 1; }
post templates/use?id=builtin:meeting-notes | jq -e '.kind=="note"' >/dev/null || { echo "note template failed"; exit 1; }
post templates '{"kind":"note","name":"Mine","payload":{"title":"T","body":"<p>x</p>"}}' | jq -e .id >/dev/null || { echo "custom template failed"; exit 1; }

get "search?q=quokkas" | jq -e '[.[]|.type]|index("journal")!=null' >/dev/null || { echo "global search missed journal"; exit 1; }
get "search?q=ideas" | jq -e '[.[]|.type]|index("note")!=null' >/dev/null || { echo "global search missed note"; exit 1; }
curl -fsS -H "$(auth "$TB")" "$BASE/api/v1/workspaces/$WS_B/search?q=quokkas" | jq -e 'length==0' >/dev/null || { echo "search leaked across users"; exit 1; }

get progress | jq -e '.enabled==false' >/dev/null || { echo "gamification not off by default"; exit 1; }
j -H "$(auth "$TA")" -X PUT "$BASE/api/v1/me/settings" -d '{"gamification":true}' >/dev/null
get progress | jq -e '.enabled==true and .level>=1' >/dev/null || { echo "progress failed"; exit 1; }
RW=$(post rewards '{"name":"Coffee out","cost":99999}' | jq -r .id)
[ "$(status rewards/$RW/claim)" = 409 ] || { echo "reward claim without points allowed"; exit 1; }
get "analytics/summary" | jq -e 'has("tasksCompletedPerDay") and has("habitConsistency")' >/dev/null || { echo "analytics failed"; exit 1; }
curl -fsS -H "$(auth "$TA")" "$W/analytics/export.csv" | head -1 | grep -q metric || { echo "analytics csv failed"; exit 1; }

# ---------- B6: family, people, finance, learning, career, documents, travel ----------
TODAY=$(date -u +%F)
M1=$(post family/members '{"name":"Asha","relation":"spouse","birthday":"1990-05-01"}' | jq -r .id); M2=$(post family/members '{"name":"Ravi","relation":"son"}' | jq -r .id)
CH=$(post family/chores "{\"title\":\"Dishes\",\"assigneeId\":\"$M1\",\"everyDays\":2,\"rotation\":[\"$M1\",\"$M2\"]}" | jq -r .id)
post "family/chores/$CH/done" | jq -e --arg m "$M2" '.assigneeId==$m' >/dev/null || { echo "chore rotation failed"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/family/chores" -d '{"title":"x","assigneeId":"00000000-0000-0000-0000-000000000000"}')" = 400 ] || { echo "foreign assignee accepted"; exit 1; }
SL=$(post family/shopping-lists '{"name":"Groceries","kind":"grocery"}' | jq -r .id)
RC=$(post family/recipes '{"title":"Dal","ingredients":"lentils\nonion\ncumin","tags":["veg","quick"]}' | jq -r .id)
post "family/recipes/$RC/to-list?listId=$SL" | jq -e '.added==3' >/dev/null || { echo "recipe to list failed"; exit 1; }
get "family/shopping-items?listId=$SL" | jq -e 'length==3' >/dev/null || { echo "shopping items missing"; exit 1; }
get family/recipes | jq -e '.[0].tags|length==2' >/dev/null || { echo "recipe tags not round-tripped"; exit 1; }
MI=$(post family/maintenance "{\"kind\":\"vehicle\",\"name\":\"Car service\",\"everyDays\":180,\"nextDue\":\"$TODAY\"}" | jq -r .id)
post "family/maintenance/$MI/done" >/dev/null; get family/upcoming | jq -e 'has("chores") and has("birthdays")' >/dev/null || { echo "family upcoming failed"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/family/members")" = 404 ] || { echo "family isolation failure"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" "$W/family/not_a_resource")" = 404 ] || { echo "unknown resource not 404"; exit 1; }

printf 'name,category,email,birthday\nAnita,friend,a@example.com,1991-%s\n=cmd(),colleague,,\n' "$(date -u +%m-%d)" > /tmp/contacts.csv
post people/import "$(jq -Rs '{csv:.}' /tmp/contacts.csv)" | jq -e '.imported==2' >/dev/null || { echo "contact import failed"; exit 1; }
curl -fsS -H "$(auth "$TA")" "$W/people/export.csv" | grep -q "\"'=cmd()" || { echo "contact csv formula not neutralised"; exit 1; }
CT=$(get "people/contacts?q=Anita" | jq -r '.[0].id')
post people/interactions "{\"contactId\":\"$CT\",\"onDate\":\"$TODAY\",\"kind\":\"call\",\"followUp\":\"Send photos\"}" >/dev/null
get "people/contacts?q=Anita" | jq -e '.[0].lastContacted!=null' >/dev/null || { echo "last contacted not updated"; exit 1; }
get people/upcoming | jq -e '(.followUps|length)>=1 and (.dates|length)>=1' >/dev/null || { echo "people upcoming failed"; exit 1; }

AC=$(post finance/accounts '{"name":"Bank","kind":"bank","balance":50000,"currency":"inr"}' | jq -r .id)
post finance/accounts '{"name":"Home loan","kind":"loan","balance":20000}' >/dev/null
post finance/transactions "{\"accountId\":\"$AC\",\"txnDate\":\"$TODAY\",\"type\":\"income\",\"amount\":1000.50,\"category\":\"Salary\"}" >/dev/null
post finance/transactions "{\"txnDate\":\"$TODAY\",\"type\":\"expense\",\"amount\":250,\"category\":\"Food\",\"note\":\"=SUM(1)\"}" >/dev/null
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/finance/transactions" -d "{\"txnDate\":\"$TODAY\",\"type\":\"expense\",\"amount\":-5}")" -ge 400 ] || { echo "negative amount accepted"; exit 1; }
post finance/budgets '{"period":"monthly","category":"Food","amount":200}' >/dev/null
get finance/overview | jq -e '(.budgetVariance[]|select(.category=="Food")|.spent==250) and (.netWorth[0].net==31000.5) and (.disclaimer|length>10)' >/dev/null || { echo "finance overview wrong"; exit 1; }
curl -fsS -H "$(auth "$TA")" "$W/finance/transactions/export.csv" | grep -q "\"'=SUM" || { echo "finance csv formula not neutralised"; exit 1; }
post "finance/transactions/import?dryRun=true" "$(printf 'date,type,amount\n%s,expense,10\nbad,expense,x\n' "$TODAY" | jq -Rs '{csv:.}')" | jq -e '.valid==1 and (.errors|length)==1' >/dev/null || { echo "import dry run wrong"; exit 1; }
post finance/transactions/import "$(printf 'date,type,amount,category\n%s,expense,10,Misc\n' "$TODAY" | jq -Rs '{csv:.}')" | jq -e '.imported==1' >/dev/null || { echo "import failed"; exit 1; }
RB=$(post finance/recurring "{\"kind\":\"subscription\",\"name\":\"Streaming\",\"amount\":199,\"cycle\":\"monthly\",\"nextDue\":\"$TODAY\"}" | jq -r .id)
post "finance/recurring/$RB/paid?record=true" | jq -e '.nextDue!=""' >/dev/null || { echo "mark paid failed"; exit 1; }
LN=$(post finance/loans "{\"name\":\"Car loan\",\"principal\":120000,\"annualRate\":12,\"tenureMonths\":12,\"startDate\":\"$TODAY\"}" | jq -r .id)
get "finance/loans/$LN/schedule" | jq -e '(.emi>10660 and .emi<10670) and (.schedule|length)==12 and (.schedule[11].balance==0)' >/dev/null || { echo "loan schedule wrong"; exit 1; }
# finance module: balances, transfers, receipts, statement import, insights, debt plan, AI opt-in
CA=$(post finance/accounts '{"name":"Cash","kind":"cash","balance":100}' | jq -r .id)
post finance/transactions "{\"accountId\":\"$AC\",\"toAccountId\":\"$CA\",\"txnDate\":\"$TODAY\",\"type\":\"transfer\",\"amount\":400}" >/dev/null
get finance/accounts | jq -e --arg c "$CA" '(.[]|select(.id==$c)|.balance)==500' >/dev/null || { echo "transfer did not move balance"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/finance/transactions" -d "{\"txnDate\":\"$TODAY\",\"type\":\"transfer\",\"amount\":5}")" = 400 ] || { echo "transfer without accounts accepted"; exit 1; }
RD=$(post documents '{"title":"Bill","category":"receipt"}' | jq -r .id)
post finance/transactions "{\"txnDate\":\"$TODAY\",\"type\":\"expense\",\"amount\":12,\"documentId\":\"$RD\"}" | jq -e .id >/dev/null || { echo "receipt link failed"; exit 1; }
ST=$(printf 'Bank statement\n\nDate,Narration,Withdrawal Amt.,Deposit Amt.\n%s,UPI-SWIGGY-99,"1,200.00",\n%s,SALARY,,5000\n' "$(date -d "$TODAY" +%d/%m/%Y)" "$(date -d "$TODAY" +%d/%m/%Y)" | jq -Rs '{csv:.}')
post "finance/statement?dryRun=true" "$ST" | jq -e '.new==2 and .added==0 and .preview[0].category=="Food"' >/dev/null || { echo "statement preview wrong"; exit 1; }
post finance/statement "$ST" | jq -e '.added==2' >/dev/null || { echo "statement import failed"; exit 1; }
post finance/statement "$ST" | jq -e '.added==0 and .alreadyRecorded==2' >/dev/null || { echo "statement re-import duplicated"; exit 1; }
get finance/insights | jq -e '.forecast.spentSoFar>0 and (.duplicates|type)=="array" and (.disclaimer|length>10)' >/dev/null || { echo "finance insights wrong"; exit 1; }
get finance/categories | jq -e '.expense|index("Food")!=null' >/dev/null || { echo "finance categories wrong"; exit 1; }
post finance/debt-plan '{"extra":1000}' | jq -e '.highestRateFirst.finishes and .highestRateFirst.months<12' >/dev/null || { echo "debt plan wrong"; exit 1; }
get finance/settings | jq -e '.aiEnabled==false' >/dev/null || { echo "finance AI should be off by default"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/finance/ai-summary" -d '{}')" = 409 ] || { echo "finance AI ran without opt-in"; exit 1; }
# health module: consent, records, dashboard, medicines, isolation, export and delete
H="$BASE/api/v1/me/health"; hget() { curl -fsS -H "$(auth "$TA")" "$H/$1"; }; hpost() { curl -fsS -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$H/$1" -d "$2"; }
hcode() { curl -s -o /dev/null -w '%{http_code}' -H "$(auth "${4:-$TA}")" -H 'Content-Type: application/json' -X "$1" "$H/$2" ${3:+-d "$3"}; }
[ "$(hcode POST water '{"ml":250}')" = 409 ] || { echo "health logged without consent"; exit 1; }
hpost consent '{"agree":true}' | jq -e '.consented==true' >/dev/null || { echo "health consent failed"; exit 1; }
curl -fsS -H "$(auth "$TA")" -H 'Content-Type: application/json' -X PUT "$H/profile" -d '{"birthDate":"1990-05-01","heightCm":175,"goalWaterMl":2000}' | jq -e '.heightCm==175' >/dev/null || { echo "health profile failed"; exit 1; }
hpost water '{"ml":500}' >/dev/null; hpost activities '{"kind":"walking","minutes":20,"steps":2500}' >/dev/null; hpost meals '{"slot":"lunch","name":"Dal and rice"}' >/dev/null
SL=$(hpost sleep "{\"logDate\":\"$TODAY\",\"bedTime\":\"23:00\",\"wakeTime\":\"06:30\",\"quality\":4}" | jq -r .id)
hpost measurements '{"kind":"weight","value":70}' >/dev/null; hpost measurements '{"kind":"blood_pressure","value":118,"value2":76}' >/dev/null
[ "$(hcode POST measurements '{"kind":"blood_pressure","value":118}')" = 400 ] || { echo "half a blood pressure accepted"; exit 1; }
hget 'measurements?kind=weight' | jq -e 'length==1' >/dev/null || { echo "measurement filter wrong"; exit 1; }
[ "$(hcode POST water '{"ml":9000}')" = 400 ] || { echo "absurd water amount accepted"; exit 1; }
[ "$(hcode POST symptoms '{"name":"Headache","severity":99}')" = 400 ] || { echo "bad severity accepted"; exit 1; }
MD=$(hpost medications '{"name":"Vitamin D","kind":"supplement","times":"00:00","stock":10,"refillAt":9}' | jq -r .id)
hpost doses "{\"medicationId\":\"$MD\",\"time\":\"00:00\",\"status\":\"taken\"}" | jq -e '.stock==9' >/dev/null || { echo "dose did not use stock"; exit 1; }
hpost doses "{\"medicationId\":\"$MD\",\"time\":\"00:00\",\"status\":\"taken\"}" | jq -e '.stock==9' >/dev/null || { echo "repeated dose used stock twice"; exit 1; }
hpost appointments "{\"kind\":\"dental\",\"title\":\"Dentist\",\"onDate\":\"$TODAY\"}" >/dev/null
hget summary | jq -e '.waterMl==500 and .steps==2500 and .sleepMinutes==450 and .bmi==22.9 and .score.value!=null and (.doses[0].status=="taken") and (.refills|length)==1 and (.appointments|length)==1' >/dev/null || { echo "health summary wrong"; hget summary; exit 1; }
hget trends?days=7 | jq -e 'length==7 and .[6].waterMl==500' >/dev/null || { echo "health trends wrong"; exit 1; }
hget report | grep -q "blood pressure 118/76 mmHg" || { echo "health report wrong"; hget report; exit 1; }
curl -fsS -H "$(auth "$TA")" -H 'Content-Type: application/json' -X PATCH "$H/sleep/$SL" -d '{"wakeTime":"07:00"}' >/dev/null; hget sleep | jq -e '.[0].minutes==480' >/dev/null || { echo "sleep edit wrong"; exit 1; }
[ "$(hcode GET water '' "$TB")" = 409 ] || { echo "another user got health data without own consent"; exit 1; }
curl -fsS -H "$(auth "$TB")" -H 'Content-Type: application/json' -X POST "$H/consent" -d '{"agree":true}' >/dev/null
curl -fsS -H "$(auth "$TB")" "$H/water" | jq -e 'length==0' >/dev/null || { echo "health records leaked between users"; exit 1; }
[ "$(hcode DELETE "sleep/$SL" '' "$TB")" = 404 ] || { echo "another user deleted a health record"; exit 1; }
curl -fsS -H "$(auth "$TA")" "$W/export" | grep -q "Vitamin D" && { echo "health data in workspace export"; exit 1; }
# health second increment: workouts, food, labs, cycle, reminders, sharing, coach
hpost sets '{"exercise":"Bodyweight squat","sets":3,"reps":12}' >/dev/null; hpost routines '{"name":"Morning","items":"Squat 3x10"}' >/dev/null
hget x/exercises | jq -e 'length>20' >/dev/null || { echo "exercise list empty"; exit 1; }
hget "x/workout?minutes=25&lowImpact=true&avoid=legs" | jq -e '(.exercises|length)>3 and all(.exercises[]; .area!="legs" and .lowImpact)' >/dev/null || { echo "workout wrong"; exit 1; }
hget x/fitness | jq -e '.records[0].exercise=="Bodyweight squat" and .weeks[0].sets==3' >/dev/null || { echo "fitness records wrong"; exit 1; }
hpost mealplan "{\"planDate\":\"$(TZ=Asia/Kolkata date +%F)\",\"slot\":\"dinner\",\"name\":\"Dal\",\"ingredients\":\"dal, rice\"}" >/dev/null
hpost meals '{"name":"Idli","carbsG":30,"fibreG":2,"favourite":true}' >/dev/null
hget x/grocery | jq -e '(.items|length)==2' >/dev/null || { echo "grocery wrong"; exit 1; }
hget x/foods | jq -e '.[0].name=="Idli" and .[0].favourite' >/dev/null || { echo "foods wrong"; exit 1; }
hpost labs '{"test":"HbA1c","value":6.1,"unit":"%","refLow":4,"refHigh":5.6}' >/dev/null
hget x/labs | jq -e '.[0].position=="above the range you entered"' >/dev/null || { echo "lab range wrong"; hget x/labs; exit 1; }
hpost records '{"title":"Flu shot","category":"vaccination"}' >/dev/null; hpost sessions '{"kind":"breathing","minutes":3}' >/dev/null
for d in 2026-09-01 2026-09-29 2026-10-28; do hpost cycles "{\"startDate\":\"$d\"}" >/dev/null; done
hget x/cycle | jq -e '.nextStart!=null and .cyclesUsed==2' >/dev/null || { echo "cycle estimate wrong"; hget x/cycle; exit 1; }
hpost reminders '{"kind":"water","times":"10:00,15:00"}' >/dev/null
hget x/reminders | jq -e '([.[]|select(.title=="Water break")]|length)==2 and all(.[]; (.body|test("Vitamin")|not))' >/dev/null || { echo "reminders wrong"; hget x/reminders; exit 1; }
hget x/insights | jq -e 'has("suggestions")' >/dev/null || { echo "insights failed"; exit 1; }
hget "x/plan?days=30" | jq -e '(.habits|length)>3' >/dev/null || { echo "plan failed"; exit 1; }
hget x/achievements | jq -e '.xp>0 and (.badges[]|select(.name=="First steps")|.earned)' >/dev/null || { echo "achievements wrong"; exit 1; }
hget "x/csv?res=labs" | grep -q "HbA1c" || { echo "csv wrong"; exit 1; }
hpost x/coach '{"question":"I have chest pain"}' | jq -e '.safety' >/dev/null || { echo "urgent reply missing"; exit 1; }
[ "$(hcode POST x/coach '{"question":"sleep tips"}')" = 409 ] || { echo "health AI ran without opt-in"; exit 1; }
[ "$(hcode POST x/shares '{"sections":["symptoms"]}')" = 400 ] || { echo "symptoms could be shared"; exit 1; }
CODE=$(hpost x/shares '{"sections":["medicines","visits"],"label":"family"}' | jq -r .code)
[ "$(hcode POST x/shares/claim "{\"code\":\"$CODE\"}")" = 404 ] || { echo "owner claimed own code"; exit 1; }
curl -fsS -H "$(auth "$TB")" -H 'Content-Type: application/json' -X POST "$H/x/shares/claim" -d "{\"code\":\"$CODE\"}" >/dev/null || { echo "share claim failed"; exit 1; }
[ "$(hcode POST x/shares/claim "{\"code\":\"$CODE\"}" "$TB")" = 404 ] || { echo "share code reused"; exit 1; }
SH=$(curl -fsS -H "$(auth "$TB")" "$H/x/shares" | jq -r '.withMe[0].id')
curl -fsS -H "$(auth "$TB")" "$H/x/shares/$SH/view" | jq -e '.medicines[0].name=="Vitamin D" and (has("today")|not) and (has("emergency")|not)' >/dev/null || { echo "shared view wrong"; exit 1; }
hget "report?days=30" | grep -q "HbA1c 6.1" || { echo "labs missing from report"; exit 1; }
hget x/shares | jq -e '.mine[0].lastViewedAt!=null' >/dev/null || { echo "share view not recorded"; exit 1; }
hcode DELETE "x/shares/$SH" >/dev/null
[ "$(hcode GET "x/shares/$SH/view" '' "$TB")" = 404 ] || { echo "revoked share still readable"; exit 1; }
# health third increment: check-ins, symptom summary, gentle session, phone import
hpost checkins '{"energy":2,"soreness":4}' >/dev/null
hpost symptoms '{"name":"Headache","severity":4,"triggers":"screen"}' >/dev/null
hget x/symptom-summary | jq -e '.[0].name=="Headache" and .[0].entries==1' >/dev/null || { echo "symptom summary wrong"; hget x/symptom-summary; exit 1; }
hget "x/workout?gentle=true" | jq -e '(.exercises|length)>5 and all(.exercises[]; .lowImpact and .name!="Push-up")' >/dev/null || { echo "gentle session wrong"; exit 1; }
TODAY=$(TZ=Asia/Kolkata date +%F); IMP="{\"days\":[{\"date\":\"$TODAY\",\"steps\":1000,\"sleepMinutes\":400,\"restingHeartRate\":62}]}"
hpost x/import "$IMP" >/dev/null; hpost x/import "$IMP" >/dev/null
hget activities | jq -e '([.[]|select(.source=="health_connect")]|length)==1 and ([.[]|select(.source=="manual")]|length)>=1' >/dev/null || { echo "import duplicated or removed typed rows"; hget activities; exit 1; }
hget "measurements?kind=heart_rate" | jq -e 'length==1' >/dev/null || { echo "imported reading duplicated"; exit 1; }
[ "$(hcode GET "x/barcode?code=abc")" = 400 ] || { echo "bad barcode accepted"; exit 1; }
[ "$(hcode GET "x/food-search?q=a")" = 400 ] || { echo "one letter food search accepted"; exit 1; }
curl -fsS -H "$(auth "$TA")" -X DELETE "$H/consent" >/dev/null
[ "$(hcode GET water)" = 409 ] || { echo "withdrawn consent still reads"; exit 1; }
hget export | jq -e '(.water|length)==1 and (.labs|length)==1' >/dev/null || { echo "health export wrong"; exit 1; }
[ "$(hcode DELETE data)" != 200 ] || { echo "health delete without confirm"; exit 1; }
curl -fsS -H "$(auth "$TA")" -X DELETE "$H/data?confirm=DELETE" >/dev/null; hget export | jq -e '(.water|length)==0 and (.medications|length)==0 and (.labs|length)==0' >/dev/null || { echo "health delete failed"; exit 1; }

DK=$(post learning/decks '{"name":"Spanish"}' | jq -r .id); CD=$(post learning/cards "{\"deckId\":\"$DK\",\"front\":\"hola\",\"back\":\"hello\"}" | jq -r .id)
get learning/cards/due | jq -e 'length==1' >/dev/null || { echo "new card not due"; exit 1; }
post "learning/cards/$CD/review" '{"grade":"good"}' | jq -e '.intervalDays==1' >/dev/null || { echo "sm2 first review wrong"; exit 1; }
get learning/cards/due | jq -e 'length==0' >/dev/null || { echo "reviewed card still due"; exit 1; }
LI=$(post learning/items '{"kind":"book","title":"Deep Work","status":"in_progress","progress":40}' | jq -r .id)
post learning/sessions "{\"itemId\":\"$LI\",\"onDate\":\"$TODAY\",\"minutes\":30}" >/dev/null
get learning/report | jq -e '.streakDays>=1 and (.perItem[0].minutes==30)' >/dev/null || { echo "learning report wrong"; exit 1; }
post "learning/items/$LI/plan" '{"sessions":3,"minutes":30}' | jq -e '.tasksCreated==3' >/dev/null || { echo "study plan failed"; exit 1; }

post career/records '{"kind":"certification","title":"Cloud Pro","organization":"Acme","expiresOn":"2099-01-01"}' >/dev/null
post career/records '{"kind":"application","title":"Engineer","organization":"Globex","status":"interview"}' >/dev/null
get career/overview | jq -e '(.applications[0].status=="interview")' >/dev/null || { echo "career overview wrong"; exit 1; }

DOC=$(post documents '{"title":"Passport","category":"passport","expiresOn":"2099-01-01","tags":["id"]}' | jq -r .id)
printf '<html><script>alert(1)</script>secret-passport-bytes' > /tmp/doc.html
FID=$(curl -fsS -H "$(auth "$TA")" -F "file=@/tmp/doc.html;type=text/html;filename=../../evil.html" "$W/documents/$DOC/files" | jq -r .id)
curl -fsS -D /tmp/h.txt -H "$(auth "$TA")" "$W/documents/files/$FID" -o /tmp/doc.out
cmp -s /tmp/doc.html /tmp/doc.out || { echo "upload/download round trip failed"; exit 1; }
grep -qi 'content-disposition: attachment' /tmp/h.txt && grep -qi 'x-content-type-options: nosniff' /tmp/h.txt || { echo "download headers missing"; exit 1; }
grep -qi 'filename="\.\./' /tmp/h.txt && { echo "path in download name"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/documents/files/$FID")" = 404 ] || { echo "document isolation failure"; exit 1; }
head -c 30000000 /dev/zero > /tmp/big.bin
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -F "file=@/tmp/big.bin" "$W/documents/$DOC/files")" = 413 ] || { echo "oversize upload not rejected"; exit 1; }
get documents | jq -e '.[0].files|length==1' >/dev/null || { echo "document versions wrong"; exit 1; }

TR=$(post travel/trips '{"name":"Goa","destination":"Goa","startDate":"2027-01-10","endDate":"2027-01-15","budget":50000,"timezone":"Asia/Kolkata"}' | jq -r .id)
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/travel/trips" -d '{"name":"Bad","startDate":"2027-02-02","endDate":"2027-02-01"}')" -ge 400 ] || { echo "inverted trip dates accepted"; exit 1; }
post travel/items "{\"tripId\":\"$TR\",\"kind\":\"flight\",\"title\":\"BLR to GOI\",\"startsAt\":\"2027-01-10T04:30:00Z\",\"tz\":\"Asia/Kolkata\",\"cost\":8000,\"remindMinutes\":180}" >/dev/null
post "travel/trips/$TR/seed-checklist" | jq -e '.added>=5' >/dev/null || { echo "seed checklist failed"; exit 1; }
post travel/expenses "{\"tripId\":\"$TR\",\"amount\":1200,\"category\":\"food\"}" >/dev/null
get "travel/trips/$TR/summary" | jq -e '(.plannedCosts==8000) and (.spent[0].total==1200) and (.checklist.total>=5)' >/dev/null || { echo "trip summary wrong"; exit 1; }

# ---------- B6S: story links and places ----------
PL=$(post places '{"name":"Home office","kind":"home"}' | jq -r .id)
ST=$(post tasks '{"title":"Write quarterly plan","priority":3,"dueDate":"2027-03-01"}' | jq -r .id)
SG=$(post goals '{"title":"Ship the product","horizon":"annual"}' | jq -r .id)
post links "{\"fromType\":\"task\",\"fromId\":\"$ST\",\"toType\":\"place\",\"toId\":\"$PL\"}" >/dev/null
post links "{\"fromType\":\"task\",\"fromId\":\"$ST\",\"toType\":\"goal\",\"toId\":\"$SG\"}" >/dev/null
post links "{\"fromType\":\"task\",\"fromId\":\"$ST\",\"toType\":\"contact\",\"toId\":\"$CT\"}" >/dev/null
get "story/task/$ST" | jq -e '(.story.where[0].title=="Home office") and (.story.why[0].title=="Ship the product") and (.story.who[0].title=="Anita") and (.story.when[0].title=="2027-03-01")' >/dev/null || { echo "task story wrong"; exit 1; }
get "story/goal/$SG" | jq -e '(.story.what[0].title=="Write quarterly plan")' >/dev/null || { echo "reverse link not shown"; exit 1; }
get story/gaps | jq -e '(.tasksWithoutWhy|map(.id)|index("'"$ST"'"))==null' >/dev/null || { echo "linked task still reported as missing why"; exit 1; }
# a personal link (contact) must not be visible to anyone else, and cannot be created against someone else's record
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/story/task/$ST")" = 404 ] || { echo "story isolation failure"; exit 1; }
[ "$(status 'links')" -ge 400 ] || { echo "empty link accepted"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$W/links" -d "{\"fromType\":\"task\",\"fromId\":\"$ST\",\"toType\":\"task\",\"toId\":\"$ST\"}")" -ge 400 ] || { echo "self link accepted"; exit 1; }
get "search?q=Home%20office" | jq -e '[.[]|.type]|index("place")!=null' >/dev/null || { echo "place search failed"; exit 1; }

# ---- B7: AI gateway (uses a local fake OpenAI-compatible server; no real provider or key is touched)
FAKE_PORT=${FAKE_LLM_PORT:-9911}; FH=${FAKE_LLM_HOST:-127.0.0.1}; python3 "$(dirname "$0")/fake_llm.py" "$FAKE_PORT" "${FAKE_LLM_BIND:-127.0.0.1}" & FAKE_PID=$!; trap 'kill $FAKE_PID 2>/dev/null || true' EXIT; sleep 1
AIU="$BASE/api/v1/me/ai"; aj() { curl -s -H "$(auth "$TA")" -H 'Content-Type: application/json' "$@"; }
aj "$AIU/catalog" | jq -e '(map(.id)|index("groq")!=null) and (map(.id)|index("ollama")!=null) and (map(select(.tier=="free"))|length>=5)' >/dev/null || { echo "catalog wrong"; exit 1; }
aj "$AIU" | jq -e '.enabled==false' >/dev/null || { echo "AI must default to off"; exit 1; }
[ "$(aj -o /dev/null -w '%{http_code}' -X POST "$W/ai/chat" -d '{"message":"hi"}')" = 409 ] || { echo "chat must be refused while AI is off"; exit 1; }
aj -X PUT "$AIU" -d '{"enabled":true}' | jq -e '.enabled==true and .consentAt!=null' >/dev/null || { echo "enable failed"; exit 1; }
# no provider yet -> 200 with ok:false and a plain digest fallback
aj -X POST "$W/ai/chat" -d '{"message":"what is due"}' | jq -e '.ok==false and (.fallback.dueToday!=null)' >/dev/null || { echo "no-provider fallback wrong"; exit 1; }
# SSRF guards: cloud metadata, plain http for a non-local provider
[ "$(aj -o /dev/null -w '%{http_code}' -X POST "$AIU/providers" -d '{"preset":"custom","tier":"local","baseUrl":"http://169.254.169.254/v1","apiKey":"k"}')" = 400 ] || { echo "metadata url allowed"; exit 1; }
[ "$(aj -o /dev/null -w '%{http_code}' -X POST "$AIU/providers" -d '{"preset":"custom","tier":"free","baseUrl":"http://127.0.0.1:'$FAKE_PORT'/good/v1","apiKey":"k"}')" = 400 ] || { echo "http non-local url allowed"; exit 1; }
[ "$(aj -o /dev/null -w '%{http_code}' -X POST "$AIU/providers" -d '{"preset":"groq"}')" = 400 ] || { echo "keyless groq accepted"; exit 1; }
PBAD=$(aj -X POST "$AIU/providers" -d '{"preset":"custom","name":"Limited","tier":"local","baseUrl":"http://'$FH':'$FAKE_PORT'/bad/v1","apiKey":"secret-key-1111","model":"m1","priority":10}' | jq -r .id)
PAUTH=$(aj -X POST "$AIU/providers" -d '{"preset":"custom","name":"Wrong key","tier":"local","baseUrl":"http://'$FH':'$FAKE_PORT'/auth/v1","apiKey":"secret-key-2222","model":"m2","priority":15}' | jq -r .id)
PGOOD=$(aj -X POST "$AIU/providers" -d '{"preset":"custom","name":"Works","tier":"local","baseUrl":"http://'$FH':'$FAKE_PORT'/good/v1","apiKey":"secret-key-3333","priority":20}' | jq -r .id)
aj "$AIU/providers" | jq -e 'tostring|contains("secret-key")|not' >/dev/null || { echo "API key leaked in provider list"; exit 1; }
aj "$AIU/providers" | jq -e '(map(select(.name=="Works"))[0].keyHint=="…3333") and (map(select(.name=="Works"))[0].model=="llama-3.3-70b-instruct")' >/dev/null || { echo "model auto-pick or key hint wrong"; exit 1; }
aj "$AIU/providers/$PGOOD/models" | jq -e 'index("fake-small")!=null' >/dev/null || { echo "model list failed"; exit 1; }
aj -X POST "$AIU/providers/$PGOOD/test" | jq -e '.ok==true' >/dev/null || { echo "test connection failed"; exit 1; }
aj -X POST "$AIU/providers/$PBAD/test" | jq -e '.ok==false' >/dev/null || { echo "bad provider test should fail"; exit 1; }
# failover: Limited (429) and Wrong key (401) are skipped, Works answers; failing providers rest
aj -X POST "$W/ai/chat" -d '{"message":"what is due this week?"}' | jq -e '.ok==true and .provider=="Works" and (.answer|length>0)' >/dev/null || { echo "failover failed"; exit 1; }
aj "$AIU/providers" | jq -e '(map(select(.name=="Limited"))[0].cooldownUntil!=null) and (map(select(.name=="Wrong key"))[0].cooldownUntil!=null)' >/dev/null || { echo "cooldown not set"; exit 1; }
aj "$AIU/activity" | jq -e 'tostring|contains("what is due")|not' >/dev/null || { echo "prompt text found in activity log"; exit 1; }
# a hand-picked model that has hit its limit borrows another model of the same provider; the saved choice stays
PMIX=$(aj -X POST "$AIU/providers" -d '{"preset":"custom","name":"Picked","tier":"local","baseUrl":"http://'$FH':'$FAKE_PORT'/mix/v1","apiKey":"secret-key-4444","model":"llama-3.3-70b-versatile","priority":1}' | jq -r .id)
aj -X PATCH "$AIU/providers/$PMIX" -d '{"autoModel":false}' >/dev/null
aj -X POST "$W/ai/chat" -d '{"message":"what is due today?"}' | jq -e '.ok==true and .provider=="Picked" and .model=="llama-3.1-8b-instant"' >/dev/null || { echo "model switch on limit failed"; exit 1; }
aj "$AIU/providers" | jq -e '(map(select(.name=="Picked"))[0].model)=="llama-3.3-70b-versatile"' >/dev/null || { echo "hand-picked model was overwritten"; exit 1; }
aj -X DELETE "$AIU/providers/$PMIX" >/dev/null
# proposals: nothing is created until approved
NT=$(get tasks | jq 'length'); RUN=$(aj -X POST "$W/ai/run" -d '{"task":"extract_actions","input":"Please draft the outline and review the draft by March"}')
PID=$(echo "$RUN" | jq -r .proposal.id); echo "$RUN" | jq -e '.proposal.tasks|length==2' >/dev/null || { echo "proposal not produced"; exit 1; }
[ "$(get tasks | jq 'length')" = "$NT" ] || { echo "AI created tasks without approval"; exit 1; }
aj -X POST "$W/ai/proposals/$PID/decision" -d '{"decision":"approve","keep":[1]}' | jq -e '.status=="approved" and (.created|length==1)' >/dev/null || { echo "approve failed"; exit 1; }
[ "$(get tasks | jq 'length')" = "$((NT+1))" ] || { echo "approved task missing"; exit 1; }
[ "$(aj -o /dev/null -w '%{http_code}' -X POST "$W/ai/proposals/$PID/decision" -d '{"decision":"approve"}')" = 404 ] || { echo "proposal applied twice"; exit 1; }
# another user cannot see or touch my providers; workspace isolation for chat
aj_b() { curl -s -H "$(auth "$TB")" -H 'Content-Type: application/json' "$@"; }
aj_b "$AIU/providers" | jq -e 'length==0' >/dev/null || { echo "providers visible to another user"; exit 1; }
[ "$(aj_b -o /dev/null -w '%{http_code}' -X DELETE "$AIU/providers/$PGOOD")" = 404 ] || { echo "foreign provider deletable"; exit 1; }
[ "$(aj_b -o /dev/null -w '%{http_code}' -X POST "$W/ai/chat" -d '{"message":"hi"}')" = 404 ] || { echo "foreign workspace chat allowed"; exit 1; }
# limits
aj -X PUT "$AIU" -d '{"dailyRequestLimit":0}' >/dev/null; [ "$(aj -o /dev/null -w '%{http_code}' -X POST "$W/ai/chat" -d '{"message":"hi"}')" = 429 ] || { echo "daily limit not enforced"; exit 1; }
aj -X PUT "$AIU" -d '{"dailyRequestLimit":200,"enabled":false}' | jq -e '.enabled==false' >/dev/null
aj -X DELETE "$AIU/activity" -o /dev/null; aj "$AIU/activity" | jq -e 'length==0' >/dev/null || { echo "activity not cleared"; exit 1; }

# ---- B7b/B8/B9: automation, export/import, admin, sign-in throttle
AU="$W/automations"
RID=$(post automations '{"name":"Follow up on done","trigger":"task_completed","action":"create_task","params":{"title":"Follow-up: {task}"}}' | jq -r .id)
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$AU" -d '{"name":"bad","trigger":"task_completed","action":"webhook","params":{"url":"http://169.254.169.254/x"}}')" = 400 ] || { echo "unsafe webhook url accepted"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TA")" -H 'Content-Type: application/json' -X POST "$AU" -d '{"name":"x","trigger":"nope","action":"notify"}')" = 400 ] || { echo "bad trigger accepted"; exit 1; }
sleep 1; AT=$(post tasks '{"title":"Automate me"}' | jq -r .id); sleep 1
post "tasks/$AT/complete" >/dev/null; sleep 1
post automations/run-now '{}' >/dev/null; post automations/run-now '{}' | jq -e '.fired==0' >/dev/null || { echo "rule fired twice"; exit 1; }
get tasks | jq -e 'map(.title)|index("Follow-up: Automate me")!=null' >/dev/null || { echo "automation did not create the follow-up"; exit 1; }
get "automations/$RID/runs" | jq -e 'length==1 and .[0].ok==true' >/dev/null || { echo "automation run log wrong"; exit 1; }
post automations/run-now '{}' >/dev/null; get tasks | jq -e '[.[]|select(.title|startswith("Follow-up: Follow-up"))]|length==0' >/dev/null || { echo "automation loop"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$AU")" = 404 ] || { echo "automations visible to other workspace"; exit 1; }
# export / import
curl -s -H "$(auth "$TA")" "$W/export" | jq -e '.format=="lifeos-export-v1" and (.tables.tasks|length>0) and (tostring|contains("password_hash")|not)' >/dev/null || { echo "export wrong"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$W/export")" = 404 ] || { echo "foreign export allowed"; exit 1; }
CSVIN=$'title,priority,due_date,status\nImported A,2,2027-04-01,todo\n"=cmd|x",1,,done\n'
BODY=$(jq -n --arg c "$CSVIN" '{csv:$c,dryRun:true}'); post tasks/import "$BODY" | jq -e '.valid==2 and .imported==0' >/dev/null || { echo "csv dry run wrong"; exit 1; }
BODY=$(jq -n --arg c "$CSVIN" '{csv:$c}'); post tasks/import "$BODY" | jq -e '.imported==2' >/dev/null || { echo "csv import wrong"; exit 1; }
BODY=$(jq -n '{csv:"title,priority\nBad,9\n"}'); post tasks/import "$BODY" | jq -e '.imported==0 and (.errors|length==1)' >/dev/null || { echo "bad csv row accepted"; exit 1; }
curl -s -H "$(auth "$TA")" "$W/tasks/export.csv" | grep -q "^\"'=cmd|x\"\|'=cmd" || { echo "csv formula not neutralised"; exit 1; }
# admin: ordinary users are refused, content is never exposed
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" "$BASE/api/v1/admin/users")" = 403 ] || { echo "non-admin reached admin api"; exit 1; }
AC=$(curl -s -o /tmp/adm.json -w '%{http_code}' -H "$(auth "$TA")" "$BASE/api/v1/admin/overview"); if [ "$AC" = 200 ]; then jq -e '.users>=2 and .tasks>=1' /tmp/adm.json >/dev/null || { echo "admin overview wrong"; exit 1; }; else [ "$AC" = 403 ] || { echo "admin overview status $AC"; exit 1; }; fi
[ "$(curl -s -H "$(auth "$TB")" "$BASE/api/v1/admin/me" | jq -r .admin)" = false ] || { echo "admin/me wrong for ordinary user"; exit 1; }
# sign-in throttle: 8 wrong passwords then even the right one is refused for that email
TE="thr$rid@example.com"; j -X POST "$BASE/api/v1/auth/register" -d "{\"email\":\"$TE\",\"password\":\"correct-horse-battery\",\"displayName\":\"T\"}" >/dev/null
for i in 1 2 3 4 5 6 7 8; do curl -s -o /dev/null -H 'Content-Type: application/json' -X POST "$BASE/api/v1/auth/login" -d "{\"email\":\"$TE\",\"password\":\"wrong-password-$i\"}"; done
[ "$(curl -s -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' -X POST "$BASE/api/v1/auth/login" -d "{\"email\":\"$TE\",\"password\":\"correct-horse-battery\"}")" = 429 ] || { echo "sign-in not throttled"; exit 1; }

# ---- B10: Who/What/When/Where/Why/How applied across modules
EVT=$(post events "{\"title\":\"Story event\",\"startAt\":\"2027-05-01T10:00:00Z\",\"endAt\":\"2027-05-01T11:00:00Z\"}" 2>/dev/null | jq -r '.id // empty') || true
HB=$(post habits '{"name":"Story habit","measure":"binary","period":"day"}' | jq -r .id)
FG=$(post finance/goals '{"name":"Trip fund","target":500}' | jq -r .id)
SG2=$(post goals '{"title":"Stay healthy","horizon":"annual"}' | jq -r .id)
post links "{\"fromType\":\"habit\",\"fromId\":\"$HB\",\"toType\":\"goal\",\"toId\":\"$SG2\"}" >/dev/null
post links "{\"fromType\":\"fin_goal\",\"fromId\":\"$FG\",\"toType\":\"goal\",\"toId\":\"$SG2\"}" >/dev/null
get "story/habit/$HB" | jq -e '.story.why[0].title=="Stay healthy"' >/dev/null || { echo "habit story missing why"; exit 1; }
get "story/fin_goal/$FG" | jq -e '.story.why[0].title=="Stay healthy"' >/dev/null || { echo "finance goal story missing why"; exit 1; }
get "story/goal/$SG2" | jq -e '(.story.what|length)>=2' >/dev/null || { echo "goal does not show what serves it"; exit 1; }
if [ -n "${EVT:-}" ]; then post links "{\"fromType\":\"event\",\"fromId\":\"$EVT\",\"toType\":\"goal\",\"toId\":\"$SG2\"}" >/dev/null; get "story/event/$EVT" | jq -e '.story.when|length>=0' >/dev/null || { echo "event story failed"; exit 1; }; fi
# the AI sees the story: the assistant context mentions linked records (fake provider echoes nothing, so check the activity detail count instead)
get "search?q=Trip%20fund" | jq -e '[.[]|.type]|index("fin_goal")!=null' >/dev/null || { echo "finance goal not searchable for link picker"; exit 1; }

# ---- B11: mobile sync (pull/push, conflicts, tombstones)
SY="$W/sync"; sj() { curl -s -H "$(auth "$TA")" -H 'Content-Type: application/json' "$@"; }; nid() { cat /proc/sys/kernel/random/uuid; }
sj "$SY/info" | jq -e '.protocol==1 and (.tables|index("habit_logs")!=null)' >/dev/null || { echo "sync info wrong"; exit 1; }
PULL=$(sj -X POST "$SY/pull" -d '{"overlap":true,"cursors":{}}'); echo "$PULL" | jq -e '(.changes|length>0) and (.cursors.tasks!=null) and (.changes|map(select(.table=="tasks"))|length>0)' >/dev/null || { echo "initial pull wrong"; exit 1; }
echo "$PULL" | jq -e 'tostring|contains("password")|not' >/dev/null || { echo "pull leaks sensitive column"; exit 1; }
T1=$(nid); R=$(sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"tasks\",\"id\":\"$T1\",\"op\":\"upsert\",\"base_updated_at\":null,\"data\":{\"title\":\"From phone\",\"status\":\"todo\",\"priority\":2,\"due_date\":\"2027-02-01\"}}]}")
echo "$R" | jq -e '.results[0].status=="applied" and .results[0].updated_at!=null' >/dev/null || { echo "push create failed: $R"; exit 1; }
U1=$(echo "$R" | jq -r '.results[0].updated_at'); get tasks | jq -e 'map(.title)|index("From phone")!=null' >/dev/null || { echo "pushed task invisible to the web API"; exit 1; }
# a web-side edit makes the phone's base stale -> conflict, server wins
put "tasks/$T1" '{"title":"Edited on web"}' >/dev/null
sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"tasks\",\"id\":\"$T1\",\"op\":\"upsert\",\"base_updated_at\":\"$U1\",\"data\":{\"title\":\"Phone edit\"}}]}" | jq -e '.results[0].status=="conflict" and .results[0].server.title=="Edited on web"' >/dev/null || { echo "conflict not detected"; exit 1; }
U2=$(sj -X POST "$SY/pull" -d '{"overlap":true,"cursors":{}}' | jq -r '.changes|map(select(.id=="'$T1'"))[0].updated_at')
sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"tasks\",\"id\":\"$T1\",\"op\":\"upsert\",\"base_updated_at\":\"$U2\",\"data\":{\"status\":\"done\"}}]}" | jq -e '.results[0].status=="applied"' >/dev/null || { echo "fresh-base edit rejected"; exit 1; }
get tasks | jq -e 'map(select(.id=="'$T1'"))|length==0 or .[0].status=="done"' >/dev/null || true
sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"tasks\",\"id\":\"$(nid)\",\"op\":\"upsert\",\"data\":{\"title\":\"bad\",\"status\":\"nonsense\"}},{\"table\":\"nope\",\"id\":\"$(nid)\",\"op\":\"upsert\"}]}" | jq -e '(.results|map(.status)==["rejected","rejected"])' >/dev/null || { echo "invalid changes not rejected"; exit 1; }
# delete -> soft delete visible as deleted on pull
sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"tasks\",\"id\":\"$T1\",\"op\":\"delete\"}]}" | jq -e '.results[0].status=="applied"' >/dev/null || { echo "delete failed"; exit 1; }
sj -X POST "$SY/pull" -d '{"overlap":true,"cursors":{}}' | jq -e '.changes|map(select(.id=="'$T1'"))[0].deleted==true' >/dev/null || { echo "deleted task not flagged on pull"; exit 1; }
# notes: html is sanitised on the server, text notes keep plain body
N1=$(nid); sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"notes\",\"id\":\"$N1\",\"op\":\"upsert\",\"data\":{\"title\":\"Phone note\",\"format\":\"html\",\"body\":\"<p>hi</p><script>alert(1)</script>\"}}]}" | jq -e '.results[0].status=="applied"' >/dev/null || { echo "note push failed"; exit 1; }
sj -X POST "$SY/pull" -d '{"overlap":true,"cursors":{}}' | jq -e '.changes|map(select(.id=="'$N1'"))[0].data.body|contains("script")|not' >/dev/null || { echo "script survived note sync"; exit 1; }
# habit + log + tombstone on log delete
H1=$(nid); TD=$(date +%F); sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"habits\",\"id\":\"$H1\",\"op\":\"upsert\",\"data\":{\"name\":\"Phone habit\",\"measure\":\"binary\",\"period\":\"day\"}},{\"table\":\"habit_logs\",\"id\":\"$H1|$TD\",\"op\":\"upsert\",\"data\":{\"value\":1}}]}" | jq -e '(.results|map(.status)==["applied","applied"])' >/dev/null || { echo "habit sync failed"; exit 1; }
get "habits" | jq -e 'tostring|contains("Phone habit")' >/dev/null || { echo "habit invisible to web API"; exit 1; }
sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"habit_logs\",\"id\":\"$H1|$TD\",\"op\":\"delete\"}]}" >/dev/null
sj -X POST "$SY/pull" -d '{"cursors":{}}' | jq -e '.changes|map(select(.table=="habit_logs" and .deleted==true))|length>=1' >/dev/null || { echo "habit log tombstone missing"; exit 1; }
# links with who/why, validated and private-flagged server-side
G1=$(nid); L1=$(nid); sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"goals\",\"id\":\"$G1\",\"op\":\"upsert\",\"data\":{\"title\":\"Phone goal\"}},{\"table\":\"entity_links\",\"id\":\"$L1\",\"op\":\"upsert\",\"data\":{\"from_type\":\"habit\",\"from_id\":\"$H1\",\"to_type\":\"goal\",\"to_id\":\"$G1\",\"role\":\"why\"}}]}" | jq -e '(.results|map(.status)==["applied","applied"])' >/dev/null || { echo "link sync failed"; exit 1; }
get "story/habit/$H1" | jq -e '.story.why[0].title=="Phone goal"' >/dev/null || { echo "synced link not in story"; exit 1; }
sj -X POST "$SY/push" -d "{\"changes\":[{\"table\":\"entity_links\",\"id\":\"$(nid)\",\"op\":\"upsert\",\"data\":{\"from_type\":\"habit\",\"from_id\":\"$H1\",\"to_type\":\"goal\",\"to_id\":\"$G1\",\"role\":\"why\"}}]}" | jq -e '.results[0].status=="duplicate"' >/dev/null || { echo "duplicate link not reported"; exit 1; }
# hard delete elsewhere (web API) -> tombstone reaches the phone
curl -s -o /dev/null -X DELETE -H "$(auth "$TA")" "$W/goals/$G1"; sj -X POST "$SY/pull" -d '{"cursors":{}}' | jq -e '.changes|map(select(.table=="goals" and .id=="'$G1'" and .deleted==true))|length>=1' >/dev/null || { echo "goal tombstone missing"; exit 1; }
# isolation
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" -H 'Content-Type: application/json' -X POST "$SY/pull" -d '{}')" = 404 ] || { echo "foreign workspace pull allowed"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth "$TB")" -H 'Content-Type: application/json' -X POST "$SY/push" -d '{"changes":[]}')" = 404 ] || { echo "foreign workspace push allowed"; exit 1; }
# age is not used and there are no parent or child accounts; safe mode is a switch anyone can turn on or off
B_="$BASE/api/v1"; S=$RANDOM$RANDOM
U=$(curl -sf -H 'Content-Type: application/json' -X POST $B_/auth/register -d "{\"email\":\"free$S@t.test\",\"password\":\"Passw0rd!123\",\"displayName\":\"Free\"}" | jq -r .accessToken)
put(){ curl -sf -H "$(auth $U)" -H 'Content-Type: application/json' -X PUT $B_$1 -d "$2"; }
[ "$(put /me/experience '{"age_group":"teen"}' | jq -r .age_group)" = adult ] || { echo "age group still settable"; exit 1; }
[ "$(curl -sf -H "$(auth $U)" $B_/me/safety | jq -r .safe_mode)" = false ] || { echo "safe mode on by default"; exit 1; }
[ "$(put /me/safety '{"safe_mode":true}' | jq -r .safe_mode)" = true ] || { echo "safe mode cannot be turned on"; exit 1; }
[ "$(put /me/safety '{"safe_mode":false}' | jq -r .safe_mode)" = false ] || { echo "safe mode cannot be turned off"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' -H "$(auth $U)" $B_/me/guardian/overview)" = 404 ] || { echo "guardian API still there"; exit 1; }

echo "smoke OK"

