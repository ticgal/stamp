import { test, expect } from '../lib/manual-recorder';
import { login } from '../lib/glpi';
import { configure, setEnabled, setEnvironment, pick, banner } from './stamp-ui';

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page, manual }) => {
  await login(page, manual.locale);
});

/** Shows the page a visitor sees before signing in: drop the session, then open GLPI's front door. */
async function signedOutLoginPage(page: import('@playwright/test').Page) {
  await page.context().clearCookies();
  await page.goto('/');
  await page.waitForLoadState('networkidle');
}

test('The stamp on the login page', async ({ manual, page }) => {
  manual.about({
    slug: 'login-page',
    title: 'The stamp on the login page',
    intro:
      'The stamp is not only for signed-in users. By default it also appears on the pages a ' +
      'visitor sees before signing in, so the wrong instance is noticed before anyone types a ' +
      'password. You can turn that off.',
  });

  await manual.step(
    'shown',
    'Visitors see the stamp',
    'With **Display on login page** on (the default), the stamp appears on the login page and ' +
      'on the forgotten-password and password-reset pages. Because nobody is signed in yet, a ' +
      'custom text can only use the words you typed and `{url}`: `{entity}` and `{username}` ' +
      'are empty here.',
    async () => {
      await configure(page, async () => {
        await setEnabled(page, true);
        await setEnvironment(page, 'Testing');
        await pick(page, 'Type', 'Banner only');
      });
      await signedOutLoginPage(page);
      await expect(banner(page)).toContainText('Testing');
      await manual.shot('login-with-stamp', {
        highlight: banner(page),
        caption: 'The login page with the Testing banner',
      });
    },
  );

  await manual.step(
    'hidden',
    'Hide it from visitors',
    'Switch **Display on login page** off under **Display** and save. Signed-in users still ' +
      'see the stamp everywhere; visitors who are not signed in see none, including on error ' +
      'pages and on the public FAQ.',
    async () => {
      await login(page, manual.locale);
      await configure(page, async () => {
        await page.getByLabel('Display on login page').setChecked(false);
      });
      await expect(banner(page)).toBeVisible();
      await signedOutLoginPage(page);
      await expect(banner(page)).toHaveCount(0);
      await manual.shot('login-without-stamp', {
        caption: 'With Display on login page off, the login page has no stamp',
      });
    },
  );
});
