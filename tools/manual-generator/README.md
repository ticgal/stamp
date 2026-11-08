# tools/manual-generator — how the manual is built

<!-- ASSET_VERSION = 22 — scaffolded copy; compare against the skill's
     assets/README.template.md and re-sync if lower (Trap 18). -->

This directory builds the user manual, published to `docs/manual/<locale>/` as six numbered,
cross-linked files (`01-intro.md`, `02-whats-new.md`, `03-scope.md`, `04-setup.md`,
`05-usage.md`, `06-troubleshooting.md`). The manual itself is a build artifact; the sources are
the narrated Playwright specs in `specs/`, an optional `docs/kb/*.md` doc (auto-pulled into
Intro/Scope/Setup if present), and two hand-written files per locale directory under
`docs/manual/` — `_whats-new.md` and `_troubleshooting.md` — kept at that leading-underscore
name specifically so they never collide with the generated `02-whats-new.md`/
`06-troubleshooting.md` sitting next to them.

Dev-only: this whole directory is excluded from the plugin package. The client-facing output
is the PDF in `tools/manual-generator/dist/`, attached to the GitHub release. See `references/authoring-and-output.md`
in the `glpi-plugin-manual-generator` skill for the packaging rationale.

## One-time setup

```bash
npm i -D @playwright/test          # then pin it: no ^ in package.json
cp tools/manual-generator/manual.env.example tools/manual-generator/manual.env   # if you keep a template
$EDITOR tools/manual-generator/manual.env     # fill in the five CONFIRM values
```

Build the demo data by hand following `fixtures/CHECKLIST.md`, then freeze it:

```bash
npm run manual:fixture:dump
```

## Every run

```bash
npm run manual                     # restore fixture → capture → render the 6 manual files
npm run manual:pdf                 # optional, for the release
```

`npm run manual` is idempotent. On unchanged UI it produces byte-identical PNGs, so:

```bash
git status --short docs/manual     # empty = the UI didn't change
```

A screenshot diff you didn't expect is one of three things — a real UI change (update the
prose in the spec too), a determinism leak (fix it, don't just commit the new PNG), or a
regression. That is the second job this pipeline does.

## package.json

```json
{
  "scripts": {
    "manual": "npm run manual:fixture:restore && npm run manual:capture && npm run manual:render",
    "manual:capture": "tools/manual-generator/run.sh",
    "manual:render": "node tools/manual-generator/render-manual.mjs",
    "manual:fixture:dump": "tools/manual-generator/fixtures/dump.sh",
    "manual:fixture:restore": "tools/manual-generator/fixtures/restore.sh",
    "manual:pdf": "tools/manual-generator/build-pdf.sh",
    "manual:all": "for l in en_GB es_ES; do MANUAL_LOCALE=$l npm run manual; done",
    "manual:sync:bookstack": "tools/manual-generator/sync-bookstack.sh",
    "manual:sync:glpi-kb": "tools/manual-generator/sync-glpi-kb.sh"
  },
  "devDependencies": {
    "@playwright/test": "PIN-EXACT-VERSION"
  }
}
```

Pin `@playwright/test` to an exact version. Two reasons: the container image tag must match
it exactly or Chromium isn't found, and browser rendering shifts between Playwright releases
would rewrite every screenshot in the repo.

## .gitignore

On a `TICGAL` remote (the block below). On a `TICGAL-Dev` remote drop the four `docs` lines: the whole docs tree is committed. `.bookstack-map.json` is tracked on both.

```gitignore
docs/*
!docs/manual/
docs/manual/*
!docs/manual/.bookstack-map.json
tools/manual-generator/manual.env
tools/manual-generator/test-results/
tools/manual-generator/playwright-report/
tools/manual-generator/dist/
tools/manual-generator/exposure-candidates.json
```

`tools/manual-generator/exposure-allow.json` (which profile may reach which plugin surface)
is tracked: it is the reviewed decision the exposure probe checks against. Its report,
`docs/exposure/<locale>.md`, is internal and falls under the ignored `docs/`.

`docs/` — the whole tree, hand-written source and generated output alike (the 6 manual
files, screenshots, `.manifests/`, the hand-written `docs/kb/<slug>.md` and its generated
`docs/kb/<slug>.<locale>.html` deliverable) — is gitignored, except `docs/manual/.bookstack-map.json`, which is always tracked, not just
the intermediates. It's all rebuildable from `specs/`/`fixtures.ts`/the golden fixture, or
lives durably in BookStack and/or GLPI's own Knowledge base once synced (see
`sync-bookstack.sh`/`sync-glpi-kb.sh`); keeping it in git just meant every regeneration was a
diff-heavy commit for content the repo doesn't need to carry. `manual.env` is
machine-specific — commit a `manual.env.example` instead.

