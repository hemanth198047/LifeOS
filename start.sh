#!/usr/bin/env bash
# Start Livoriyo (db + backend + web). Linux/macOS/WSL/Git Bash.
exec "$(dirname "${BASH_SOURCE[0]}")/livoriyo" up "$@"
