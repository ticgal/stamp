#!/usr/bin/env node
/**
 * render-manual.mjs — manifests → 01-intro.md / 02-whats-new.md / 03-scope.md /
 * 04-setup.md / 05-usage.md / 06-troubleshooting.md
 *
 * Place in tools/manual-generator/. Run after a capture pass, from the repo root:
 *   MANUAL_LOCALE=es_ES node tools/manual-generator/render-manual.mjs
 *
 * The manual is six numbered files instead of one monolithic MANUAL.md (navigation between
 * them is BookStack's job — the pages carry no "see also" link line since ASSET_VERSION 22):
 *   1. Introduction     — 01-intro.md   (KB-sourced: what/why/features — reference-only,
 *                          no setup, usage or scope detail)
 *   2. What's New        — 02-whats-new.md, generated from the hand-written
 *      _whats-new.md (no automatable source — release notes are authored by hand,
 *      linking into the sections below, same convention as troubleshooting)
 *   3. Scope             — 03-scope.md  (KB-sourced: an optional Definitions subsection for
 *                          plugin-specific concepts that don't exist in stock GLPI, then
 *                          which GLPI elements the plugin touches — assets, automatic
 *                          actions, notifications, rules, permissions — plus an optional
 *                          Other Elements catch-all for anything else it generates
 *                          (dashboards, widgets, context-menu entries, search options,
 *                          ...) — split out of Introduction so each BookStack page stays
 *                          focused on one thing)
 *   4. Setup             — 04-setup.md  (KB-sourced install/config/permissions/automatic
 *                          actions, plus whichever chapters MANUAL_SETUP_SLUGS names), or
 *                          04-1-setup.md, 04-2-setup.md, ... (one 4.N page per group) when
 *                          MANUAL_SETUP_GROUPS="Title=slug,kb:Heading;Title=slug" is set
 *   5. Usage             — 05-usage.md  (KB "How to use", plus every remaining chapter), or
 *                          05-1-usage.md, 05-2-usage.md, ... (one 5.N page per group) when
 *                          MANUAL_USAGE_GROUPS="Title=slug,slug;Title=slug" is set
 *   6. Troubleshooting   — 06-troubleshooting.md, generated from the hand-written
 *      _troubleshooting.md (no automatable source for troubleshooting content)
 * _whats-new.md and _troubleshooting.md are hand-written and the renderer never overwrites
 * them — never read 02-whats-new.md/06-troubleshooting.md back as an input, or every
 * re-render duplicates its own banner.
 * Profiles (MANUAL_PROFILES="admin=Super-Admin;tech=Technician;selfservice=Self-Service"):
 * the first key is the main profile and its chapters lay out exactly as above. Every
 * other profile's Usage chapters get one Usage page of their own and its Setup chapters one
 * Setup page of their own, appended after the main ones in MANUAL_PROFILES order. A chapter
 * declares its profile in manual.about({ profile }); the interface (central/helpdesk) it was
 * captured in is recorded by glpi.ts's loginAs() and only picks the page title.
 * Section and subsection numbers (2.3, 2.3.1, ...) are assigned by this script from
 * manifest order and MANUAL_SETUP_SLUGS, so inserting/reordering a chapter renumbers the
 * manual consistently. Set MANUAL_SETUP_SLUGS to a comma-separated list of manifest slugs
 * that belong under Setup (rights/permissions/driver-config style chapters); everything
 * else lands under Usage in manifest order.
 *
 * This run also (re)generates a per-locale KB deliverable, docs/kb/<slug>.<locale>.md, from
 * the single hand-written docs/kb/<slug>.md — same run, so the two documents never drift.
 * Its `<!-- shot: <chapter-slug>/<filename-without-ext> -->` markers resolve to real image
 * embeds pointing at the *manual's own* screenshots (shared files, never copied or
 * regenerated) under the base locale's assets/ — see loadLabelGlossary's header comment for
 * why no locale other than MANUAL_BASE_LOCALE ever gets its own screenshots (Trap 15).
 */
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

// ASSET_VERSION — bump whenever this file's *behavior* changes (new section, changed
// layout/placement, new required KB heading), not for pure refactors. A project's copy of
// this file drifts the moment it's pasted into tools/manual-generator/ and never re-synced,
// so the version is how a stale copy gets caught instead of silently missing a feature (see
// Trap 18 in SKILL.md). Keep manual-recorder.ts/glpi.ts/playwright.config.ts's own
// ASSET_VERSION in lockstep — bump all four together even if only one file actually changed,
// so "are these four in sync with each other" is a five-second check for a project that only
// updated some of them.
//   1 — six-chapter split, KB pull-through, BookStack sync, i18n label glossary (Trap 15/16)
//   2 — PLUGIN_LOGO per-page mark (top, its own block) + footer/version stamp moved to the
//       bottom of each page (previously top, sharing a line with the logo)
//   3 — Scope's optional "## Definitions" KB section (concepts not native to stock GLPI)
//   4 — Automatic Actions/Permissions render full KB content in Scope, not name-only; KB
//       bullets under Impacted GLPI items/Automatic Actions/Notifications/Rules/Permissions
//       require name + GLPI-UI location + description
//   5 — Scope's optional "## Other Elements" catch-all (dashboards, widgets, context-menu
//       entries, search options, ... — anything not covered by the five fixed categories)
//   6 — manual.warn() / warning-level notes: a distinct, more prominent callout (⚠️) for
//       steps whose misconfiguration risks locking the reader out of their own instance or
//       causing other costly/hard-to-undo damage — see Trap 19 in SKILL.md
//   7 — PLUGIN_LOGO auto-fallback: when unset, placeManualLogo() reads <pluginKey>.png
//       straight from the repo's own `multimedia` branch via `git show` (no checkout), so a
//       plugin using that org convention no longer needs PLUGIN_LOGO set by hand; sync-
//       bookstack.mjs's book-cover sync reuses the same resolved logo.png instead of
//       duplicating the branch lookup
//   8 — warnExampleOnlyStep(): flags (stderr, non-fatal) a config-screen step whose body
//       only narrates the demo's specific example value ("In this example: ...") without
//       first explaining what the option/field generically does — see Trap 20 in SKILL.md
//   9 — _whats-new.md dated section headers are rejected (throws) if tagged as a prerelease
//       version (-beta/-alpha/-rc/-dev) — every entry other than "## Unreleased" must name an
//       actual release, so a beta bump's bullets stay folded into Unreleased instead of
//       getting a dated heading of their own — see Trap 21 in SKILL.md
//  10 — renumberAssetDirs() now moves a freshly captured assets/<slug> dir over the numbered
//       assets/N-<slug> dir from a prior run instead of skipping the rename once the numbered
//       dir already exists — previously a second and every subsequent capture run silently
//       left its new PNGs in assets/<slug>, and the manual kept linking the first run's
//       screenshots forever, with no error — see Trap 23 in SKILL.md
//  11 — placeManualLogo() also saves the untouched source bytes to assets/logo-original.png
//       before downscaling to the 96x96 per-page mark; sync-bookstack.mjs's book-cover upload
//       now reads that original instead of the shrunk mark, so the BookStack shelf/book cover
//       is no longer a blurry 96x96 image. Also: placeManualLogo() is now called with
//       PLUGIN_KEY, not the display name from pluginInfo() — the multimedia-branch lookup is
//       `git show multimedia:<pluginKey>.png`, and passing a human-readable name like "More
//       Security" instead of "moresecurity" made that ref resolve to nothing, silently
//       leaving whatever logo.png happened to already be on disk untouched every run
//  12 — Intro §1.2 renamed "Pain points it addresses" → "Key benefits" (KB heading renamed
//       "## Why this plugin?" → "## Key benefits" to match); Key benefits must be written as
//       a bullet list and Features list as a numbered list — see "KB scope and language
//       defaults" in SKILL.md
//  13 — docs/kb/<slug>.<locale>.md deliverable is now docs/kb/<slug>.<locale>.html instead:
//       shot markers resolve to base64-embedded images (not relative paths) and the result is
//       converted from Markdown to HTML, so it's a self-contained file sync-glpi-kb.mjs can
//       push straight into a GLPI Knowledgebase Article's `content` field. A stale same-slug .md from a
//       pre-13 render is deleted on the next run. The manual itself (01-intro.md..
//       06-troubleshooting.md, still Markdown, still BookStack's target) is unaffected.
//  14 — no behavior change in these four files. The number is carried so the *other*
//       scaffolded assets become version-checkable too: README.template.md,
//       fixtures/dump.sh, fixtures/restore.sh and fixtures/CHECKLIST.template.md each now
//       carry an ASSET_VERSION marker of their own. They drift exactly like these four do,
//       but Trap 18 had no way to catch it — a plugin was found shipping the stock README
//       describing a .gitignore policy it did not actually follow. Also settles what that
//       README left ambiguous: fixtures/golden.sql.gz is *tracked*, not ignored (the
//       .gitignore block omitted it while dump.sh said to commit it, and sibling plugins
//       had already drifted both ways).
//  15 — MANUAL_USAGE_GROUPS splits Usage into one page per group (05-1-usage.md, ...), each
//       its own 5.N section with chapters numbered 5.N.k; See-also lists every page. Every
//       Usage chapter must be in exactly one group or the render throws. Pages of the other
//       layout left on disk are deleted, so sync-bookstack.mjs never publishes a stale one.
//       Previously SKILL.md described split Usage pages that nothing could generate.
//  16 — MANUAL_SETUP_GROUPS splits Setup the same way (04-1-setup.md, ...), grouping the
//       built-in sections (installation, configuration, permissions) and Setup chapter slugs.
//       Scope's links to Configuration/Permissions follow wherever those sections land.
//  17 — the KB deliverable (docs/kb/<slug>.<locale>.html) now carries the plugin logo at the
//       top, right-aligned, like the manual pages; it had none. mdToHtml() gained pipe
//       tables, blockquotes, one level of nested lists and raw HTML lines, which it used to
//       emit as broken <p> lines. MANUAL_KB_FULL=1 (private plugins, whose KB carries the
//       same information as the manual) appends the manual's Setup chapters, Usage pages and
//       Troubleshooting to the KB deliverable, so the KB never needs hand-copied usage prose.
//       A hero image (MANUAL_HERO, else the first Usage screenshot) opens the Introduction
//       and the KB, and the KB also gets a Markdown twin (<slug>.<locale>.md) whose images
//       are relative links to the manual's PNGs instead of base64. A user-supplied
//       assets/hero.png takes precedence over both and is never written by the pipeline.
//  18 — manual-recorder.ts: shot() gains `pad` (capture the surroundings of a small target)
//       and `highlight` (outline the element a step describes), and warns on fragment-sized
//       targets (Trap 27). No render change; bumped in lockstep.
//  19 — MANUAL_KB_FULL also appends What's New (_whats-new.md) to the KB, first, so the KB
//       article carries the release notes as well as Setup, Usage and Troubleshooting.
//  21 — optional MANUAL_REFERENCE_TITLE / MANUAL_REFERENCE_GROUPS add a top-level reference chapter
//       (e.g. "Suppliers") as §5 (05-NN-<group-slug>.md, e.g. 05-01-suppliers.md, 05-02-dinahosting.md); Usage then becomes §6 (06-N-usage.md) and
//       Troubleshooting §7. Unset, output is unchanged. Other asset files bumped in lockstep.
//  22 — profiles: MANUAL_PROFILES + manifest `profile`/`interface` give each non-main profile
//       its own Usage page (and Setup page, for its MANUAL_SETUP_SLUGS chapters), so the
//       simplified interface (helpdesk) and intermediate roles such as Technician are
//       documented as their own experience. Scope's Permissions lists those pages. The
//       "Part of the manual — see also ..." line at the top of every page is gone:
//       BookStack's own book navigation does that job. exposure-candidates.mjs and
//       exposure.probe.spec.ts are new assets (Trap 28). Other asset files bumped in lockstep.
//  20 — manual-recorder.ts: shot()'s `highlight` outlines every element a locator matches
//       (it failed in strict mode on a multi-match). No render change; bumped in lockstep.
//  23 — warns (stderr, render continues) when the KB doc has no usable "## Description",
//       "## Key benefits" or "## Features list" section: the Introduction's §1.1–§1.3 would
//       otherwise render as empty headings with no error (Trap 29). Other asset files
//       bumped in lockstep.
export const ASSET_VERSION = 23;

