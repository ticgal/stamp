#!/usr/bin/env node
/**
 * sync-bookstack.mjs
 *
 * Pushes the generated manual files (plus their screenshots) into BookStack as one page
 * per file, creating the Shelf/Book/Pages the first time and updating the *same* pages on
 * every later run. Meant to be step 5 of the manual pipeline:
 *
 *   restore fixture → playwright test → render-manual.mjs → (pandoc) → sync-bookstack.mjs
 *
 * Structure in BookStack:
 *   Shelf   = visibility tier         e.g. "Essential GLPI Plugins" / "Xtended GLPI Plugins"
 *   Book    = plugin                  e.g. "DomainManager"     (one per plugin)
 *   Chapter = automatic, structural  "Getting Started" (Intro, What's New, Scope, Setup) +
 *             (see isMultiPage()/     "Using <Book title>" (Usage, Troubleshooting) when
 *             chapterNameFor())       Setup or Usage is multi-page (04-N-*.md / 05-N-*.md),
 *                                     otherwise six flat pages with no chapters at all — see
 *                                     those functions' header comment. --chapter is a
 *                                     separate, manual override (every page from this run
 *                                     under one single named chapter instead), mutually
 *                                     exclusive with the automatic two-chapter split.
 *   Page    = one per manual file — any `NN-name.md` in --manual-dir, sorted numerically
 *             (render-manual.mjs currently emits one file per chapter — 01-intro,
 *             02-whats-new, 03-scope, 04-setup, 05-N-<slug> per Usage chapter,
 *             06-troubleshooting — but this isn't hardcoded to any fixed count or split: a
 *             plugin with a 7th chapter, a future 07-*.md, or a differently-split Usage is
 *             picked up with no script change).
 *             Each page is titled from that file's own `# N. Title` heading.
 *
 * Requires Node 18+ (native fetch).
 *
 * Env vars: see the "BookStack sync" section in manual.env.example. This is a Node
 * script, not bash, so it can't source manual.env itself — run it via the wrapper,
 * which sources manual.env then execs this file:
 *
 *   ./tools/manual-generator/sync-bookstack.sh   # defaults: PLUGIN_KEY, MANUAL_LOCALE, docs/manual/<locale>
 *        [--plugin domainmanager] [--locale en_GB] [--manual-dir docs/manual/en_GB]
 *        [--chapter "User Manual"]   # optional, omit to put the pages directly in the book
 *        [--reset]                  # delete every existing page/chapter in the book first
 *
 * Every normal run already prunes pages whose source `NN-name.md` file no longer exists
 * (e.g. a chapter renumbering) — no flag needed, it just diffs the cached filenames against
 * what's on disk and deletes the ones that dropped out before pushing the current set.
 *
 * --reset is a rarer, heavier fallback: a full wipe of every page/chapter in the book plus
 * the map entry, for when the map itself is corrupt/lost rather than just one file renamed.
 * Book/shelf themselves are kept.
 *
 * --manual-dir must be the locale directory produced by render-manual.mjs (the one
 * containing its numbered `NN-name.md` files and assets/).
 *
 * Limits worth knowing about:
 *   - Request body = manual text + every embedded screenshot, base64-encoded
 *     (~33% bigger than the PNGs themselves). A large manual can trip PHP's
 *     upload_max_filesize/post_max_size or a reverse proxy's body-size limit —
 *     raise those on the BookStack server if you get a 413.
 *   - Default API rate limit is 180 req/min per user (API_REQUESTS_PER_MIN in
 *     BookStack's own .env) — a non-issue for one manual per run.
 */

import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

