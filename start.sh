#!/usr/bin/env bash
# Start LifeOS (db + backend + web). Linux/macOS/WSL/Git Bash.
exec "$(dirname "${BASH_SOURCE[0]}")/lifeos" up "$@"
