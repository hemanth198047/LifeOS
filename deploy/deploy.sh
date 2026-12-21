#!/usr/bin/env bash
# Update a Livoriyo server to the latest code on main and restart it. Safe to run by hand or from the GitHub deploy workflow.
#   cd /opt/Livoriyo && bash deploy/deploy.sh
# Everything is inside main() so that "git pull" replacing this very file cannot confuse a running script.
set -euo pipefail

main() {
  cd "$(dirname "${BASH_SOURCE[0]}")/.."
  exec 9>"/tmp/livoriyo-deploy-$(id -u).lock"
  flock -n 9 || { echo "Another deploy is already running. Try again in a few minutes."; exit 1; }

  echo "== $(date -u +%FT%TZ) deploy started on $(hostname)"
  before=$(git rev-parse --short HEAD)
  git fetch --quiet origin main
  git merge --ff-only origin/main || { echo "ERROR: this server has local changes that stop a clean update. Run: git status"; exit 1; }
  after=$(git rev-parse --short HEAD)
  echo "== code: $before -> $after"

  # One build at a time and low priority: a small VPS stays responsive while Java and the website compile.
  export COMPOSE_PARALLEL_LIMIT=1
  nice -n 10 docker compose build
  docker compose up -d --remove-orphans

  port=$(grep -E '^WEB_PORT=' .env 2>/dev/null | tail -1 | cut -d= -f2 || true); port=${port:-8088}
  echo "== waiting for http://127.0.0.1:$port/api/v1/system/info"
  for i in $(seq 1 60); do
    if curl -fsS "http://127.0.0.1:$port/api/v1/system/info" >/dev/null 2>&1; then
      echo "== healthy after $((i * 3))s. Deployed $after."
      docker image prune -f >/dev/null 2>&1 || true
      return 0
    fi
    sleep 3
  done
  echo "ERROR: Livoriyo did not become healthy within 3 minutes. Last backend log lines:"
  docker compose logs --tail=40 backend || true
  exit 1
}

main "$@"
exit $?
