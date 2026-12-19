#!/usr/bin/env bash
# Stop LifeOS (data is kept).
exec "$(dirname "${BASH_SOURCE[0]}")/lifeos" down "$@"