const LOCALE = process.env.MANUAL_LOCALE ?? 'en_GB';
// The only locale screenshots are ever captured for. Every other locale's manual and KB
// deliverable reuse these same PNGs verbatim — see the header comment above and Trap 15 in
// the glpi-plugin-manual-generator skill: a screenshot shows GLPI's UI, and re-capturing it
// per locale is exactly the churn this pipeline exists to avoid paying twice for.
const BASE_LOCALE = process.env.MANUAL_BASE_LOCALE ?? 'en_GB';
const ROOT = process.env.MANUAL_ROOT ?? path.join('docs', 'manual');
const OUT = process.env.MANUAL_OUT ?? path.join(ROOT, LOCALE);
const KB_DIR = process.env.MANUAL_KB_DIR ?? path.join('docs', 'kb');
const LABELS_DIR = process.env.MANUAL_LABELS_DIR ?? path.join('tools', 'manual-generator', 'i18n');
// Same asset the BookStack book-cover sync uses (sync-bookstack.mjs's PLUGIN_LOGO) — reused
// here as a small per-page mark so every generated manual file carries it, not just the book.
const PLUGIN_LOGO = process.env.PLUGIN_LOGO;
const SETUP_SLUGS = (process.env.MANUAL_SETUP_SLUGS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
// "Title=slug,slug;Title=slug" — splits Usage/Setup into one file per group (05-1-usage.md /
// 04-1-setup.md, ...). Unset keeps the single 05-usage.md / 04-setup.md.
const parseGroups = (envName) => (process.env[envName] ?? '')
  .split(';')
  .map((g) => g.trim())
  .filter(Boolean)
  .map((g) => {
    const eq = g.indexOf('=');
    if (eq < 1) throw new Error(`${envName}: "${g}" is not "Title=slug,slug"`);
    return {
      title: g.slice(0, eq).trim(),
      slugs: g.slice(eq + 1).split(',').map((s) => s.trim()).filter(Boolean),
    };
  });
const USAGE_GROUPS = parseGroups('MANUAL_USAGE_GROUPS');
// Optional reference chapter (e.g. "Suppliers") as §5, one 05-NN-<group-title-slug>.md per group. Items are
// MANUAL chapter slugs (taken out of Usage) and "kb:<Heading>" KB sections. When set, Usage
// moves to §6 and Troubleshooting to §7; unset, numbering stays 5 / 6.
const REFERENCE_TITLE = (process.env.MANUAL_REFERENCE_TITLE ?? '').trim();
const REFERENCE_GROUPS = parseGroups('MANUAL_REFERENCE_GROUPS');
if (REFERENCE_GROUPS.length && !REFERENCE_TITLE) throw new Error('MANUAL_REFERENCE_GROUPS needs MANUAL_REFERENCE_TITLE');
const fileSlug = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const HAS_REFERENCE = Boolean(REFERENCE_TITLE) && REFERENCE_GROUPS.length > 0;
const USAGE_NO = HAS_REFERENCE ? 6 : 5;
const TROUBLE_NO = HAS_REFERENCE ? 7 : 6;
const USAGE_FILE = `0${USAGE_NO}-usage.md`;
const TROUBLE_FILE = `0${TROUBLE_NO}-troubleshooting.md`;
// Setup groups may list the built-in sections (installation, configuration, permissions),
// MANUAL_SETUP_SLUGS chapter slugs, and "kb:<Heading>" to pull any "## <Heading>" section of
// the KB doc in as its own Setup section (e.g. "Labels=kb:Label setup;Notifications=kb:Notifications").
const SETUP_GROUPS = parseGroups('MANUAL_SETUP_GROUPS');
// "key=GLPI profile name;key=GLPI profile name" — first entry is the main profile (the one
// MANUAL_USAGE_GROUPS/MANUAL_SETUP_GROUPS lay out); unset = one main profile, "admin".
const PROFILES = (process.env.MANUAL_PROFILES ?? '')
  .split(';').map((p) => p.trim()).filter(Boolean)
  .map((p) => {
    const eq = p.indexOf('=');
    if (eq < 1) throw new Error(`MANUAL_PROFILES: "${p}" is not "key=GLPI profile name"`);
    return { key: p.slice(0, eq).trim(), name: p.slice(eq + 1).trim() };
  });
const MAIN_PROFILE = PROFILES[0]?.key ?? 'admin';
const profileOf = (m) => m.profile ?? MAIN_PROFILE;

/** Every slug in exactly one group, or throw — a section silently missing is worse than a failed render. */
function checkGroups(envName, groups, slugs) {
  const grouped = groups.flatMap((g) => g.slugs).filter((s) => !s.startsWith('kb:'));
  const missing = slugs.filter((s) => !grouped.includes(s));
  const unknown = grouped.filter((s) => !slugs.includes(s));
  const dupes = grouped.filter((s, i) => grouped.indexOf(s) !== i);
  if (missing.length || unknown.length || dupes.length) {
    throw new Error(
      `${envName} must place every section in exactly one group — ` +
      `missing: ${missing.join(', ') || 'none'}; unknown slugs: ${unknown.join(', ') || 'none'}; ` +
      `duplicated: ${[...new Set(dupes)].join(', ') || 'none'}`,
    );
  }
}

const STRINGS = {
  en_GB: {
    note: 'Note', warning: 'Warning', banner: (p, g, d) =>
      `Generated for **${p}** on GLPI ${g} — ${d}.`,
    intro: 'Introduction', whatsNew: "What's New", scope: 'Scope', setup: 'Setup', setupScreens: 'Setup walkthrough', usage: 'Usage', troubleshooting: 'Troubleshooting',
    simplified: (p) => `Simplified interface (${p})`, usingAs: (n, p) => `Using ${n} as ${p}`,
    setupFor: (p) => `Setting up ${p} access`, profilePages: 'Pages for other profiles',
  },
};
const S = STRINGS[LOCALE] ?? STRINGS.en_GB;

// Mirrors GitHub's own heading-anchor algorithm (strip punctuation, keep spaces, lowercase,
// spaces -> hyphens) so links like [4.2 Configuration](04-setup.md#42-configuration) resolve.
const slugify = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');
const anchor = (heading) => `#${slugify(heading)}`;

async function readIfPresent(p) {
  try { return (await fs.readFile(p, 'utf8')).trim(); } catch { return ''; }
}

// Matches the per-locale KB deliverables this script itself generates (<slug>.<locale>.md,
// e.g. "domain-manager.en_GB.md") so findKbFile() below doesn't mistake its own previous
// output for a second hand-written source and give up disambiguating.
const KB_LOCALE_SUFFIX_RE = /\.[a-z]{2,3}(?:_[A-Z]{2,3})?\.md$/;

/** Locate the plugin's hand-written KB/marketplace-style doc (docs/kb/*.md, or MANUAL_KB override). */
async function findKbFile() {
  if (process.env.MANUAL_KB) return process.env.MANUAL_KB;
  let files;
  try {
    files = (await fs.readdir(KB_DIR))
      .filter((f) => f.endsWith('.md') && !KB_LOCALE_SUFFIX_RE.test(f));
  } catch {
    return null;
  }
  return files.length === 1 ? path.join(KB_DIR, files[0]) : null;
}

/** Split a KB doc into { headingText: fullBlockIncludingHeadingAndNestedSubheadings }. */
function parseKbSections(md) {
  const sections = new Map();
  let current = null;
  let buf = [];
  for (const line of md.split('\n')) {
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      if (current) sections.set(current, buf.join('\n').trim());
      current = h2[1].trim();
      buf = [line];
    } else if (current) {
      buf.push(line);
    }
  }
  if (current) sections.set(current, buf.join('\n').trim());
  return sections;
}

