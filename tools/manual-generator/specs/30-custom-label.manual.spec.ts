import { test, expect } from '../lib/manual-recorder';
import { login, routes } from '../lib/glpi';
import { configure, setEnabled, setEnvironment, pick, banner, watermark } from './stamp-ui';
import { DEMO } from './fixtures';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page, manual }) => {
  await login(page, manual.locale);
});

test('Writing a custom label', async ({ manual, page }) => {
  manual.about({
    slug: 'custom-label',
    title: 'Writing a custom label',
    intro:
      'Choose **Custom** when the presets do not fit: you decide the wording, the colour, and ' +
      'whether the label also tells people where and who they are.',
  });

  await manual.step(
    'text',
    'Write the text and pick a colour',
    'With **Custom** selected, type the label in **Text** (up to 500 characters, in any ' +
      'language) and pick a **Stamp color**. The text is shown exactly as typed.\n\n' +
      'Placeholders are replaced with live information every time a page is drawn:\n\n' +
      '- `{entity}` — the complete name of the current entity.\n' +
      '- `{username}` — the login name of the signed-in user.\n' +
      '- `{url}` — the address of the instance, such as `testing.example.com:8443/glpi`.\n' +
      '- `{environment}` — the word "Custom".\n\n' +
      'On pages shown before sign-in there is no entity or user yet, so `{entity}` and ' +
      '`{username}` are empty there.',
    async () => {
      await configure(page, async () => {
        await setEnabled(page, true);
        await setEnvironment(page, 'Custom');
        await page.locator('#stamp-text').fill(DEMO.custom.text);
        await page.locator('#stamp-color').fill(DEMO.custom.color);
        await pick(page, 'Type', 'Banner only');
        await pick(page, 'Banner text color', 'Automatic');
      });
      await page.goto(routes.tickets);
      await page.waitForLoadState('networkidle');
      await expect(banner(page)).toContainText(DEMO.custom.resolved);
      await manual.shot('custom-banner', {
        highlight: banner(page),
        caption: 'A custom banner showing the entity and the signed-in user',
      });
    },
  );

  await manual.step(
    'watermark',
    'Show it as a watermark',
    'Change **Type** to **Watermark only** to show the label as a large, faint mark over the ' +
      'page instead of a bar. Use **Opacity (%)**, **Font size (px)**, **Rotation (degrees)** ' +
      'and **Position** to place it where it is noticeable without getting in the way. ' +
      '**Banner and watermark** shows both.',
    async () => {
      await configure(page, async () => {
        await pick(page, 'Type', 'Watermark only');
        await page.locator('#stamp-opacity').fill(DEMO.watermark.opacity);
        await page.locator('#stamp-size').fill(DEMO.watermark.size);
        await page.locator('#stamp-rotation').fill(DEMO.watermark.rotation);
        await pick(page, 'Position', 'Center');
      });
      await page.goto(routes.tickets);
      await page.waitForLoadState('networkidle');
      await expect(watermark(page)).toBeAttached();
      await manual.shot('custom-watermark', { caption: 'The same label as a centred watermark' });
    },
  );
});