// This script's own version counter — independent of render-manual.mjs/manual-recorder.ts/
// glpi.ts/playwright.config.ts's shared ASSET_VERSION (Trap 18), since sync-bookstack.mjs is
// a separate, optional pipeline step a plugin may or may not run. Bump whenever this file's
// *behavior* changes, same policy as the other four: a project's copy drifting silently is
// exactly what a mismatched number here is meant to catch. Compare against the skill's
// current copy (references/bookstack-sync.md/SKILL.md) when debugging something that "should
// already be fixed."
//   1 — book cover/description/GLPI-version-tag sync, chapter grouping via --chapter,
//       stale-page pruning, --reset
//   2 — automatic two-chapter grouping ("Getting Started"/"Using <Book title>") once Setup or
//       Usage is split into multiple files, replacing a per-plugin CHAPTER_GROUPING env var
//       that never shipped; fixes a bug where clearing a page's chapter by sending
//       `chapter_id: 0` 404s against BookStack's API ("No query results for model Chapter 0")
//       instead of being accepted, which had silently duplicated every page in the book
//   3 — no default shelf: BOOKSTACK_SHELF_NAME is required ("Essential GLPI Plugins" or
//       "Xtended GLPI Plugins"); a copy still defaulting to the retired shared "GLPI Plugins"
//       shelf would publish onto a shelf that no longer applies
//   4 — --plugin/--locale/--manual-dir default to PLUGIN_KEY / MANUAL_LOCALE / MANUAL_ROOT/<locale>
//       from manual.env; the plain script runs the usual sync
export const ASSET_VERSION = 4;

// ---- config from environment --------------------------------------------

const {
  BOOKSTACK_URL,
  BOOKSTACK_TOKEN_ID,
  BOOKSTACK_TOKEN_SECRET,
  BOOKSTACK_SHELF_NAME,
  PLUGIN_LOGO,
  PLUGIN_TAGLINE,
  GLPI_VERSION,
} = process.env;

for (const [k, v] of Object.entries({ BOOKSTACK_URL, BOOKSTACK_TOKEN_ID, BOOKSTACK_TOKEN_SECRET, BOOKSTACK_SHELF_NAME })) {
  if (!v) throw new Error(`Missing env var ${k} — check manual.env is sourced before running this`);
}

// Two-chapter grouping (the "talent" pattern) vs. six flat pages is a binary structural
// decision, not something to expose as a per-run flag/env var: a plugin whose Setup and
// Usage are both single short pages gets six flat pages in the book; a plugin where either
// one was split into multiple files (Setup: 04-1-*.md.. / Usage: 05-1-*.md..) gets exactly
// two chapters instead —
//   "Getting Started" — 01-intro.md, 02-whats-new.md, 03-scope.md, every 04-*.md (Setup)
//   "Using <Book title>" — every 05-*.md (Usage), 06-troubleshooting.md
// — the reader's own workflow, not the manual's file numbering: everything needed before
// touching the plugin (what it is, what changed, what it touches, how it's configured) vs.
// everything about actually using it day to day. Detected from the files actually on disk,
// so it tracks a plugin's manual structure automatically as it grows into (or shrinks out
// of) a multi-page Setup/Usage — see docs/manual/talent/... for the precedent this mirrors.
function isMultiPage(files, prefix) {
  return files.filter((f) => f.startsWith(prefix)).length > 1;
}

function chapterNameFor(filename, bookTitle) {
  if (/^0[1-4]-/.test(filename) || (/^05-\d{2}-/.test(filename) && !filename.endsWith('-usage.md'))) return 'Getting Started';
  return `Using ${bookTitle}`;
}

