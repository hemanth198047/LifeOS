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
echo "smoke OK"
