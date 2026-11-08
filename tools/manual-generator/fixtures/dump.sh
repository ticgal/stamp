#!/usr/bin/env bash
# tools/manual-generator/fixtures/dump.sh — freeze the current GLPI state as the golden doc fixture.
#
# ASSET_VERSION = 15 — scaffolded copy; compare against the skill's assets/ copy of this
# file and re-sync if lower (Trap 18).
#
# Run this when you have the demo data set up exactly as the manual should show it (see
# CHECKLIST.md). The dump is tracked in git — it is the one binary this pipeline commits,
# and the reason the whole generated docs/ tree can be ignored (see README.md's .gitignore
# section). Commit it as its own change — never mixed into a docs or feature commit, so
# "the fixture changed" is always visible in the history.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
source tools/manual-generator/manual.env

OUT=tools/manual-generator/fixtures
mkdir -p "$OUT"

echo "==> dumping ${DB_NAME} from ${DB_CONTAINER}"
# --skip-dump-date keeps the dump itself diff-stable; --no-tablespaces avoids needing the
# PROCESS privilege on MySQL 8 / MariaDB 10.5+. NOTE: the mariadb:11 image ships
# mariadb-dump/mariadb, not mysqldump/mysql — those binary names don't exist on it.
"${ENGINE}" exec -i "${DB_CONTAINER}" mariadb-dump \
  --single-transaction --no-tablespaces --skip-dump-date \
  --default-character-set=utf8mb4 \
  -u "${DB_USER}" -p"${DB_PASS}" "${DB_NAME}" \
  | gzip -9 > "${OUT}/golden.sql.gz"

# Uploads that appear in screenshots (logos, imported zone files) live outside the DB.
if "${ENGINE}" exec "${GLPI_CONTAINER}" test -d "files/_plugins/${PLUGIN_KEY}" 2>/dev/null; then
  echo "==> dumping files/_plugins/${PLUGIN_KEY}"
  "${ENGINE}" exec "${GLPI_CONTAINER}" \
    tar -cf - -C files/_plugins "${PLUGIN_KEY}" | gzip -9 > "${OUT}/golden-files.tar.gz"
fi

echo
echo "==> wrote:"
ls -lh "${OUT}"/golden*
echo
cat <<'EOF'
Before committing, check the dump is safe to publish:

  zcat tools/manual-generator/fixtures/golden.sql.gz | grep -iE 'ticgal|real-client|BEGIN (RSA|EC) PRIVATE'

Registrar credentials are encrypted in the DB, but the *account labels*, domain names and
any notes are not. Screenshots taken from this fixture go to clients.

If it hits, find the table before writing any DELETE - it is rarely the one you expect,
because GLPI's own audit trail keeps names you have already renamed or deleted, and both
of these are visible in the UI: glpi_logs backs the Historical tab, glpi_events backs
Administration > System > Logs.

  zcat tools/manual-generator/fixtures/golden.sql.gz \
    | awk '/^INSERT INTO/{tbl=$3} /the-offending-string/{print tbl; exit}'

Re-run the grep after each clean-up until it comes back empty; each round tends to reveal
only the next table.
EOF