/** Strip a KB section's own "## Heading" line — the caller re-numbers and re-emits it. */
function stripHeading(block) {
  return block ? block.replace(/^##\s+.+\n?/, '').trim() : '';
}

/** First bullet-list line's leading label (before the em dash/colon), for a names-only reference list. */
function namesOnly(block) {
  if (!block) return '';
  const names = [];
  for (const line of block.split('\n')) {
    const bullet = line.match(/^-\s+(.+)$/);
    if (bullet) {
      const label = bullet[1].split(/\s+—\s+|\s+-\s+|:/)[0].trim();
      names.push(label);
      continue;
    }
    const row = line.match(/^\|\s*([^|]+?)\s*\|/);
    if (row && !/^-+$/.test(row[1]) && !/^name$/i.test(row[1])) names.push(row[1].trim());
  }
  return names.length ? names.map((n) => `- ${n}`).join('\n') : '';
}

// A manual is a client deliverable: it must never advertise a dev/alpha/beta/rc build as
// if it were the released product. Matches a trailing -dev, -alpha, -beta, -rc (optionally
// followed by a number), case-insensitively, e.g. "1.7.1-beta2", "2.0.0-rc1", "1.0-dev".
const PRERELEASE_RE = /-(dev|alpha|beta|rc)\.?\d*$/i;

/** Plugin name and version from setup.php; env wins if provided. */
async function pluginInfo() {
  let name = process.env.PLUGIN_NAME ?? path.basename(process.cwd());
  let version = process.env.PLUGIN_VERSION ?? '';
  if (!version) {
    const setup = await readIfPresent('setup.php');
    version = setup.match(/define\(\s*'PLUGIN_\w+_VERSION'\s*,\s*'([^']+)'/)?.[1] ?? 'unknown';
    const declared = setup.match(/PLUGIN_(\w+)_VERSION/)?.[1];
    if (declared && !process.env.PLUGIN_NAME) name = declared.toLowerCase();
  }
  if (PRERELEASE_RE.test(version) && process.env.MANUAL_ALLOW_PRERELEASE !== '1') {
    throw new Error(
      `refusing to build the manual for pre-release version '${version}' — this pipeline ` +
      `only targets production releases (no -dev/-alpha/-beta/-rc). Bump the version past ` +
      `the pre-release stage before regenerating, or set MANUAL_ALLOW_PRERELEASE=1 for a ` +
      `local-only test render.`,
    );
  }
  return { name, version, glpi: process.env.GLPI_VERSION ?? '11.0' };
}

async function loadManifests() {
  const dir = path.join(OUT, '.manifests');
  let files;
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json'));
  } catch {
    throw new Error(`no manifests in ${dir} — run the capture pass first`);
  }
  if (files.length === 0) throw new Error(`no manifests in ${dir} — run the capture pass first`);
  const all = await Promise.all(
    files.map(async (f) => JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'))),
  );
  return all.sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
}

/** Chapter asset folders are prefixed with the zero-padded chapter position so they sort like the manual. */
function assetDirName(chapterNum, slug) {
  return `${String(chapterNum).padStart(2, '0')}-${slug}`;
}

/**
 * Rename each manifest's assets/<slug> folder to assets/<N>-<slug>, N being its 1-based
 * position in manifest order (independent of which document section it lands in).
 * Idempotent: a folder already carrying its current prefix is left alone.
 */
async function renumberAssetDirs(manifests) {
  const assetsRoot = path.join(OUT, 'assets');
  for (const [i, m] of manifests.entries()) {
    const wanted = assetDirName(i + 1, m.slug);
    const wantedAbs = path.join(assetsRoot, wanted);

    // manual-recorder.ts always writes a fresh capture to the bare assets/<slug> dir, never
    // to assets/<N>-<slug> directly. If that bare dir exists, it's this run's just-captured
    // output and must win over whatever is already sitting at the numbered path from a
    // previous run — otherwise a re-capture (e.g. a chapter gaining a new step) silently
    // leaves the new screenshots orphaned in assets/<slug> while the manual keeps linking to
    // the stale assets/<N>-<slug> content from the run before.
    const freshAbs = path.join(assetsRoot, m.slug);
    const hasFresh = await fs.stat(freshAbs).then((s) => s.isDirectory(), () => false);
    if (hasFresh) {
      if (freshAbs !== wantedAbs) {
        await fs.rm(wantedAbs, { recursive: true, force: true });
        await fs.rename(freshAbs, wantedAbs);
      }
      continue;
    }

    const alreadyRenamed = await fs.stat(wantedAbs).then(() => true, () => false);
    if (alreadyRenamed) continue;
    let entries;
    try {
      entries = await fs.readdir(assetsRoot);
    } catch {
      continue;
    }
    const stale = entries.find((e) => e === m.slug || e.endsWith(`-${m.slug}`));
    if (stale && stale !== wanted) {
      await fs.rename(path.join(assetsRoot, stale), wantedAbs);
    }
  }
}

/**
 * Copies PLUGIN_LOGO into this locale's assets/logo.png, downscaled to a small mark, and
 * returns the markdown image line every generated page's banner carries. Markdown image
 * syntax, not a raw HTML `<img>`, on purpose: BookStack's markdown import only auto-uploads
 * (and rewrites to a real gallery URL) images written as `![alt](path)` — a raw `<img
 * src="data:...">` tag round-trips through the page's stored markdown but gets silently
 * dropped from the *rendered* HTML, i.e. invisible on the actual page (confirmed against a
 * live docs.tic.gal page: the tag survived in the API's `markdown` field but never made it
 * into `html`). Markdown syntax also has no width attribute, so the file itself is shrunk
 * with ImageMagick (`convert`) when available; sizing best-effort, not required — a missing
 * `convert` binary just leaves the mark at the source logo's own size rather than failing the
 * whole render. When PLUGIN_LOGO is unset, falls back to reading `<pluginKey>.png` straight
 * out of the repo's own `multimedia` branch via `git show` — every plugin in this org keeps
 * its logo there under that exact filename, so this needs no checkout and no working-tree
 * changes. Returns '' when neither PLUGIN_LOGO nor a multimedia-branch logo is available, so a
 * plugin with no committed logo yet still renders a manual, just without the mark.
 */
async function placeManualLogo(pluginKey) {
  let logoPath = PLUGIN_LOGO;
  let logoData;
  if (logoPath && existsSync(logoPath)) {
    logoData = await fs.readFile(logoPath);
  } else {
    for (const ref of [`multimedia:${pluginKey}.png`, `origin/multimedia:${pluginKey}.png`]) {
      try {
        logoData = execFileSync('git', ['show', ref], { stdio: ['ignore', 'pipe', 'ignore'] });
        break;
      } catch {
        // branch/file not present under this ref — try the next one, or give up below
      }
    }
    if (!logoData) return '';
  }
  const dest = path.join(OUT, 'assets', 'logo.png');
  // logo-original.png keeps the untouched, full-resolution source bytes alongside the shrunk
  // per-page mark: sync-bookstack.mjs's book-cover upload needs the original, not the 96x96
  // mark, and re-deriving "original" from an already-downscaled logo.png is impossible once
  // this function has overwritten it — the source must be saved before any resize happens.
  const original = path.join(OUT, 'assets', 'logo-original.png');
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(original, logoData);
  const src = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'manual-logo-')), 'logo.png');
  await fs.writeFile(src, logoData);
  try {
    execFileSync('convert', [src, '-resize', '96x96', dest], { stdio: 'ignore' });
  } catch {
    await fs.copyFile(src, dest);
  }
  return '![logo](assets/logo.png)';
}

