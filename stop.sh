#!/usr/bin/env bash
# Stop Livoriyo (data is kept).
exec "$(dirname "${BASH_SOURCE[0]}")/livoriyo" down "$@"
