#!/usr/bin/env bash
# tools/manual-generator/render-manual.sh — render the manual and KB files from the captured manifests.
#   ./tools/manual-generator/render-manual.sh                   # locale and layout from manual.env
#   MANUAL_LOCALE=es_ES ./tools/manual-generator/render-manual.sh
# render-manual.mjs reads its layout from the environment (MANUAL_SETUP_SLUGS, PLUGIN_NAME, GLPI_VERSION, ...).
# Run without manual.env it falls back to defaults without an error: Setup chapters land under Usage, the
# title is lowercased and the GLPI version reads 11.0. So load manual.env here, as the other scripts do.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
[[ -f tools/manual-generator/manual.env ]] && { set -a; source tools/manual-generator/manual.env; set +a; }
node tools/manual-generator/render-manual.mjs "$@"
