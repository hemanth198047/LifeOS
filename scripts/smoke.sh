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
echo "smoke OK"
