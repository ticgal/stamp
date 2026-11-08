import { test, expect } from '../lib/manual-recorder';
import { login, routes } from '../lib/glpi';
import { configure, setEnabled, setEnvironment, pick, banner } from './stamp-ui';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page, manual }) => {
  await login(page, manual.locale);
});

/** Applies a preset through the settings tab (what the prose tells the reader to do), then opens an ordinary page. */
async function applyPreset(page: import('@playwright/test').Page, name: 'Preproduction' | 'Testing' | 'Development') {
  await configure(page, async () => {
    await setEnabled(page, true);
    await setEnvironment(page, name);
    await pick(page, 'Type', 'Banner only');
    await pick(page, 'Banner text color', 'Automatic');
  });
  await page.goto(routes.tickets);
  await page.waitForLoadState('networkidle');
  await expect(banner(page)).toContainText(name);
}

test('Marking an environment with a preset', async ({ manual, page }) => {
  manual.about({
    slug: 'presets',
    title: 'Marking an environment with a preset',
    intro:
      'The three presets cover the usual environments. Each one has a fixed colour that gets ' +
      'warmer the closer the environment is to production: green for Development, orange for ' +
      'Testing and red for Preproduction. Production is deliberately not a preset, so red ' +
      'stays free for a custom label. Every user sees the banner on every page, in the ' +
      'standard and the simplified interface.',
  });

  await manual.step(
    'development',
    'Development',
    'Choose **Development** under **Environment** and save. The banner is green and says ' +
      '"Development". With **Banner text color** on **Automatic**, the lettering is black.',
    async () => {
      await applyPreset(page, 'Development');
      await manual.shot('development', { highlight: banner(page), caption: 'The Development banner' });
    },
  );

  await manual.step(
    'testing',
    'Testing',
    'Choose **Testing**. The banner is orange and says "Testing", again with black lettering.',
    async () => {
      await applyPreset(page, 'Testing');
      await manual.shot('testing', { highlight: banner(page), caption: 'The Testing banner' });
    },
  );

  await manual.step(
    'preproduction',
    'Preproduction',
    'Choose **Preproduction**. The banner is red and says "Preproduction". On this deeper ' +
      'colour **Automatic** switches to white lettering so the text stays easy to read. ' +
      'Choose **White** or **Black** under **Banner text color** if you prefer to set it yourself.',
    async () => {
      await applyPreset(page, 'Preproduction');
      await manual.shot('preproduction', { highlight: banner(page), caption: 'The Preproduction banner' });
    },
  );

  manual.note(
    'A preset always shows its own name. To write your own wording, or to show the entity or ' +
      'the signed-in user, use Custom — see the next section.',
  );
});
