/**
 * glpi.ts — GLPI-specific helpers for the manual pipeline.
 *
 * VERIFY ONCE, THEN TRUST THIS FILE. GLPI 11 moved from front/*.php to Symfony routes and
 * its login markup differs between major versions, so the selectors and paths below are
 * starting points to confirm against the running instance — not facts to rely on. Confirm
 * them once, fix them here, and no spec ever needs to know.
 *
 * Place in tools/manual-generator/lib/.
 */
import type { Page } from '@playwright/test';
import type { ManualRecorder } from './manual-recorder';

// Keep in lockstep with render-manual.mjs/manual-recorder.ts/playwright.config.ts's own
// ASSET_VERSION — see render-manual.mjs's header comment for the bump policy and version
// history (Trap 18, SKILL.md).
export const ASSET_VERSION = 23;

/**
 * One documentation user per locale *and* profile, seeded in the golden fixture with its
 * language, a neutral display name and that single profile (no profile switching: a
 * capture must not depend on which profile was active last). GLPI renders in the *user
 * profile's* language — Playwright's browser locale only sets Accept-Language and will not
 * change the UI. Profile keys are MANUAL_PROFILES's keys; the first one is the main profile.
 * Add a Technician/Self-Service user only when the manual documents that profile.
 */
export const DOC_USERS: Record<string, Record<string, { user: string; pass: string }>> = {
  // Password matches DOC_USER_PASS in tools/manual-generator/manual.env (Trap 9: plain
  // alphanumeric, no punctuation). Super-Admin only: Stamp is configured by administrators,
  // and the manual documents what every user sees through that same account.
  en_GB: { admin: { user: 'manual_en', pass: 'ManualDocsPass1234' } },
};

/** First MANUAL_PROFILES key, the profile every chapter without `profile` runs as. */
export const MAIN_PROFILE = (process.env.MANUAL_PROFILES ?? '').split(';')[0]?.split('=')[0]?.trim() || 'admin';

/** Kills every source of pixel jitter that isn't the UI itself. */
export async function stabilise(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        caret-color: transparent !important;
      }
      html { scrollbar-width: none; }
      ::-webkit-scrollbar { display: none; }
    `,
  });
}

/**
 * Hide or neutralise regions that change between runs. Extend the list as you find them;
 * anything that varies will otherwise rewrite a PNG on every regeneration.
 */
export async function hideVolatile(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `
      /* GLPI chrome that leaks environment detail into client-facing screenshots */
      .glpi-version, footer .copyright { visibility: hidden !important; }
      #debug-toolbar, .debug-toolbar { display: none !important; }
    `,
  });
}

export async function login(page: Page, locale: string, profile: string = MAIN_PROFILE): Promise<void> {
  const creds = DOC_USERS[locale]?.[profile];
  if (!creds) throw new Error(`no documentation user configured for locale ${locale}, profile ${profile}`);

  await page.goto('/'); // GLPI redirects to its login screen; don't hardcode the route
  // Role/label selectors first; the name= fallbacks cover older markup.
  const user = page.getByLabel(/login|usuario|identifiant/i).or(page.locator('input[name="login_name"]')).first();
  const pass = page.getByLabel(/password|contraseña|mot de passe/i).or(page.locator('input[name="login_password"]')).first();
  await user.fill(creds.user);
  await pass.fill(creds.pass);
  await page.getByRole('button', { name: /sign in|log in|conectar|acceder|connexion/i })
    .or(page.locator('button[type="submit"], input[type="submit"]'))
    .first()
    .click();

  await page.waitForLoadState('networkidle');
  await stabilise(page);
  await hideVolatile(page);
}

/**
 * Log in as the chapter's own profile and record which interface GLPI put it in, so the
 * manifest knows whether this is the simplified interface. VERIFY the landing URLs once
 * against the instance: GLPI 11 sends helpdesk profiles to /Helpdesk and central ones to
 * /front/central.php (or a configured home page). An unknown landing page throws rather
 * than guessing, because a wrong guess mislabels a whole manual page.
 */
export async function loginAs(page: Page, manual: ManualRecorder): Promise<'central' | 'helpdesk'> {
  await login(page, manual.locale, manual.profile ?? MAIN_PROFILE);
  const url = page.url();
  const iface = /\/Helpdesk\b|helpdesk\.public\.php/i.test(url) ? 'helpdesk'
    : /\/front\/central\.php|\/Central\b|\/front\/[a-z]+\.php/i.test(url) ? 'central'
    : null;
  if (!iface) throw new Error(`loginAs: cannot tell the interface from the landing URL ${url} — fix the patterns in glpi.ts`);
  manual.interface = iface;
  return iface;
}

/**
 * Plugin route helper. Keep every plugin path in one place so a routing change is a
 * one-line fix rather than a sweep through the specs.
 */
export const routes = {
  // TODO: verify against the running GLPI 11 instance. Stamp's tab lives under Setup > General
  // and is opened with GLPI's own forcetab parameter (see Settings::getSettingsUrl()).
  settings: '/front/config.form.php?forcetab=' + encodeURIComponent('GlpiPlugin\\Stamp\\Settings$1'),
  // Any ordinary central page does for showing the stamp over real content.
  home: '/front/central.php',
  // An empty list with no dashboard cards: the Tickets page shows demo counters that change on every run.
  assets: '/front/computer.php',
};
