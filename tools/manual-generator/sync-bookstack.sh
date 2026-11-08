#!/usr/bin/env bash
# tools/manual-generator/sync-bookstack.sh — push a generated manual into BookStack.
#   ./tools/manual-generator/sync-bookstack.sh                  # plugin/locale/folder from manual.env
#   ./tools/manual-generator/sync-bookstack.sh --locale es_ES   # another locale (--manual-dir to override the folder)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
set -a
source tools/manual-generator/manual.env
set +a
node tools/manual-generator/sync-bookstack.mjs "$@"
