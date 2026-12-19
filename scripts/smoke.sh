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
echo "smoke OK"