/**
 * Render one chapter under a dotted section prefix, e.g. prefix "2.3" -> "2.3", "2.3.1",
 * "2.3.2"... `localize` runs over every piece of prose (chapter intro, step body, notes) —
 * the step's own screenshot is never touched, since it was captured once against the base
 * locale's UI and is reused as-is for every other locale (Trap 15).
 */
// Heuristic, non-fatal guard against Trap 20: a config-screen step (one with a screenshot)
// whose body only narrates the demo's specific example value — "In this example: after 5
// failed attempts..." — without first explaining, in generic terms, what the option/field
// actually does, its default, or its behavior at edge values (0, disabled, unset). Can't
// verify this precisely (would need to know how many distinct fields the screenshot shows),
// so it only catches the cheap, common case: very little prose *before* "In this example"
// relative to there being a screenshot at all. A false positive here just means a short but
// genuinely sufficient explanation gets flagged for a human to glance at and dismiss — far
// cheaper than the alternative of this going unnoticed until a manual review months later.
const EXAMPLE_ONLY_MIN_WORDS = 25;

function warnExampleOnlyStep(m, step) {
  if (!step.shots.length || !step.body) return;
  const match = step.body.match(/^([\s\S]*?)\bIn this example\b/i);
  if (!match) return;
  const genericExplanation = match[1].replace(/\*\*/g, '').trim();
  const wordCount = genericExplanation ? genericExplanation.split(/\s+/).length : 0;
  if (wordCount < EXAMPLE_ONLY_MIN_WORDS) {
    console.warn(
      `[manual] ${m.slug}/${step.title}: narration mostly just restates the demo's example ` +
      `value ("In this example: ...") with only ${wordCount} word(s) of generic explanation ` +
      `before it — does the prose actually say what each field/option does, its default, ` +
      `and what happens at 0/disabled, or only what this one screenshot happens to show? ` +
      `See Trap 20 in SKILL.md.`,
    );
  }
}

function renderChapter(m, assetDir, prefix, localize) {
  const out = [`## ${prefix} ${m.title}`, ''];
  if (m.intro) out.push(localize(m.intro), '');
  for (const step of m.steps) {
    out.push(`### ${prefix}.${step.seq} ${step.title}`, '');
    if (step.body) out.push(localize(step.body), '');
    warnExampleOnlyStep(m, step);
    for (const shot of step.shots) {
      const alt = (shot.caption ?? `${m.title} — ${step.title}`).replace(/[[\]]/g, '');
      out.push(`![${alt}](assets/${assetDir}/${shot.file})`, '');
      if (shot.caption) out.push(`*${shot.caption}*`, '');
    }
    for (const note of step.notes) {
      // Manifests from a manual-recorder.ts older than ASSET_VERSION 6 stored notes as plain
      // strings (always the 'note' level) — normalize so a not-yet-resynced project (Trap 18)
      // still renders instead of crashing on note.text being undefined.
      const { text, level } = typeof note === 'string' ? { text: note, level: 'note' } : note;
      const label = level === 'warning' ? `⚠️ **${S.warning}:**` : `**${S.note}:**`;
      out.push(`> ${label} ${localize(text)}`, '');
    }
  }
  return out.join('\n');
}

/**
 * Load { English label -> localized label } for LOCALE from tools/manual-generator/i18n/
 * labels.<locale>.json, e.g. { "Setup": "Configuración", "General": "General" }. Returns
 * null for the base locale (nothing to localize) or when no glossary file exists yet.
 *
 * This glossary is NOT a translation exercise for an LLM to do — every value in it must come
 * from GLPI's own rendered UI (core + this plugin) in that locale: log in as that locale's
 * documentation user (the fixture already has one per Trap 4) and copy the real label text
 * from the DOM, once, into this file. A glossary entry that was guessed/machine-translated
 * instead of read off the actual UI is worse than a missing one — a reader trusts it to be
 * the literal button/menu text they'll see, not an approximation of it.
 */
async function loadLabelGlossary() {
  if (LOCALE === BASE_LOCALE) return null;
  const raw = await readIfPresent(path.join(LABELS_DIR, `labels.${LOCALE}.json`));
  if (!raw) return null;
  try {
    return new Map(Object.entries(JSON.parse(raw)));
  } catch {
    throw new Error(`labels.${LOCALE}.json is not valid JSON — fix or delete it`);
  }
}

/**
 * Append each glossary hit as "**English (Localized)**" beside every bolded UI-label mention
 * this pipeline emits — KB prose, Setup/Intro text pulled from the KB, and chapter step
 * bodies alike. Longest keys are substituted first so "Setup > Automatic actions" doesn't
 * get its "Setup" swapped out from under the more specific match. A no-op when `glossary`
 * is null (base locale, or no glossary file yet for this locale).
 */
function localizeLabels(text, glossary) {
  if (!text || !glossary) return text;
  const keys = [...glossary.keys()].sort((a, b) => b.length - a.length);
  let out = text;
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(`\\*\\*${escaped}\\*\\*`, 'g'), `**${key} (${glossary.get(key)})**`);
  }
  return out;
}

/**
 * Resolve `<!-- shot: <chapter-slug>/<filename-without-ext> --> markers in the KB doc into
 * real image embeds against the *manual's own* screenshots — same PNG files the manual
 * itself references, always under the base locale's assets/ regardless of which locale's KB
 * deliverable is being rendered (Trap 15: no locale but the base one ever gets its own
 * screenshots). Throws on a marker whose chapter/file doesn't exist, rather than silently
 * dropping the image — a KB doc referencing a screenshot that was never captured is a bug in
 * the marker, not something to paper over.
 *
 * `assetsPathPrefix` differs by consumer: the manual's own 0N-*.md files live inside
 * docs/manual/<LOCALE>/ already, right next to assets/, so they need a bare "assets/...";
 * the KB deliverable lives in docs/kb/, so it needs to reach across into
 * "../manual/<BASE_LOCALE>/assets/...". Same markers, same underlying PNGs either way —
 * only the relative path differs.
 */
function resolveKbShotMarkers(text, manifests, assetsPathPrefix) {
  const assetDirByChapterSlug = new Map(manifests.map((m, i) => [m.slug, assetDirName(i + 1, m.slug)]));
  const shotFilesByChapterSlug = new Map(
    manifests.map((m) => [m.slug, new Set(m.steps.flatMap((s) => s.shots.map((sh) => sh.file)))]),
  );
  return text.replace(/<!--\s*shot:\s*([\w-]+)\/([\w-]+)\s*-->/g, (whole, chapterSlug, fileStem) => {
    const assetDir = assetDirByChapterSlug.get(chapterSlug);
    const file = `${fileStem}.png`;
    if (!assetDir || !shotFilesByChapterSlug.get(chapterSlug)?.has(file)) {
      throw new Error(`KB doc shot marker '${chapterSlug}/${fileStem}' has no matching chapter/screenshot`);
    }
    return `![${chapterSlug} — ${fileStem}](${assetsPathPrefix}/${assetDir}/${file})`;
  });
}

const KB_IMG_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

