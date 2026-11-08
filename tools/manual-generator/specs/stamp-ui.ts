/**
 * Shared helpers for driving Stamp's settings tab. Selectors are in one place so a template
 * change is a one-line fix. TODO: verify every locator once against the running GLPI 11
 * instance (Trap 5): the form uses GLPI's own field macros, so ids/labels come from core.
 */
import { expect, type Page } from '@playwright/test';
import { routes } from '../lib/glpi';

export type Environment = 'Preproduction' | 'Testing' | 'Development' | 'Custom';

export async function openSettings(page: Page): Promise<void> {
  await page.goto(routes.settings);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#stamp-enabled')).toBeVisible();
}

/** The Stamp form, for shots that show the whole tab. */
export const form = (page: Page) => page.locator('form:has(#stamp-enabled)');

export async function setEnabled(page: Page, on: boolean): Promise<void> {
  const toggle = page.locator('#stamp-enabled');
  if ((await toggle.isChecked()) !== on) await toggle.setChecked(on);
}

export async function setEnvironment(page: Page, name: Environment): Promise<void> {
  await page.getByRole('radio', { name }).check();
}

/** GLPI dropdowns are select2 widgets: open the combobox, then pick the option by its label. */
export async function pick(page: Page, label: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

export async function save(page: Page): Promise<void> {
  await page.getByRole('button', { name: /^Save$/ }).click();
  await page.waitForLoadState('networkidle');
}

/** Opens the tab, applies `change`, saves, and checks GLPI confirmed it. */
export async function configure(page: Page, change: () => Promise<void>): Promise<void> {
  await openSettings(page);
  await change();
  await save(page);
  await expect(page.getByText('Settings saved.')).toBeVisible();
}

/** The banner Stamp draws, once it is enabled. */
export const banner = (page: Page) => page.locator('#glpi-stamp-banner');
export const watermark = (page: Page) => page.locator('#glpi-stamp-watermark');