**`fixtures/golden.sql.gz` is tracked, deliberately — do not add it to this list.** It is
the one binary the pipeline commits, and it is what makes the rest of `docs/` disposable:
everything ignored above is rebuildable *from the golden fixture*, so ignoring the fixture
too would leave a fresh clone unable to reproduce a single screenshot without hand-rebuilding
the demo data from `fixtures/CHECKLIST.md`. Commit it as its own change, never mixed into a
docs or code commit (see `fixtures/dump.sh`), because it rewrites every screenshot in the
repo and that diff wants reviewing in isolation. It is typically 100–300 KB gzipped; if a
plugin's fixture is heavy enough for that churn to hurt, that is a signal the fixture has
accumulated data the manual never photographs, not a reason to stop tracking it.

One consequence worth knowing before adopting this: `_whats-new.md`/`_troubleshooting.md`
(hand-written, under `docs/manual/<locale>/`) and `docs/kb/<slug>.md` (also hand-written)
fall under `docs/` too, so they're no longer versioned in git either. If the plugin doesn't
sync to BookStack or GLPI's own KB, or a hand-written source file is edited without a sync
run afterwards, losing the working tree (a failed clone, a wiped disk) loses that prose with
no recovery path — weigh that against the diff-noise this avoids before choosing this for a
given plugin. A plugin that publishes to BookStack has partial cover: `sync-bookstack.mjs` pushes
the *rendered* six files (banner included) as BookStack pages, so the prose
survives there even though the raw hand-written source file and its git history don't.

## Adding a chapter

1. New spec in `specs/`, numbered with a gap: `40-webhooks.manual.spec.ts`.
2. Import the demo data from `specs/fixtures.ts` — never inline a literal that the fixture
   also defines, and never generate one.
3. Narrate with `manual.step(id, title, prose, fn)`; capture with `manual.shot()`, scoped to
   a locator rather than the full page.
4. `npm run manual`, then read the rendered chapter as a client would.

A chapter for another profile (Self-Service, Technician, ...) declares it in
`manual.about({ ..., profile: 'selfservice' })` and logs in with `loginAs(page, manual)` from
`lib/glpi.ts`. It lands on that profile's own Usage (or Setup) page; its key must be in
`MANUAL_PROFILES` and have a doc user per locale in `DOC_USERS`.

## Layout

```
tools/manual-generator/
  manual.env            stack-specific values (gitignored); every script sources it
  manual.css            print stylesheet for the PDF build
  run.sh                capture in a version-matched Playwright container
  render-manual.mjs     manifests → 01-intro.md/02-whats-new.md/03-scope.md/04-setup.md/05-usage.md/06-troubleshooting.md
  build-pdf.sh          the 6 manual files → tools/manual-generator/dist/MANUAL-<plugin>-<version>-<locale>.pdf
  lib/                  manual-recorder.ts (the fixture), glpi.ts (login, routes, masking)
  specs/                narrated scenarios + fixtures.ts + exposure.probe.spec.ts
  exposure-candidates.mjs  plugin surfaces from code → exposure-candidates.json (generated)
  exposure-allow.json   which profile may reach which surface (tracked)
  fixtures/             golden.sql.gz, dump.sh, restore.sh, CHECKLIST.md

docs/manual/<locale>/   _whats-new.md, _troubleshooting.md (hand-written); 0{1..6}-*.md, assets/, .manifests/ (generated)
docs/exposure/<locale>.md  internal exposure report (generated, never published)
```