// Inlines every local (non-http, non-data) markdown image as a base64 data: URI, so the
// deliverable is one self-contained file — no relative asset paths to break once the HTML
// leaves docs/kb/ (e.g. pasted into GLPI's Knowledgebase Article `content` field by sync-glpi-kb.mjs).
async function inlineKbImages(markdown, baseDir) {
  const imgRe = /!\[([^\]]*)\]\((?!https?:|data:)([^)\s]+)\)/g;
  let out = '';
  let last = 0;
  for (const m of markdown.matchAll(imgRe)) {
    const [full, alt, relPath] = m;
    const abs = path.resolve(baseDir, relPath);
    const mime = KB_IMG_MIME[path.extname(abs).toLowerCase()];
    out += markdown.slice(last, m.index);
    if (mime && existsSync(abs)) {
      const b64 = (await fs.readFile(abs)).toString('base64');
      out += `![${alt}](data:${mime};base64,${b64})`;
    } else {
      out += full;
    }
    last = m.index + full.length;
  }
  out += markdown.slice(last);
  return out;
}

// Minimal Markdown -> HTML for the KB deliverable. Deliberately small: headings, paragraphs,
// bold/italic/code, links, images, lists with one level of nesting, pipe tables, blockquotes
// (the manual's Note/Warning boxes) and raw HTML lines (the logo wrapper). If a KB doc grows
// something else, extend this rather than pulling in a Markdown library.
function mdToHtml(markdown) {
  const escapeInline = (s) => s
    .replace(/!\[([^\]]*)\]\((data:[^)\s]+|https?:[^)\s]+)\)/g, '<img alt="$1" src="$2">')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*\s][^*]*)\*(?!\*)/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
  const cells = (row) => row.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

  const lines = markdown.split('\n');
  const html = [];
  const lists = []; // stack of open list tags, outermost first
  let li = false; // an <li> is open at the innermost level
  const closeLists = (depth = 0) => {
    while (lists.length > depth) {
      if (li) html.push('</li>');
      html.push(`</${lists.pop()}>`);
      li = lists.length > 0;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    const item = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (heading) {
      closeLists();
      const level = heading[1].length;
      html.push(`<h${level}>${escapeInline(heading[2])}</h${level}>`);
    } else if (item) {
      const depth = item[1].length >= 2 ? 2 : 1;
      const tag = /\d/.test(item[2]) ? 'ol' : 'ul';
      if (lists.length > depth) closeLists(depth);
      if (lists.length === depth && lists[depth - 1] !== tag) closeLists(depth - 1);
      if (lists.length < depth) { html.push(`<${tag}>`); lists.push(tag); li = false; }
      if (li) html.push('</li>');
      html.push(`<li>${escapeInline(item[3])}`);
      li = true;
    } else if (/^\s*\|/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      closeLists();
      html.push('<table>', `<thead><tr>${cells(line).map((c) => `<th>${escapeInline(c)}</th>`).join('')}</tr></thead>`, '<tbody>');
      i += 2;
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
        html.push(`<tr>${cells(lines[i].trim()).map((c) => `<td>${escapeInline(c)}</td>`).join('')}</tr>`);
      }
      i--;
      html.push('</tbody>', '</table>');
    } else if (line.startsWith('>')) {
      closeLists();
      html.push(`<blockquote><p>${escapeInline(line.replace(/^>\s?/, ''))}</p></blockquote>`);
    } else if (line.startsWith('<')) {
      closeLists();
      html.push(line);
    } else if (line === '') {
      if (!/^\s+([-*]|\d+\.)\s/.test(lines[i + 1] ?? '')) closeLists();
    } else if (lists.length && /^\s+\S/.test(lines[i])) {
      html.push(` ${escapeInline(line.trim())}`); // continuation of the open list item
    } else {
      closeLists();
      html.push(`<p>${escapeInline(line)}</p>`);
    }
  }
  closeLists();
  return html.join('\n');
}

/**
 * docs/kb/<slug>.<locale>.html — generated in the same run as the manual from the single
 * hand-written docs/kb/<slug>.md, with its shot markers resolved to self-contained base64
 * images, (for any locale but the base one) its bolded UI labels given a localized twin from
 * the glossary, and converted to HTML — the format sync-glpi-kb.mjs pushes verbatim into a
 * GLPI Knowledgebase Article's `content` field. Never overwrites the hand-written source it reads
 * from — that file stays Markdown and has no locale suffix. A Markdown twin,
 * `<slug>.<locale>.md`, is written next to it with the same content and relative image links.
 */
