#!/usr/bin/env bash
# macOS / Linux / Git Bash:  ./scripts/release-mobile.sh [--ota] [--skip-build] [--install]
cd "$(dirname "$0")/.." && exec node scripts/release-mobile.mjs "$@"
