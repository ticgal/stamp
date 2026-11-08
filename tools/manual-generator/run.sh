#!/usr/bin/env bash
# tools/manual-generator/run.sh — capture screenshots in a version-matched Playwright container.
#
#   ./tools/manual-generator/run.sh                        # en_GB against http://glpi
#   MANUAL_LOCALE=es_ES ./tools/manual-generator/run.sh
#   GLPI_NETWORK=domainmanager_default ./tools/manual-generator/run.sh --headed
#
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# Trap 9: source manual.env FIRST. Every var below has an inline default so this script also
# runs without it — which is exactly how a missing `source` here goes unnoticed: it silently
# falls back to glpi_default/http://glpi instead of erroring, and every symptom that follows
# (login failures, session weirdness) looks like a GLPI bug instead of "wrong stack".
# set -a exports every value, so render-manual.mjs (a child process) sees MANUAL_SETUP_SLUGS,
# PLUGIN_NAME, MANUAL_HERO, ... — a plain `source` leaves them shell-local and the render
# silently falls back to defaults (e.g. Setup chapters landing under Usage).
[[ -f tools/manual-generator/manual.env ]] && { set -a; source tools/manual-generator/manual.env; set +a; }

MANUAL_LOCALE="${MANUAL_LOCALE:-en_GB}"
BASE_URL="${BASE_URL:-http://glpi}"
GLPI_NETWORK="${GLPI_NETWORK:-glpi_default}"
TZ="${TZ:-Europe/Madrid}"
ENGINE="${ENGINE:-podman}"

# The image tag must match @playwright/test exactly, or Chromium won't be found — and the
# error message reads like a missing install, which sends you looking in the wrong place.
# package.json may live at the repo root (this skill's default) or in tools/manual-generator/.
# Playwright must run from the directory that owns node_modules: running npx from elsewhere
# loads a second copy of @playwright/test and every spec fails with "did not expect
# test.describe.configure() to be called here" / "No tests found".
if [[ -f tools/manual-generator/node_modules/@playwright/test/package.json ]]; then
  PW_DIR=tools/manual-generator
  PW_CONFIG=playwright.config.ts
elif [[ -f node_modules/@playwright/test/package.json ]]; then
  PW_DIR=.
  PW_CONFIG=tools/manual-generator/playwright.config.ts
else
  echo "run 'npm ci' first, in the directory holding package.json (need @playwright/test to derive the image tag)" >&2
  exit 1
fi
PW_VERSION="$(node -p "require('./${PW_DIR}/node_modules/@playwright/test/package.json').version")"
IMAGE="mcr.microsoft.com/playwright:v${PW_VERSION}-noble"

# Restore the golden fixture so the run starts from known state. Do this outside the
# container: a failed capture must still leave the DB clean for the next attempt.
if [[ -x tools/manual-generator/fixtures/restore.sh ]]; then
  echo "==> restoring golden fixture"
  tools/manual-generator/fixtures/restore.sh
else
  echo "!!  tools/manual-generator/fixtures/restore.sh missing — screenshots will not be reproducible" >&2
fi

# Trap 28: list the plugin's surfaces for exposure.probe.spec.ts, fresh from the code.
if [[ -n "${MANUAL_PROFILES:-}" && -f tools/manual-generator/exposure-candidates.mjs ]]; then
  node tools/manual-generator/exposure-candidates.mjs
fi

NET_ARGS=(--network "${GLPI_NETWORK}")
if [[ "${BASE_URL}" == *"host.containers.internal"* ]]; then
  NET_ARGS=(--add-host=host.containers.internal:host-gateway)
elif [[ "${BASE_URL}" == *"localhost"* || "${BASE_URL}" == *"127.0.0.1"* ]]; then
  NET_ARGS=(--network=host)
fi

echo "==> capturing ${MANUAL_LOCALE} from ${BASE_URL} using ${IMAGE}"
# -it only when attached to a terminal: with -it under a non-interactive invocation (CI, an
# agent, a pipe) the first login reproducibly failed on GLPI 11.0.8 with "Incorrect username
# or password" for correct credentials.
TTY_ARGS=()
[[ -t 0 && -t 1 ]] && TTY_ARGS=(-it)
"${ENGINE}" run --rm "${TTY_ARGS[@]}" \
  "${NET_ARGS[@]}" \
  --ipc=host \
  --security-opt seccomp=unconfined \
  -v "${PWD}:/work" \
  -w "/work/${PW_DIR}" \
  -e MANUAL_OUT="/work/docs/manual/${MANUAL_LOCALE}" \
  -e BASE_URL="${BASE_URL}" \
  -e MANUAL_LOCALE="${MANUAL_LOCALE}" \
  -e MANUAL_BASE_LOCALE="${MANUAL_BASE_LOCALE:-en_GB}" \
  -e MANUAL_PROFILES="${MANUAL_PROFILES:-}" \
  -e MANUAL_PROBE_ITEMS="${MANUAL_PROBE_ITEMS:-}" \
  -e MANUAL_EXPOSURE_STRICT="${MANUAL_EXPOSURE_STRICT:-}" \
  -e MANUAL_REPO_ROOT=/work \
  -e DOC_USER_PASS="${DOC_USER_PASS:-}" \
  -e TZ="${TZ}" \
  -e CI="${CI:-}" \
  "${IMAGE}" \
  npx playwright test --config "${PW_CONFIG}" "$@"

# The exposure probe GETs every plugin endpoint as other profiles; one that writes on GET
# must not leave its change in the DB for the next capture.
if [[ -n "${MANUAL_PROFILES:-}" && -x tools/manual-generator/fixtures/restore.sh ]]; then
  echo "==> restoring golden fixture after the exposure probe"
  tools/manual-generator/fixtures/restore.sh
fi

# Note on ownership: rootless Podman maps container root to your host UID, so the PNGs come
# out owned by you. Do NOT add --userns=keep-id here — it usually breaks that mapping and
# makes /ms-playwright unreadable. On Docker, add: --user "$(id -u):$(id -g)".

echo "==> rendering the 6 manual files"
MANUAL_LOCALE="${MANUAL_LOCALE}" node tools/manual-generator/render-manual.mjs

git status --short docs/manual | grep -E '\.png$' >/dev/null \
  && echo "==> screenshots changed — review the diff before committing" \
  || echo "==> screenshots unchanged"