const BOOLEAN_FLAGS = new Set(['reset']);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (BOOLEAN_FLAGS.has(key)) {
      out[key] = true;
    } else {
      out[key] = argv[++i];
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
// Defaults come from manual.env, so the plain script does the usual sync; the flags only
// override them (another locale, another manual folder).
args.plugin ??= process.env.PLUGIN_KEY;
args.locale ??= process.env.MANUAL_LOCALE ?? process.env.MANUAL_BASE_LOCALE ?? 'en_GB';
args['manual-dir'] ??= path.join(process.env.MANUAL_ROOT ?? path.join('docs', 'manual'), args.locale);
if (!args.plugin) {
  console.error('Usage: [--plugin <slug>] [--locale <en_GB>] [--manual-dir <docs/manual/en_GB>] [--chapter "..."]'
    + ' — --plugin defaults to PLUGIN_KEY from manual.env, which is not set');
  process.exit(1);
}

// render-manual.mjs's own naming convention — any count, not locked to today's 4 chapters.
const MANUAL_FILE_RE = /^\d{2,}-[\w-]+\.md$/;

async function listManualFiles(manualDir) {
  const names = existsSync(manualDir) ? await readdir(manualDir) : [];
  return names.filter((n) => MANUAL_FILE_RE.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

// Shared across locales for one plugin: docs/manual/.bookstack-map.json
const MAP_FILE = path.join(path.dirname(args['manual-dir']), '.bookstack-map.json');

// ---- tiny BookStack API client --------------------------------------------

async function bs(pathname, { method = 'GET', body } = {}) {
  const res = await fetch(`${BOOKSTACK_URL}/api${pathname}`, {
    method,
    headers: {
      Authorization: `Token ${BOOKSTACK_TOKEN_ID}:${BOOKSTACK_TOKEN_SECRET}`,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`BookStack ${method} ${pathname} -> ${res.status} ${res.statusText}: ${await res.text()}`);
  }
  return res.status === 204 ? null : res.json();
}

// Book metadata (image, description, tags) requires multipart/form-data — BookStack's own
// docs say the JSON PUT used for name/description/tags-only updates also accepts `image` as
// a file field when sent as multipart, so this replaces bs() for that one endpoint rather
// than running two separate requests.
async function bsMultipart(pathname, { method = 'POST', fields = {}, files = {} } = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) form.set(k, v);
  for (const [k, { buffer, filename }] of Object.entries(files)) {
    form.set(k, new Blob([buffer]), filename);
  }
  const res = await fetch(`${BOOKSTACK_URL}/api${pathname}`, {
    method,
    headers: { Authorization: `Token ${BOOKSTACK_TOKEN_ID}:${BOOKSTACK_TOKEN_SECRET}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`BookStack ${method} ${pathname} (multipart) -> ${res.status} ${res.statusText}: ${await res.text()}`);
  }
  return res.status === 204 ? null : res.json();
}

// One GLPI tag per major version the plugin declares support for — reads setup.php's
// PLUGIN_*_MIN_GLPI/MAX_GLPI defines directly (a plugin spanning e.g. 11.0.0 to 12.9.9 gets
// both "GLPI: 11" and "GLPI: 12", never one tag per point release). Falls back to the single
// major from manual.env's GLPI_VERSION — the dev instance's own version — only when setup.php
// can't be read or doesn't declare a range, so the book still gets tagged with something.
//
// GLPI's own core (Plugin::checkGlpiVersion()) treats MAX_GLPI as an EXCLUSIVE upper bound —
// version_compare($glpiVersion, $infos['max'], '<') — so a plugin is only actually compatible
// with versions strictly below MAX_GLPI. A MAX_GLPI of e.g. "12.0.0" therefore does NOT mean
// major 12 is supported (no 12.x version is < 12.0.0); "12.9.9" does, since 12.0.0 through
// 12.9.8 all qualify. Mirror that here: drop the max major from the tag list when max's
// minor.patch is exactly 0.0 (nothing in that major qualifies), keep it otherwise.
async function resolveGlpiMajors() {
  let setup;
  try {
    setup = await readFile('setup.php', 'utf8');
  } catch {
    return GLPI_VERSION ? [GLPI_VERSION.split('.')[0]] : [];
  }
  const min = setup.match(/PLUGIN_\w+_MIN_GLPI'\s*,\s*'([\d.]+)/)?.[1];
  const max = setup.match(/PLUGIN_\w+_MAX_GLPI'\s*,\s*'([\d.]+)/)?.[1];
  if (!min || !max) return GLPI_VERSION ? [GLPI_VERSION.split('.')[0]] : [];
  const minMajor = Number(min.split('.')[0]);
  const [maxMajor, maxMinor = '0', maxPatch = '0'] = max.split('.');
  const maxIsWholeMajor = Number(maxMinor) === 0 && Number(maxPatch) === 0;
  const upperMajor = maxIsWholeMajor ? Number(maxMajor) - 1 : Number(maxMajor);
  const majors = [];
  for (let m = minMajor; m <= upperMajor; m++) majors.push(String(m));
  return majors;
}

// First sentence of the KB doc's "## Description" section — same fallback pattern as
// render-manual.mjs's own findKbFile(), but read directly since this script doesn't share
// that module.
async function fallbackTagline() {
  const kbDir = path.join('docs', 'kb');
  let files;
  try {
    files = (await readdir(kbDir)).filter((f) => f.endsWith('.md') && !/\.[a-z]{2,3}(?:_[A-Z]{2,3})?\.md$/.test(f));
  } catch {
    return '';
  }
  if (files.length !== 1) return '';
  const raw = await readFile(path.join(kbDir, files[0]), 'utf8');
  const section = raw.match(/^##\s+Description\s*\n([\s\S]*?)(?=\n##\s|$)/m)?.[1] ?? '';
  return section.trim().split(/(?<=[.!?])\s+/)[0]?.replace(/\n/g, ' ') ?? '';
}

// Applies book-level metadata (name, description, GLPI-version tag, cover image) via one
// multipart PUT — cheap enough to run on every sync so an out-of-band edit in BookStack
// (someone renaming the book by hand) gets overwritten back to the source of truth, same
// as the existing name-sync PUT this replaces.
async function syncBookMetadata(bookId, { name, glpiMajors }) {
  const tagline = PLUGIN_TAGLINE || (await fallbackTagline());
  const tagFields = {};
  glpiMajors.forEach((major, i) => {
    tagFields[`tags[${i}][name]`] = 'GLPI';
    tagFields[`tags[${i}][value]`] = major;
  });
  const fields = {
    name,
    ...(tagline ? { description: tagline } : {}),
    ...tagFields,
  };
  const files = {};
  // PLUGIN_LOGO wins if set; otherwise reuse whatever render-manual.mjs's placeManualLogo()
  // resolved from the multimedia-branch fallback, so this sync doesn't need to duplicate that
  // lookup (this always runs after render-manual.mjs). Crucially, this must be
  // logo-original.png, not assets/logo.png: the latter is the 96x96 mark shrunk for the
  // per-page mark, and using it as the book cover puts a blurry, tiny image on the shelf
  // view. logo-original.png holds the untouched source bytes placeManualLogo() saves before
  // downscaling anything — fall back to the shrunk mark only for a manual dir rendered by a
  // render-manual.mjs older than ASSET_VERSION 11 (predates logo-original.png existing), so
  // an old render doesn't silently drop the cover.
  const logoPath = PLUGIN_LOGO && existsSync(PLUGIN_LOGO)
    ? PLUGIN_LOGO
    : existsSync(path.join(args['manual-dir'], 'assets', 'logo-original.png'))
      ? path.join(args['manual-dir'], 'assets', 'logo-original.png')
      : path.join(args['manual-dir'], 'assets', 'logo.png');
  if (existsSync(logoPath)) {
    files.image = { buffer: await readFile(logoPath), filename: 'logo.png' };
  }
  await bsMultipart(`/books/${bookId}`, { method: 'PUT', fields, files });
}

async function findByName(pathname, name, extraFilter = {}) {
  const params = new URLSearchParams({ count: '1', 'filter[name]': name });
  for (const [k, v] of Object.entries(extraFilter)) params.set(`filter[${k}]`, v);
  const { data } = await bs(`${pathname}?${params}`);
  return data?.[0]?.id ?? null;
}

async function getOrCreateShelf(name) {
  const existing = await findByName('/shelves', name);
  if (existing) return existing;
  const created = await bs('/shelves', { method: 'POST', body: { name, books: [] } });
  return created.id;
}

// The shelf owns the relationship: a book is attached by PUTting the shelf's
// `books` array, not by setting anything on the book itself.
async function ensureBookOnShelf(shelfId, bookId) {
  const shelf = await bs(`/shelves/${shelfId}`);
  const currentIds = (shelf.books ?? []).map((b) => b.id);
  if (currentIds.includes(bookId)) return;
  await bs(`/shelves/${shelfId}`, { method: 'PUT', body: { books: [...currentIds, bookId] } });
}

async function getOrCreateBook(name, shelfId) {
  const existing = await findByName('/books', name);
  if (existing) {
    await ensureBookOnShelf(shelfId, existing);
    return existing;
  }
  const created = await bs('/books', { method: 'POST', body: { name } });
  await ensureBookOnShelf(shelfId, created.id);
  return created.id;
}

// Deletes every page and chapter currently in the book (contents tree includes both
// top-level pages and chapters-with-nested-pages). Used by --reset to recover from a
// stale map that left orphaned/duplicate pages behind after a renumbering.
async function deleteAllBookContents(bookId) {
  const { contents = [] } = await bs(`/books/${bookId}`);
  for (const item of contents) {
    if (item.type === 'chapter') {
      for (const page of item.pages ?? []) {
        await bs(`/pages/${page.id}`, { method: 'DELETE' });
        console.log(`Deleted page ${page.id} (${page.name})`);
      }
      await bs(`/chapters/${item.id}`, { method: 'DELETE' });
      console.log(`Deleted chapter ${item.id} (${item.name})`);
    } else {
      await bs(`/pages/${item.id}`, { method: 'DELETE' });
      console.log(`Deleted page ${item.id} (${item.name})`);
    }
  }
}

async function getOrCreateChapter(bookId, name) {
  const existing = await findByName('/chapters', name, { book_id: bookId });
  if (existing) return existing;
  const created = await bs('/chapters', { method: 'POST', body: { book_id: bookId, name } });
  return created.id;
}

// Updates the cached page id if it still exists; falls back to creating a fresh page
// if it was deleted in BookStack since the last run (map going stale otherwise).
async function putOrCreatePage(cachedId, { bookId, chapterId, name, markdown }) {
  if (cachedId) {
    try {
      // chapter_id moves an existing page into a chapter; without resending it here, a page
      // created before the manual grew into two chapters (or before a file's chapter
      // changed) would never actually move once BookStack's cached id short-circuits to PUT.
      // Omitted entirely
      // when null: BookStack 404s ("No query results for model Chapter 0") on a literal 0 or
      // any other non-existent id, it does not treat that as "clear the chapter" — so there
      // is no supported way here to move a page already in a chapter back to top-level.
      const updated = await bs(`/pages/${cachedId}`, {
        method: 'PUT',
        body: { name, markdown, ...(chapterId ? { chapter_id: chapterId } : {}) },
      });
      console.log(`Updated page ${cachedId} (slug: ${updated.slug})${chapterId ? `, chapter ${chapterId}` : ''}`);
      return { id: cachedId, slug: updated.slug };
    } catch (err) {
      if (!String(err.message).includes('404')) throw err;
      console.warn(`page ${cachedId} no longer exists in BookStack — recreating`);
    }
  }
  const created = await bs('/pages', {
    method: 'POST',
    body: { book_id: bookId, ...(chapterId ? { chapter_id: chapterId } : {}), name, markdown },
  });
  console.log(`Created page ${created.id} (slug: ${created.slug}) in book ${bookId}${chapterId ? `, chapter ${chapterId}` : ''}`);
  return { id: created.id, slug: created.slug };
}

// ---- inline local screenshots as base64 data URIs -------------------------

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

async function inlineImages(markdown, baseDir) {
  // Matches ![alt](relative/path.png) — skips anything already http(s):// or data:
  const imgRe = /!\[([^\]]*)\]\((?!https?:|data:)([^)\s]+)\)/g;
  let out = '';
  let last = 0;
  for (const m of markdown.matchAll(imgRe)) {
    const [full, alt, relPath] = m;
    const abs = path.resolve(baseDir, relPath);
    const mime = MIME[path.extname(abs).toLowerCase()];
    out += markdown.slice(last, m.index);
    if (mime && existsSync(abs)) {
      const b64 = (await readFile(abs)).toString('base64');
      out += `![${alt}](data:${mime};base64,${b64})`;
    } else {
      out += full; // leave untouched — already remote, or file genuinely missing
    }
    last = m.index + full.length;
  }
  out += markdown.slice(last);
  return out;
}

// ---- main -------------------------------------------------------------

// First line of each generated file is always `# N. Title` (render-manual.mjs's own
// heading convention) — reuse it as the page name so BookStack's page list reads the
// same way the manual itself does, instead of one undifferentiated blob.
function pageTitleFrom(markdown, fallback) {
  return markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? fallback;
}

// BookStack renders the page's own `name` as an on-page heading above the content, so
// pushing the source's leading `# N. Title` line as part of the body duplicates the title
// visually. Strip just that first H1 (and the blank line after it) — every deeper heading
// stays, since only the top-level title is BookStack's job to render.
function stripLeadingTitle(markdown) {
  return markdown.replace(/^#\s+.+\n+/, '');
}

// render-manual.mjs cross-links the 6 files with plain relative filenames
// (`[5. Usage](05-usage.md)`, `[4.2 Configuration](04-setup.md#42-configuration)`), which
// is correct for the Markdown/pandoc/PDF path but 404s in BookStack — each file becomes
// its own page at a `/books/<book-slug>/page/<page-slug>` URL, not a same-named file next
// to it. The heading anchor (`#22-configuration`) doesn't survive either: BookStack
// generates its own `#bkmrk-...` ids from the rendered heading text, unrelated to the
// source Markdown's anchor slug. Fixing the 404 (link resolves to the right page) matters
// more than preserving the in-page scroll position, so the anchor is dropped rather than
// guessed at.
const INTERNAL_LINK_RE = /\]\((\d{2,}-[\w-]+\.md)(?:#[-\w]+)?\)/g;

function resolveInternalLinks(markdown, fileToUrl) {
  return markdown.replace(INTERNAL_LINK_RE, (full, file) => (fileToUrl[file] ? `](${fileToUrl[file]})` : full));
}

async function main() {
  const manualDir = args['manual-dir'];
  const files = await listManualFiles(manualDir);
  if (!files.length) throw new Error(`No numbered manual files (NN-name.md) found in ${manualDir}`);

  const map = existsSync(MAP_FILE) ? JSON.parse(await readFile(MAP_FILE, 'utf8')) : {};
  const key = `${args.plugin}:${args.locale}`;
  const entry = map[key];

  // Same PLUGIN_NAME override render-manual.mjs uses for the manual's own banner text —
  // args.plugin (the directory/slug, e.g. "moresecurity") stays the map key so renaming
  // the display name later doesn't orphan the existing book.
  const bookTitle = process.env.PLUGIN_NAME ?? args.plugin;
  const glpiMajors = await resolveGlpiMajors();

  const shelfId = entry?.shelf_id ?? (await getOrCreateShelf(BOOKSTACK_SHELF_NAME));
  let bookId = entry?.book_id;
  if (!bookId) bookId = await getOrCreateBook(bookTitle, shelfId);

  if (args.reset && bookId) {
    await deleteAllBookContents(bookId);
    delete map[key]; // drop stale page/chapter ids so this run recreates everything
  }
  const resetEntry = args.reset ? undefined : entry;

  // Keep the book's name/description/tag/image in sync with source on every run — e.g. this
  // plugin's book was created before PLUGIN_NAME was set and needed renaming by hand.
  await syncBookMetadata(bookId, { name: bookTitle, glpiMajors });

  // Two chapters (Getting Started / Using <Book title>) when Setup or Usage is multi-page,
  // otherwise six flat pages — see isMultiPage()/chapterNameFor()'s header comment. --chapter
  // (put every page from this run under one single named chapter) stays available as a
  // separate, manual override; the two are mutually exclusive.
  const twoChapters = isMultiPage(files, '04-') || isMultiPage(files, '05-');
  const chapters = resetEntry?.chapters ?? {};
  async function chapterIdFor(name) {
    if (!twoChapters) return null;
    const chapterName = chapterNameFor(name, bookTitle);
    if (!chapters[chapterName]) chapters[chapterName] = await getOrCreateChapter(bookId, chapterName);
    return chapters[chapterName];
  }
  const singleChapterId = args.chapter
    ? resetEntry?.chapter_id ?? (await getOrCreateChapter(bookId, args.chapter))
    : null;

  const pages = resetEntry?.pages ?? {};

  // Prune pages whose source file no longer exists (renamed/removed chapter, e.g. a
  // renumbering) — without this, the old filename's page is simply orphaned instead of
  // updated, since putOrCreatePage only ever keys off filenames that are still present.
  const filesSet = new Set(files);
  for (const [staleName, staleId] of Object.entries(pages)) {
    if (filesSet.has(staleName)) continue;
    try {
      await bs(`/pages/${staleId}`, { method: 'DELETE' });
      console.log(`Deleted stale page ${staleId} (${staleName} no longer in ${manualDir})`);
    } catch (err) {
      if (!String(err.message).includes('404')) throw err;
      console.warn(`stale page ${staleId} (${staleName}) already gone in BookStack`);
    }
    delete pages[staleName];
  }

  // Pass 1: push each page as-is (internal links still pointing at bare filenames) so
  // every page gets a real id/slug — a fresh page's slug isn't known until it exists.
  const rendered = {};
  for (const name of files) {
    const raw = await readFile(path.join(manualDir, name), 'utf8');
    const markdown = await inlineImages(raw, manualDir);
    const title = pageTitleFrom(markdown, name);
    const body = stripLeadingTitle(markdown);
    const chapterId = singleChapterId ?? await chapterIdFor(name);
    const { id, slug } = await putOrCreatePage(pages[name], { bookId, chapterId, name: title, markdown: body });
    pages[name] = id;
    rendered[name] = { id, slug, title, markdown: body, chapterId };
  }

  // Pass 2: now that every page has a slug, rewrite `0N-name.md` links into real
  // `/books/<book-slug>/page/<page-slug>` URLs and push the corrected content.
  const { slug: bookSlug } = await bs(`/books/${bookId}`);
  const fileToUrl = Object.fromEntries(
    Object.entries(rendered).map(([name, { slug }]) => [name, `${BOOKSTACK_URL}/books/${bookSlug}/page/${slug}`]),
  );
  for (const name of files) {
    const { id, title, markdown, chapterId } = rendered[name];
    const fixed = resolveInternalLinks(markdown, fileToUrl);
    if (fixed !== markdown) await putOrCreatePage(id, { bookId, chapterId, name: title, markdown: fixed });
  }

  map[key] = {
    shelf_id: shelfId,
    book_id: bookId,
    ...(singleChapterId ? { chapter_id: singleChapterId } : {}),
    ...(twoChapters ? { chapters } : {}),
    pages,
  };
  await writeFile(MAP_FILE, JSON.stringify(map, null, 2));
}


main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
