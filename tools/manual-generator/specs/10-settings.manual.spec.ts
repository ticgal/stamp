import { test, expect } from '../lib/manual-recorder';
import { login } from '../lib/glpi';
import { openSettings, form, setEnabled, setEnvironment, pick, dropdown, save, banner } from './stamp-ui';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page, manual }) => {
  await login(page, manual.locale);
});

test('Configuring Stamp', async ({ manual, page }) => {
  manual.about({
    slug: 'settings',
    title: 'Configuring Stamp',
    intro:
      'Stamp has a single settings tab. It decides what the stamp says, what colour it is, ' +
      'whether it is a banner, a watermark or both, and whether visitors see it before they ' +
      'sign in. Settings apply to the whole instance and everyone sees the result.',
  });

  await manual.step(
    'open',
    'Open the Stamp settings',
    'Go to **Setup > General** and choose the **Stamp** tab. The **Configure** link of the ' +
      'plugin in **Setup > Plugins** opens the same tab. You need the right to update GLPI\'s ' +
      'general setup; without it the tab is not shown. A new installation starts with Stamp ' +
      'turned off, so nothing is displayed yet.',
    async () => {
      await openSettings(page);
      await manual.shot('settings-tab', {
        target: form(page),
        caption: 'The Stamp tab under Setup > General, as installed',
      });
    },
  );

  await manual.step(
    'environment',
    'Choose the environment',
    'Switch **Enable** on, then choose what kind of environment this instance is.\n\n' +
      '- **Preproduction**, **Testing** and **Development** use a fixed colour (red, orange ' +
      'and green) so every Stamp installation signals the same environment the same way.\n' +
      '- **Custom** lets you write your own **Text** and pick your own **Stamp color**. These ' +
      'two fields only appear when Custom is selected.\n\n' +
      'The **?** next to **Text** lists the placeholders you can use in it, such as `{entity}` ' +
      'or `{username}`.',
    async () => {
      await setEnabled(page, true);
      await setEnvironment(page, 'Testing');
      await manual.shot('environment-presets', {
        target: page.getByTestId('form-field-environment'),
        pad: 60,
        caption: 'The environment choices; each preset shows its colour',
      });
      await setEnvironment(page, 'Custom');
      await expect(page.locator('#stamp-text')).toBeVisible();
      await manual.shot('environment-custom', {
        target: page.locator('#stamp-text'),
        pad: 80,
        caption: 'With Custom selected, the Text and Stamp color fields appear',
      });
    },
  );

  await manual.step(
    'display',
    'Choose what is shown',
    'The **Display** group controls how the stamp looks on every page.\n\n' +
      '- **Type** — **Banner and watermark**, **Banner only** or **Watermark only**.\n' +
      '- **Banner text color** — **Automatic** picks black or white lettering for you, ' +
      'depending on the stamp colour; choose **White** or **Black** to force one.\n' +
      '- **Display on login page** — also show the stamp on the pages visitors see before ' +
      'signing in: login, forgotten password and password reset. It is on by default.',
    async () => {
      await pick(page, 'Type', 'Banner and watermark');
      await pick(page, 'Banner text color', 'Automatic');
      await manual.shot('display', {
        target: form(page),
        highlight: [dropdown(page, 'Type'), dropdown(page, 'Banner text color'), page.getByText('Display on login page', { exact: true })],
        caption: 'The Display group: Type, Banner text color and Display on login page',
      });
    },
  );

  await manual.step(
    'watermark',
    'Adjust the watermark',
    'These fields only matter when the **Type** includes the watermark.\n\n' +
      '- **Opacity (%)** — how faint the watermark is, from 5 to 100.\n' +
      '- **Font size (px)** — the size of its lettering, from 20 to 120.\n' +
      '- **Rotation (degrees)** — the angle of the text, from -90 to 90. Use 90 or -90 for ' +
      'vertical text.\n' +
      '- **Position** — **Center**, **Top left**, **Top right**, **Bottom left** or ' +
      '**Bottom right**.\n\n' +
      'The watermark never blocks clicks, so it is safe to place anywhere.',
    async () => {
      await page.locator('#stamp-opacity').fill('30');
      await page.locator('#stamp-size').fill('60');
      await page.locator('#stamp-rotation').fill('30');
      await pick(page, 'Position', 'Center');
      await manual.shot('watermark', {
        target: form(page),
        highlight: [page.locator('#stamp-opacity'), page.locator('#stamp-size'), page.locator('#stamp-rotation'), dropdown(page, 'Position')],
        caption: 'The Watermark group',
      });
    },
  );

  await manual.step(
    'save',
    'Save the settings',
    'Click **Save**. GLPI confirms with "Settings saved." and the stamp appears straight ' +
      'away on the next page. Switch **Enable** off at any time to hide the stamp; every ' +
      'other setting is greyed out and kept for when you switch it back on.',
    async () => {
      await setEnvironment(page, 'Testing');
      await save(page);
      await expect(page.getByText('Settings saved.')).toBeVisible();
      await expect(banner(page)).toBeVisible();
      await manual.shot('saved', {
        highlight: banner(page),
        caption: 'After saving, the banner appears across the bottom of the page',
      });
    },
  );

  manual.note(
    'On GLPI 12, GLPI may ask you to confirm your identity before it saves general settings. ' +
      'GLPI 11 does not ask.',
  );
});