async function renderKbDoc(kbPath, kbRawWithShots, glossary, logoLine = '', manualParts = null, heroLine = '') {
  if (!kbPath) return;
  const toKbPath = (md) => md
    .replace(/\]\(assets\//g, `](../manual/${BASE_LOCALE}/assets/`)
    .replace(new RegExp(`\\]\\(\\.\\./${BASE_LOCALE}/assets/`, 'g'), `](../manual/${BASE_LOCALE}/assets/`);
  let body = heroLine ? `${toKbPath(heroLine)}\n\n${kbRawWithShots}` : kbRawWithShots;
  if (manualParts) {
    // MANUAL_KB_FULL: the KB carries the manual's own Setup walkthroughs, Usage and
    // Troubleshooting, so the KB doc must not also have hand-written copies of them.
    const own = [...body.matchAll(/^## (Usage|Troubleshooting|How to use|What's New)\s*$/gm)].map((m) => m[1]);
    if (own.length) {
      throw new Error(`MANUAL_KB_FULL=1 appends the manual's What's New, Usage and Troubleshooting to the KB; remove the KB doc's own "## ${own.join('", "## ')}" section(s)`);
    }
    body = [body.trimEnd(), ...manualParts.map(kbFromManual)].join('\n\n');
  }
  const localized = localizeLabels(body, glossary);
  const withImages = await inlineKbImages(localized, KB_DIR);
  // The logo line points at the manual's own assets/ (the manual pages sit next to it); the
  // KB doc lives in docs/kb/. Emitted as raw HTML, right-aligned, as the manual pages do.
  let logoHtml = '';
  if (logoLine) {
    const inlined = await inlineKbImages(logoLine.replace('](assets/', `](../manual/${BASE_LOCALE}/assets/`), KB_DIR);
    const src = inlined.match(/\((data:[^)]+)\)/)?.[1];
    if (src) logoHtml = `<div align="right"><img alt="logo" src="${src}"></div>\n`;
  }
  const slug = path.basename(kbPath, '.md');
  // Markdown twin of the HTML: same content, images left as relative links to the manual's
  // own PNGs instead of base64, for reading in the repo or uploading where Markdown is wanted.
  const mdLogo = logoLine ? `<div align="right">\n\n${toKbPath(logoLine)}\n\n</div>\n\n` : '';
  await fs.writeFile(path.join(KB_DIR, `${slug}.${LOCALE}.md`), (mdLogo + localized).replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', 'utf8');
  const target = path.join(KB_DIR, `${slug}.${LOCALE}.html`);
  await fs.writeFile(target, logoHtml + mdToHtml(withImages).trimEnd() + '\n', 'utf8');
  console.log(`${target} (+ .md): generated from ${kbPath} (${LOCALE}${glossary ? ', localized labels' : ''}${manualParts ? ', with the manual\'s What\'s New, Setup, Usage and Troubleshooting' : ''})`);
}

/**
 * Re-shape one manual section ({ title, md }) for the KB deliverable: one heading level
 * deeper under a "## <title>" of its own, section numbers dropped (the KB's own headings
 * are unnumbered, so "4.1.2" would point nowhere), links to other manual pages turned into
 * emphasised text (those files do not exist next to the KB article), and asset paths
 * re-pointed from the manual's directory to docs/kb/'s.
 */
function kbFromManual({ title, md, keepNumbers = false }) {
  // Release headings ("## 2.1.0 — date") are version numbers, not section numbers: keep them.
  const text = md
    .replace(/^(#{1,5}) (?:\d+(?:\.\d+)*\.? )?/gm, (whole, h) => (keepNumbers ? `#${whole}` : `#${h} `))
    .replace(/(?<!!)\[(?:\d+(?:\.\d+)* )?([^\]]+)\]\((?![a-z]+:)[^)]*\)/g, '*$1*')
    .replace(/\]\(assets\//g, `](../manual/${BASE_LOCALE}/assets/`);
  return `## ${title}\n\n${text.trim()}`;
}

const main = async () => {
  const { name, version, glpi } = await pluginInfo();
  const manifests = await loadManifests();
  await renumberAssetDirs(manifests);
  const logoLine = await placeManualLogo(process.env.PLUGIN_KEY ?? name);
  const date = new Date().toISOString().slice(0, 10);
  // The logo sits at the top, right-aligned on the page — the classic GitHub-README
  // div-wrap trick: a bare `<div align="right">` line opens its own single-line HTML block
  // per CommonMark and ends at the next blank line, so the markdown image paragraph after
  // it still gets processed normally (path resolved, uploaded to BookStack's gallery, etc.)
  // — only the wrapper tags are raw HTML, never the `<img>` itself, which is what broke last
  // time (a raw `<img src="data:...">` tag, not any raw HTML at all, is what BookStack drops).
  const logoBlock = logoLine ? `<div align="right">\n\n${logoLine}\n\n</div>` : '';
  // The "Generated for..." stamp moves to the bottom of each page, as a footer, instead of
  // sitting right under the title.
  const footer = `> ${S.banner(`${name} ${version}`, glpi, date)}`;

  // Shot markers are resolved once, here, on the raw KB text — before it's split into
  // sections — so the manual's Intro/Setup pull-through and the KB deliverable both get the
  // same embedded images from the same source text, rather than the manual leaking raw
  // `<!-- shot: ... -->` comments because only the KB doc's own render step resolved them.
  // Two variants because the two consumers sit in different directories (see
  // resolveKbShotMarkers's header comment for why the path prefix differs).
  const kbPath = await findKbFile();
  const kbSourceText = kbPath ? await fs.readFile(kbPath, 'utf8') : '';
  const kbRawForManual = kbPath ? resolveKbShotMarkers(kbSourceText, manifests, 'assets') : '';
  const kbRawForKb = kbPath ? resolveKbShotMarkers(kbSourceText, manifests, `../manual/${BASE_LOCALE}/assets`) : '';
  const kb = kbPath ? parseKbSections(kbRawForManual) : new Map();
  if (kbPath) {
    const emptyIntro = ['Description', 'Key benefits', 'Features list'].filter((h) => !stripHeading(kb.get(h)).trim());
    if (emptyIntro.length) {
      console.warn(
        `WARNING: ${path.basename(kbPath)} has no usable ${emptyIntro.map((h) => `"## ${h}"`).join(', ')} section, ` +
          `so the matching Introduction heading renders empty. Headings found: ${[...kb.keys()].join(', ') || '(none)'}. ` +
          'Rename a stale heading (e.g. "## Why this plugin?" → "## Key benefits") rather than leaving it. See Trap 29.',
      );
    }
  }
  const glossary = await loadLabelGlossary();
  // Every mention of a KB section below (and step prose from a chapter manifest, which was
  // authored once against the base locale's UI — Trap 15) is routed through this, not just
  // raw kb.get() calls, so "**Setup**" reads "**Setup (Configuración)**" everywhere it
  // appears, not only inside the KB deliverable itself.
  const localize = (text) => localizeLabels(text, glossary);

  // Chapters split between Setup (2.x) and Usage (3.x) by MANUAL_SETUP_SLUGS; manifest
  // order (not the env var's order) drives numbering within each section.
  const bySlug = new Map(manifests.map((m, i) => [m.slug, { m, assetDir: assetDirName(i + 1, m.slug) }]));
  for (const m of manifests) {
    if (profileOf(m) !== MAIN_PROFILE && !PROFILES.some((p) => p.key === profileOf(m))) {
      throw new Error(`chapter "${m.slug}" is for profile "${profileOf(m)}", which MANUAL_PROFILES does not list`);
    }
  }
  const allSetupChapters = manifests
    .filter((m) => SETUP_SLUGS.includes(m.slug))
    .map((m) => bySlug.get(m.slug));
  const setupChapters = allSetupChapters.filter(({ m }) => profileOf(m) === MAIN_PROFILE);
  // Non-main profiles, in MANUAL_PROFILES order, with the chapters captured as each of them.
  const otherProfiles = PROFILES.slice(1).map((p) => {
    const mine = manifests.filter((m) => profileOf(m) === p.key);
    const iface = mine.find((m) => m.interface)?.interface;
    return {
      ...p,
      usageTitle: iface === 'helpdesk' ? S.simplified(p.name) : S.usingAs(name, p.name),
      setup: allSetupChapters.filter(({ m }) => profileOf(m) === p.key),
      usage: mine.filter((m) => !SETUP_SLUGS.includes(m.slug)).map((m) => bySlug.get(m.slug)),
    };
  });
  // A profile chapter is laid out automatically; naming it in a *_GROUPS variable would put it twice.
  for (const env of ['MANUAL_USAGE_GROUPS', 'MANUAL_SETUP_GROUPS', 'MANUAL_REFERENCE_GROUPS']) {
    const listed = parseGroups(env).flatMap((g) => g.slugs);
    const clash = manifests.filter((m) => profileOf(m) !== MAIN_PROFILE && listed.includes(m.slug)).map((m) => m.slug);
    if (clash.length) throw new Error(`${env} lists profile chapter(s) ${clash.join(', ')} — they get their profile's own page automatically; remove them from ${env}`);
  }
  const referenceSlugs = REFERENCE_GROUPS.flatMap((g) => g.slugs).filter((s) => !s.startsWith('kb:'));
  const usageChapters = manifests
    .map((m, i) => ({ m, assetDir: assetDirName(i + 1, m.slug) }))
    .filter(({ m }) => profileOf(m) === MAIN_PROFILE && !SETUP_SLUGS.includes(m.slug) && !referenceSlugs.includes(m.slug));

  // Groups keep MANUAL_USAGE_GROUPS order; chapters inside a group keep manifest order.
  // Every Usage chapter must land in exactly one group — a chapter silently missing from
  // the manual is worse than a failed render.
  let usagePages;
  if (USAGE_GROUPS.length) {
    checkGroups('MANUAL_USAGE_GROUPS', USAGE_GROUPS, usageChapters.map(({ m }) => m.slug));
    usagePages = USAGE_GROUPS.map((g, i) => ({
      num: `${USAGE_NO}.${i + 1}`,
      title: g.title,
      label: `${USAGE_NO}.${i + 1} ${g.title}`,
      file: `0${USAGE_NO}-${i + 1}-usage.md`,
      chapters: usageChapters.filter(({ m }) => g.slugs.includes(m.slug)),
    }));
  } else {
    usagePages = [{ num: String(USAGE_NO), title: S.usage, label: `${USAGE_NO}. Usage`, file: USAGE_FILE, chapters: usageChapters }];
  }
  // One extra Usage page per non-main profile that has Usage chapters; their presence turns a
  // single Usage page into a split one (05-usage.md → 05-1-usage.md + 05-2-usage.md, ...).
  const profileUsage = otherProfiles.filter((p) => p.usage.length);
  if (profileUsage.length && !USAGE_GROUPS.length) {
    usagePages = [{ num: `${USAGE_NO}.1`, title: S.usage, label: `${USAGE_NO}.1 ${S.usage}`, file: `0${USAGE_NO}-1-usage.md`, chapters: usageChapters }];
  }
  for (const p of profileUsage) {
    const i = usagePages.length + 1;
    usagePages.push({
      num: `${USAGE_NO}.${i}`, title: p.usageTitle, label: `${USAGE_NO}.${i} ${p.usageTitle}`,
      file: `0${USAGE_NO}-${i}-usage.md`, chapters: p.usage, profile: p,
    });
  }

  // Setup items in their single-page order: the three built-in sections, then Setup chapters.
  // Each renders at a given number; the page layout (single or split) only picks the numbers.
  const setupKb = stripHeading(kb.get('Setup'));
  const kbSub = (name) => localize((setupKb.match(new RegExp(`### ${name}\\n([\\s\\S]*?)(?=\\n### |$)`))?.[1] ?? '').trim());
  const automaticActionsBlock = localize(stripHeading(kb.get('Automatic Actions')));
  const setupItems = [
    { slug: 'installation', title: 'Installation', render: (n) => [`## ${n} Installation`, kbSub('Installation')].join('\n\n') },
    {
      slug: 'configuration', title: 'Configuration', render: (n) => [
        `## ${n} Configuration`, kbSub('Configuration'),
        ...(automaticActionsBlock ? [`### ${n}.1 Automatic actions`, automaticActionsBlock] : []),
      ].join('\n\n'),
    },
    { slug: 'permissions', title: 'Permissions', render: (n) => [`## ${n} Permissions`, localize(stripHeading(kb.get('Permissions')))].join('\n\n') },
    ...setupChapters.map(({ m, assetDir }) => ({ slug: m.slug, title: m.title, render: (n) => renderChapter(m, assetDir, n, localize) })),
  ];
  let setupPages;
  if (SETUP_GROUPS.length) {
    checkGroups('MANUAL_SETUP_GROUPS', SETUP_GROUPS, setupItems.map((it) => it.slug));
    // "kb:<Heading>" items are extra sections, not part of the required set; an empty or
    // missing KB section throws rather than rendering a bare heading.
    const kbItem = (slug) => {
      const heading = slug.slice(3).trim();
      const body = localize(stripHeading(kb.get(heading)));
      if (!body) throw new Error(`MANUAL_SETUP_GROUPS: "${slug}" — the KB doc has no "## ${heading}" section, or it is empty`);
      return { slug, title: heading, render: (n) => [`## ${n} ${heading}`, body.replace(/^###\s+(.+)$/gm, '**$1**')].join('\n\n') };
    };
    setupPages = SETUP_GROUPS.map((g, i) => ({
      num: `4.${i + 1}`,
      label: `4.${i + 1} ${g.title}`,
      file: `04-${i + 1}-setup.md`,
      // Group order, not single-page order, so a group reads in the order it was written.
      items: g.slugs
        .map((slug) => (slug.startsWith('kb:') ? kbItem(slug) : setupItems.find((it) => it.slug === slug)))
        .map((it, k) => ({ ...it, num: `4.${i + 1}.${k + 1}` })),
    }));
  } else {
    setupPages = [{ num: '4', label: '4. Setup', file: '04-setup.md', items: setupItems.map((it, k) => ({ ...it, num: `4.${k + 1}` })) }];
  }
  // Same for Setup: one extra page per non-main profile with Setup chapters.
  const profileSetup = otherProfiles.filter((p) => p.setup.length);
  if (profileSetup.length && !SETUP_GROUPS.length) {
    setupPages = [{ ...setupPages[0], num: '4.1', label: `4.1 ${S.setup}`, file: '04-1-setup.md', items: setupItems.map((it, k) => ({ ...it, num: `4.1.${k + 1}` })) }];
  }
  for (const p of profileSetup) {
    const i = setupPages.length + 1;
    const title = S.setupFor(p.name);
    setupPages.push({
      num: `4.${i}`, label: `4.${i} ${title}`, file: `04-${i}-setup.md`, profile: p,
      items: p.setup.map(({ m, assetDir }, k) => ({ slug: m.slug, title: m.title, num: `4.${i}.${k + 1}`, render: (n) => renderChapter(m, assetDir, n, localize) })),
    });
  }
  const setupSplit = setupPages.length > 1;
  // Where a Setup section landed, for Scope's cross-links: "[4.2 Configuration](04-setup.md#42-configuration)".
  const setupLink = (slug) => {
    for (const p of setupPages) {
      const it = p.items.find((x) => x.slug === slug);
      if (it) return `[${it.num} ${it.title}](${p.file}${anchor(`${it.num} ${it.title}`)})`;
    }
    return '';
  };

  // Reference chapter (§5): one page per group, items are chapters (rendered like Usage ones)
  // or "kb:<Heading>" sections of the KB doc.
  let referencePages = [];
  if (HAS_REFERENCE) {
    checkGroups('MANUAL_REFERENCE_GROUPS', REFERENCE_GROUPS, referenceSlugs);
    referencePages = REFERENCE_GROUPS.map((g, i) => ({
      num: `5.${i + 1}`,
      label: `5.${i + 1} ${g.title}`,
      file: `05-${String(i + 1).padStart(2, '0')}-${fileSlug(g.title)}.md`,
      items: g.slugs.map((slug, k) => {
        const num = `5.${i + 1}.${k + 1}`;
        if (slug.startsWith('kb:')) {
          const heading = slug.slice(3).trim();
          const body = localize(stripHeading(kb.get(heading)));
          if (!body) throw new Error(`MANUAL_REFERENCE_GROUPS: "${slug}" — the KB doc has no "## ${heading}" section, or it is empty`);
          return { num, render: () => [`## ${num} ${heading}`, body.replace(/^###\s+(.+)$/gm, '**$1**')].join('\n\n') };
        }
        const { m, assetDir } = bySlug.get(slug);
        return { num, render: () => renderChapter(m, assetDir, num, localize) };
      }),
    }));
  }


  // ---- Hero image ---------------------------------------------------------
  // One representative screenshot on the first page of the manual and at the top of the KB.
  // A user-supplied docs/manual/<base-locale>/assets/hero.png always wins: it is hand-made
  // (often a composed or annotated view no single capture gives) and this script never
  // writes, captures over or deletes it. Without one, MANUAL_HERO="<chapter-slug>/<file-stem>"
  // picks a screenshot; unset, the first screenshot of the first Usage chapter is used, so a
  // manual with any screenshot never opens on text alone.
  let heroLine = '';
  const userHero = path.join(ROOT, BASE_LOCALE, 'assets', 'hero.png');
  if (existsSync(userHero)) {
    heroLine = `![${name}](${LOCALE === BASE_LOCALE ? 'assets' : `../${BASE_LOCALE}/assets`}/hero.png)`;
  } else {
    const pick = process.env.MANUAL_HERO?.trim();
    const all = manifests.map((m, i) => ({ m, dir: assetDirName(i + 1, m.slug) }));
    let found;
    if (pick) {
      const [slug, stem] = pick.split('/');
      const c = all.find(({ m }) => m.slug === slug);
      const sh = c?.m.steps.flatMap((st) => st.shots).find((x) => x.file === `${stem}.png`);
      if (!sh) throw new Error(`MANUAL_HERO '${pick}' has no matching chapter/screenshot`);
      found = { dir: c.dir, file: sh.file, alt: sh.caption ?? c.m.title };
    } else {
      for (const { m, dir } of all.filter(({ m }) => profileOf(m) === MAIN_PROFILE && !SETUP_SLUGS.includes(m.slug))) {
        const sh = m.steps.flatMap((st) => st.shots)[0];
        if (sh) { found = { dir, file: sh.file, alt: sh.caption ?? m.title }; break; }
      }
    }
    if (found) heroLine = `![${found.alt.replace(/[[\]]/g, '')}](assets/${found.dir}/${found.file})`;
  }

  // ---- 1. Introduction ----------------------------------------------------
  const introDoc = [
    `# 1. ${S.intro}`,
    '',
    logoBlock,
    '',
    heroLine,
    '',
    `## 1.1 What ${name} does`,
    '',
    localize(stripHeading(kb.get('Description'))),
    '',
    '## 1.2 Key benefits',
    '',
    localize(stripHeading(kb.get('Key benefits'))),
    '',
    '## 1.3 Features',
    '',
    localize(stripHeading(kb.get('Features list'))),
    '',
    footer,
    '',
  ].join('\n');

  // ---- 2. What's New (hand-written, never overwritten) ------------------
  // Hand-written source lives at _whats-new.md (never overwritten by this script);
  // 02-whats-new.md itself is the generated file this section produces — reading it back
  // as an input would duplicate the banner/see-also block on every re-render. Empty/missing
  // source (nothing shipped yet) renders as a placeholder rather than an empty page.
  const whatsNewRaw = (await readIfPresent(path.join(OUT, '_whats-new.md'))).trim();
  // A client-facing "What's New" reports releases, not every internal beta bump — an entry
  // titled "## 2.0.0-beta14 - 21/08/2026" is dev bookkeeping, not something a reader of the
  // manual should see as if it shipped. Every dated section header other than "## Unreleased"
  // must name an actual release version; a prerelease-tagged one means its bullets belong
  // folded into "## Unreleased" until the real release, not given their own dated heading.
  // Same PRERELEASE_RE as the plugin-version gate below, applied per-heading instead of once.
  for (const m of whatsNewRaw.matchAll(/^##\s+(\S+)(?:\s|$)/gm)) {
    const heading = m[1];
    if (heading.toLowerCase() === 'unreleased') continue;
    if (PRERELEASE_RE.test(heading)) {
      throw new Error(
        `_whats-new.md has a dated section for prerelease version "${heading}" — ` +
        `beta/alpha/rc/dev bumps must stay folded into "## Unreleased" until the actual ` +
        `release, not get their own dated heading (Trap 21 in SKILL.md). Merge its bullets ` +
        `into "## Unreleased" and remove this heading.`,
      );
    }
  }
  const whatsNewBody = localize(whatsNewRaw);
  const whatsNewDoc = [
    `# 2. ${S.whatsNew}`,
    '',
    logoBlock,
    '',
    whatsNewBody || '_Nothing to report yet._',
    '',
    footer,
    '',
  ].join('\n');

  // ---- 3. Scope (which GLPI elements the plugin touches) -------------------
  const impactedNamesOnly = namesOnly(kb.get('Impacted GLPI items'));
  let scopeDoc = [
    `# 3. ${S.scope}`,
    '',
    logoBlock,
    '',
    `Reference only — see [4. Setup](${setupPages[0].file}) for how to configure each of these.`,
    '',
  ];
  // "## 3.1 Definitions" only appears when the KB doc has a "Definitions" section —
  // one entry per plugin-specific concept that doesn't exist in stock GLPI (a type, status,
  // mode, or role the plugin itself introduces). Required whenever such a concept is named
  // anywhere else in the manual; the definition must come from the plugin's own docs/code/
  // comments, never invented — same rule as the UI-label glossary (see authoring-and-output.md).
  const definitionsBlock = localize(stripHeading(kb.get('Definitions')));
  if (definitionsBlock) scopeDoc.push('## 3.1 Definitions', '', definitionsBlock, '');
  const scopeOffset = definitionsBlock ? 1 : 0;
  scopeDoc.push(
    `## 3.${1 + scopeOffset} Assets, management & administration items`,
    '',
    // Demote the KB's own nested "### Assets"/"### Management" subheadings to bold labels —
    // they're one level too deep to be their own numbered heading under this section.
    localize((stripHeading(kb.get('Impacted GLPI items')) || impactedNamesOnly).replace(/^###\s+(.+)$/gm, '**$1**')),
    '',
    `## 3.${2 + scopeOffset} Automatic actions`,
    '',
    localize(stripHeading(kb.get('Automatic Actions'))) || '_None._',
    '',
    `See ${setupLink('configuration')}.`,
    '',
    `## 3.${3 + scopeOffset} Notifications`,
    '',
    localize(stripHeading(kb.get('Notifications'))) || '_None._',
    '',
    `## 3.${4 + scopeOffset} Rules`,
    '',
    localize(stripHeading(kb.get('Rules'))) || '_None._',
    '',
    `## 3.${5 + scopeOffset} Permissions`,
    '',
    localize(stripHeading(kb.get('Permissions'))) || '_None._',
    '',
    `See ${setupLink('permissions')}.`,
    '',
    // What each other profile gets to see and do is documented on its own pages.
    ...(otherProfiles.length ? [
      `**${S.profilePages}**`,
      '',
      ...otherProfiles.flatMap((p) => [...setupPages, ...usagePages]
        .filter((pg) => pg.profile?.key === p.key)
        .map((pg) => `- ${p.name}: [${pg.label}](${pg.file})`)),
      '',
    ] : []),
  );
  // "## 3.<n> Other elements" is a catch-all for anything the plugin generates that doesn't
  // fit the five fixed categories above — a dashboard, a widget, a context-menu entry, a
  // search option, a timeline item, anything. Optional like Definitions: omitted entirely
  // when the KB doc has no "## Other Elements" section, so a plugin that adds nothing beyond
  // the fixed categories doesn't get a padded "_None._" heading.
  const otherElementsBlock = localize(stripHeading(kb.get('Other Elements')));
  if (otherElementsBlock) scopeDoc.push(`## 3.${6 + scopeOffset} Other elements`, '', otherElementsBlock, '');
  scopeDoc.push(footer, '');
  scopeDoc = scopeDoc.join('\n');

  // ---- 4. Setup -------------------------------------------------------------
  // Split mode: each page is its own 4.N section and its items are 4.N.k.
  const setupDocs = Object.fromEntries(setupPages.map((p) => [p.file, [
    setupSplit ? `# ${p.label}` : `# 4. ${S.setup}`,
    logoBlock,
    ...p.items.map((it) => it.render(it.num)),
    footer,
  ].join('\n\n')]));

  // ---- 5. Reference (optional, e.g. Suppliers) ---------------------------
  const referenceDocs = Object.fromEntries(referencePages.map((p) => [p.file, [
    `# ${p.label}`,
    logoBlock,
    ...p.items.map((it) => it.render()),
    footer,
  ].join('\n\n')]));

  // ---- Usage ---------------------------------------------------------
  // "## 5.1 How to use" only appears when the KB doc actually has content for it — an
  // empty heading with nothing under it (docs/kb/*.md has no "## How to use" section) reads
  // as broken, not merely brief, so it's dropped entirely and the chapter steps take over
  // the numbering from 5.1 instead of 5.2.
  const howToUse = localize(stripHeading(kb.get('How to use')));
  // Split mode: each page is its own 5.N section, chapters inside it are 5.N.k, and "How to
  // use" leads the first page unnumbered so it doesn't shift every chapter number.
  const split = usagePages.length > 1 || USAGE_GROUPS.length > 0;
  const usageDocs = Object.fromEntries(usagePages.map((p, pi) => {
    const lead = howToUse && pi === 0
      ? (split ? ['## How to use', '', howToUse, ''] : [`## ${USAGE_NO}.1 How to use`, '', howToUse, ''])
      : [];
    const offset = !split && howToUse ? 2 : 1;
    const doc = [
      split ? `# ${p.label}` : `# ${USAGE_NO}. ${S.usage}`,
      '',
      logoBlock,
      '',
      ...lead,
      ...p.chapters.map(({ m, assetDir }, i) => renderChapter(m, assetDir, split ? `${p.num}.${i + 1}` : `${USAGE_NO}.${i + offset}`, localize)),
      '',
      footer,
      '',
    ].join('\n');
    return [p.file, doc];
  }));

  // ---- 6. Troubleshooting (hand-written, never overwritten) ------------
  // Hand-written source lives at _troubleshooting.md (never overwritten by this script);
  // 06-troubleshooting.md itself is the generated file this section produces — reading it
  // back as an input would duplicate the banner/see-also block on every re-render.
  const troubleshootingBody = localize((
    await readIfPresent(path.join(OUT, '_troubleshooting.md'))
    || await readIfPresent(path.join(OUT, '4-troubleshooting.md')) // legacy pre-split filename
  ).replace(/^##\s+Troubleshooting\s*\n/, '').trim());
  const troubleshootingDoc = [
    `# ${TROUBLE_NO}. Troubleshooting`,
    '',
    logoBlock,
    '',
    troubleshootingBody,
    '',
    footer,
    '',
  ].join('\n');

  const files = {
    '01-intro.md': introDoc,
    '02-whats-new.md': whatsNewDoc,
    '03-scope.md': scopeDoc,
    ...setupDocs,
    ...referenceDocs,
    ...usageDocs,
    [TROUBLE_FILE]: troubleshootingDoc,
  };

  // Switching between single and split Setup/Usage (or changing the group count) must not leave
  // the other layout's pages behind — sync-bookstack.mjs would publish them as live pages.
  for (const f of await fs.readdir(OUT)) {
    if (/^(?:0(?:4-(?:\d+-)?setup|[56]-(?:\d+-)?usage|[67]-troubleshooting)|05-\d{2}-[a-z0-9-]+)\.md$/.test(f) && !(f in files)) await fs.unlink(path.join(OUT, f));
  }

  for (const [filename, content] of Object.entries(files)) {
    const target = path.join(OUT, filename);
    await fs.writeFile(target, content.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', 'utf8');
  }

  // Private plugins (MANUAL_KB_FULL=1): the KB carries the manual's walkthroughs too.
  const kbManualParts = process.env.MANUAL_KB_FULL === '1' ? [
    // Release notes first, right after the KB's own reference sections: a reader of the
    // KB article wants to know what changed as much as a reader of the manual does.
    ...(whatsNewBody ? [{ title: S.whatsNew, md: whatsNewBody, keepNumbers: true }] : []),
    ...(allSetupChapters.length ? [{
      title: S.setupScreens,
      md: allSetupChapters.map(({ m, assetDir }) => renderChapter(m, assetDir, '0', localize)).join('\n\n'),
    }] : []),
    ...(referencePages.length ? [{
      title: REFERENCE_TITLE,
      md: referencePages.map((p) => [
        `## ${p.label.replace(/^[\d.]+ /, '')}`,
        ...p.items.map((it) => it.render().replace(/^(#{1,5}) (?:\d+(?:\.\d+)*\.? )?/gm, (w, h) => `#${h} `)),
      ].join('\n\n')).join('\n\n'),
    }] : []),
    {
      title: S.usage,
      md: usagePages.map((p) => [
        split ? `## ${p.title}` : '',
        ...p.chapters.map(({ m, assetDir }) => renderChapter(m, assetDir, '0', localize).replace(/^#/gm, split ? '##' : '#')),
      ].join('\n\n')).join('\n\n'),
    },
    ...(troubleshootingBody ? [{ title: S.troubleshooting, md: troubleshootingBody.replace(/^#/gm, '#') }] : []),
  ] : null;
  await renderKbDoc(kbPath, kbRawForKb, glossary, logoLine, kbManualParts, heroLine);

  const shots = manifests.reduce((n, m) => n + m.steps.reduce((k, s) => k + s.shots.length, 0), 0);
  console.log(`${OUT}: ${Object.keys(files).length} files (${Object.keys(files).map((f) => f.replace(/\.md$/, '')).join(', ')}), ${manifests.length} chapters, ${shots} screenshots, ${LOCALE}`);
};

main().catch((err) => {
  console.error(String(err.message ?? err));
  process.exit(1);
});
