/**
 * manual-recorder.ts — narrated-test fixture for generated manuals.
 *
 * A spec describes a user task once; this records both what happened and what to say
 * about it, so the prose and the screenshots cannot drift apart.
 *
 * Place in tools/manual-generator/lib/.
 */
import { test as base, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

// Keep in lockstep with render-manual.mjs/glpi.ts/playwright.config.ts's own ASSET_VERSION —
// see that file's header comment for the bump policy and version history (Trap 18, SKILL.md).
//   9 — manual.shot()'s `pinned` option: skip re-capturing a screenshot that already exists
//       on disk, for a shot that's hard to reproduce deterministically or was hand-curated
//       (a "nice" dashboard state, a particular attack pattern) — see Trap 22 in SKILL.md
//  18 — manual.shot()'s `pad` and `highlight` options, and a warning for fragment-sized
//       targets (Trap 27)
export const ASSET_VERSION = 23;

/** Below this (CSS px) a target shot without `pad` is flagged as a fragment. */
const MIN_SHOT = { w: 240, h: 90 };

export interface ManualMeta {
  /** kebab-case id; names the asset folder and the manifest file */
  slug: string;
  /** chapter heading in the manual */
  title: string;
  /** optional paragraph under the chapter heading */
  intro?: string;
  /** MANUAL_PROFILES key this chapter is captured as (default: the main profile). A chapter
   *  for another profile lands on that profile's own Usage/Setup page. Log in with
   *  glpi.ts's loginAs(page, manual) so the capture really runs as this profile. */
  profile?: string;
}

interface Shot {
  file: string;
  caption?: string;
}

interface Note {
  text: string;
  /** 'warning' renders with a distinct, more alarming callout than a plain 'note' — reserve
   *  it for something the reader could get wrong in a way that's costly or hard to undo (see
   *  manual.warn() below and Trap 19 in SKILL.md). */
  level: 'note' | 'warning';
}

interface Step {
  seq: number;
  id: string;
  title: string;
  body: string;
  shots: Shot[];
  notes: Note[];
}

export interface Manifest extends ManualMeta {
  /** interface GLPI landed the profile in, recorded by loginAs(); picks the page title */
  interface?: 'central' | 'helpdesk';
  order: number;
  locale: string;
  generatedAt: string;
  steps: Step[];
}

export class ManualRecorder {
  private meta?: ManualMeta;
  private readonly steps: Step[] = [];
  private current?: Step;
  private shotSeq = 0;

  constructor(
    private readonly page: Page,
    private readonly info: TestInfo,
    readonly locale: string,
    readonly outDir: string,
    private readonly messages: Record<string, string> | null,
  ) {}

  /** Set by glpi.ts's loginAs() from where GLPI landed; written to the manifest. */
  interface?: 'central' | 'helpdesk';

  /** Declare the chapter. Call once, first, before any step. */
  about(meta: ManualMeta): void {
    this.meta = meta;
  }

  /** The MANUAL_PROFILES key this chapter runs as; undefined = the main profile. */
  get profile(): string | undefined {
    return this.meta?.profile;
  }

  /**
   * Record a chapter step and run its actions.
   *
   * `body` is either literal Markdown prose, or — for multi-locale manuals — a message
   * key resolved against docs/manual/i18n/<locale>.json (see references/
   * authoring-and-output.md). A missing translation is marked, not silently skipped.
   */
  async step(id: string, title: string, body: string, fn: () => Promise<void>): Promise<void> {
    if (!this.meta) throw new Error('call manual.about({...}) before the first step()');
    const step: Step = {
      seq: this.steps.length + 1,
      id,
      title,
      body: this.resolve(`${this.meta.slug}.${id}`, body),
      shots: [],
      notes: [],
    };
    this.steps.push(step);
    this.current = step;
    try {
      await base.step(`${step.seq}. ${title}`, fn);
    } finally {
      this.current = undefined;
    }
  }

  /** A callout rendered after the current step (or the chapter, outside a step). */
  note(markdown: string): void {
    (this.current ?? this.steps[this.steps.length - 1])?.notes.push({ text: markdown, level: 'note' });
  }

  /**
   * A callout for a step whose misconfiguration can lock the reader out of their own instance
   * or otherwise cause costly/hard-to-undo damage (security/auth/MFA plugin settings, a
   * permission change that can remove your own access, an irreversible bulk action). Renders
   * more prominently than note() — see Trap 19 in SKILL.md for when this is required, not just
   * available.
   */
  warn(markdown: string): void {
    (this.current ?? this.steps[this.steps.length - 1])?.notes.push({ text: markdown, level: 'warning' });
  }

  /**
   * Capture a screenshot for the current step.
   *
   * Scope to a locator by default — a full-page GLPI screenshot is mostly navigation
   * chrome. `mask` blocks out volatile or sensitive regions; for values that should look
   * natural, substitute them with CSS instead (see references/determinism-and-fixtures.md).
   *
   * `pinned: true` skips the actual capture when the file already exists on disk — for a
   * shot that's genuinely hard to reproduce deterministically (a dashboard needing a
   * specific, hard-to-fixture attack history) or was hand-curated once and must never be
   * silently overwritten by a later automated re-run. The first run still captures normally
   * (nothing to protect yet); every run after that leaves the existing PNG untouched no
   * matter what the live page currently shows. To intentionally refresh a pinned shot,
   * delete the file (or replace it by hand directly) — never by removing `pinned` itself,
   * which would just make the next run silently overwrite it again. See Trap 22, SKILL.md.
   *
   * `pad` captures `pad` CSS pixels of the page around `target` as well, so a small control
   * (an icon, a chip, one row) is shown where it sits instead of as a fragment. `highlight`
   * outlines one or more elements for this capture only, to point at the thing the step
   * describes inside a larger shot. A target smaller than MIN_SHOT (w x h) without `pad` logs
   * a warning: a 25x38px image of an arrow tells a reader nothing. See Trap 27.
   */
  async shot(
    name: string,
    opts: {
      target?: Locator; fullPage?: boolean; mask?: Locator[]; caption?: string; pinned?: boolean;
      pad?: number; highlight?: Locator | Locator[];
    } = {},
  ): Promise<void> {
    if (!this.current) throw new Error('manual.shot() must be called inside manual.step()');
    const file = `${String(++this.shotSeq).padStart(2, '0')}-${name}.png`;
    const abs = path.join(this.assetDir, file);
    await fs.mkdir(path.dirname(abs), { recursive: true });

    if (opts.pinned && await fs.access(abs).then(() => true, () => false)) {
      console.log(`[manual] ${this.current.id}/${file}: pinned — keeping existing screenshot, not re-capturing`);
      this.current.shots.push({ file, caption: opts.caption });
      return;
    }

    const common = {
      path: abs,
      animations: 'disabled' as const,
      mask: opts.mask ?? [],
      maskColor: '#94a3b8',
    };
    // A highlight locator may match several elements (every card of a kind): outline them all.
    const marks: Locator[] = [];
    for (const h of opts.highlight ? [opts.highlight].flat() : []) marks.push(...(await h.all()));
    for (const m of marks) {
      await m.evaluate((el) => {
        el.setAttribute('data-manual-highlight', '');
        (el as HTMLElement).style.setProperty('outline', '3px solid #d63939', 'important');
        (el as HTMLElement).style.setProperty('outline-offset', '2px', 'important');
      });
    }
    try {
      if (opts.target) {
        await expect(opts.target).toBeVisible(); // never capture a half-rendered panel
        const box = await opts.target.boundingBox();
        if (box && !opts.pad && (box.width < MIN_SHOT.w || box.height < MIN_SHOT.h)) {
          console.warn(`[manual] ${this.current.id}/${file}: target is only ${Math.round(box.width)}x${Math.round(box.height)}px — ` +
            'pass `pad` or a larger target (with `highlight`) so the reader sees where it is (Trap 27)');
        }
        if (box && opts.pad) {
          const vp = this.page.viewportSize() ?? { width: box.x + box.width, height: box.y + box.height };
          const x = Math.max(0, box.x - opts.pad);
          const y = Math.max(0, box.y - opts.pad);
          const clip = {
            x, y,
            width: Math.min(vp.width, box.x + box.width + opts.pad) - x,
            height: Math.min(vp.height, box.y + box.height + opts.pad) - y,
          };
          await this.page.screenshot({ ...common, clip });
        } else {
          await opts.target.screenshot(common);
        }
      } else {
        await this.page.screenshot({ ...common, fullPage: opts.fullPage ?? false });
      }
    } finally {
      for (const m of marks) {
        await m.evaluate((el) => {
          el.removeAttribute('data-manual-highlight');
          (el as HTMLElement).style.removeProperty('outline');
          (el as HTMLElement).style.removeProperty('outline-offset');
        }).catch(() => {});
      }
    }
    this.current.shots.push({ file, caption: opts.caption });
  }

  private get assetDir(): string {
    return path.join(this.outDir, 'assets', this.meta!.slug);
  }

  private resolve(key: string, fallback: string): string {
    if (!this.messages) return fallback;
    const hit = this.messages[key];
    if (hit) return hit;
    // Only treat the body as a key if it looks like one; otherwise it is literal prose.
    return /^[a-z0-9-]+\.[a-z0-9-]+$/i.test(fallback) ? `\`[untranslated: ${key}]\`` : fallback;
  }

  /** Ordering comes from the spec filename prefix: 10-domains.manual.spec.ts → 10 */
  private get order(): number {
    const m = path.basename(this.info.file).match(/^(\d+)/);
    return m ? Number(m[1]) : 999;
  }

  async writeManifest(): Promise<void> {
    if (!this.meta || this.steps.length === 0) return;
    const manifest: Manifest = {
      ...this.meta,
      ...(this.interface ? { interface: this.interface } : {}),
      order: this.order,
      locale: this.locale,
      generatedAt: new Date().toISOString(),
      steps: this.steps,
    };
    const dir = path.join(this.outDir, '.manifests');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(
      path.join(dir, `${this.meta.slug}.json`),
      JSON.stringify(manifest, null, 2) + '\n',
      'utf8',
    );
  }
}

async function loadMessages(locale: string): Promise<Record<string, string> | null> {
  try {
    const raw = await fs.readFile(path.join('docs', 'manual', 'i18n', `${locale}.json`), 'utf8');
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return null; // single-locale manual: prose lives inline in the specs
  }
}

export const test = base.extend<{ manual: ManualRecorder }>({
  manual: async ({ page }, use, testInfo) => {
    const locale = process.env.MANUAL_LOCALE ?? 'en_GB';
    const outDir = process.env.MANUAL_OUT ?? path.join('docs', 'manual', locale);
    const recorder = new ManualRecorder(page, testInfo, locale, outDir, await loadMessages(locale));

    await use(recorder);

    // A failed run must not publish half a chapter — the previous manifest stays valid.
    if (testInfo.status === testInfo.expectedStatus) {
      await recorder.writeManifest();
    }
  },
});

export { expect };
