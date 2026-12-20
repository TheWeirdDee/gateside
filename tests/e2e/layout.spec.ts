import { expect, test, type Page } from '@playwright/test';
import { tally } from '../../src/flight/answers';

/** Every screen at every size: nothing spills sideways, nothing to tap is too small, the way out is there. */
const SIZES = [
  [320, 667],
  [360, 800],
  [375, 812],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1024, 768],
  [1280, 800],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [844, 390],
] as const;
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function sound(page: Page, at: string) {
  await expect(page.locator('h1')).toBeVisible();
  const found = await page.evaluate(() => {
    const seen = (e: Element) => {
      const r = e.getBoundingClientRect();
      return (
        r.width > 1 &&
        r.height > 1 &&
        e.checkVisibility({ visibilityProperty: true }) &&
        !e.closest('svg, .hidden-text')
      );
    };
    const name = (e: Element) => `${e.tagName}.${e.className} ${e.textContent?.trim().slice(0, 30)}`;
    return {
      sideways: Math.max(0, document.documentElement.scrollWidth - innerWidth - 1),
      spill: [...document.querySelectorAll('header *, main *')]
        .filter(
          (e) => seen(e) && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1),
        )
        .slice(0, 4)
        .map(name),
      small: [
        ...document.querySelectorAll(
          'button, .btn, .option, summary, input:not([type=checkbox], [type=radio]), select',
        ),
      ]
        .filter((e) => seen(e) && e.getBoundingClientRect().height < 43.5)
        .slice(0, 4)
        .map(name),
      headings: document.querySelectorAll('h1').length,
    };
  });
  expect(found, at).toEqual({ sideways: 0, spill: [], small: [], headings: 1 });
}

for (const [width, height] of SIZES)
  test(`every app screen at ${width}x${height}`, async ({ browser }, info) => {
    test.skip(info.project.name !== 'laptop', 'This test sets its own sizes.');
    const context = await browser.newContext({
      viewport: { width, height },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    await page.clock.setFixedTime('2026-12-21T23:30:00+01:00');
    await page.route('**/api/flight**', (r) =>
      r.fulfill({
        json: tally(
          new URL(r.request().url()).searchParams.get('f')!,
          [{ reason30: 'no', status: 'new_time', statusTime: '+1 02:10', toldVia: 'announcement' }],
          new Date().toISOString(),
        ),
      }),
    );
    await page.goto('http://localhost:4330/check');
    await expect(page.getByLabel('Airline', { exact: true })).toBeEnabled();
    await sound(page, 'empty form');
    if (height > 460) {
      const show = await page.getByRole('button', { name: 'Show what applies' }).boundingBox();
      expect(show!.y + show!.height, 'the form action is on the first screen').toBeLessThanOrEqual(height + 1);
    }
    await tap(page, 'Show what applies');
    await sound(page, 'form errors');
    await page.getByLabel('Airline', { exact: true }).selectOption('United Nigeria Airlines');
    await page.getByLabel('From', { exact: true }).selectOption('Port Harcourt');
    await page.getByLabel('To', { exact: true }).selectOption('Maiduguri');
    await page.getByLabel('Scheduled departure: time').fill('19:20');
    await page.getByText('They gave a new time', { exact: true }).click();
    await page.getByLabel('New departure: date').fill('2026-12-22');
    await page.getByLabel('New departure: time').fill('02:10');
    await page.getByLabel('They told you: time').fill('21:00');
    await page.getByText('Add your fare and ticket').click();
    await page.getByLabel('Fare paid').fill('1,173,911.50');
    await sound(page, 'full form');
    await tap(page, 'Show what applies');
    await expect(page.locator('.card.due').first()).toBeVisible();
    if (width < 1024) await page.getByText('See the timeline').click();
    await sound(page, 'result');
    const start = await page.getByRole('button', { name: 'Prepare my claim' }).boundingBox();
    expect(start!.y + start!.height, 'the next step is on the first screen').toBeLessThanOrEqual(height + 1);
    await tap(page, 'Prepare my claim');
    await sound(page, 'details');
    await page.getByLabel('Full name').fill('A Person With Quite A Long Name Indeed');
    await page
      .getByLabel("Phone or email for the airline's reply")
      .fill('a.very.long.address.for.a.reply@example-of-a-long-domain.test');
    await page.getByText('My money back', { exact: true }).click();
    await tap(page, 'Write my letter');
    await sound(page, 'letter');
    await page.getByTestId('letter').fill('Edited.');
    await page.getByRole('tab', { name: 'NCAA complaint' }).click();
    await page.getByText('Sent, and not resolved').click();
    await page.getByLabel('The day you sent it').fill('2026-12-21');
    await sound(page, 'complaint');
    await page.getByRole('tab', { name: 'Refund date' }).click();
    await sound(page, 'refund');
    await tap(page, "Open this flight's shared page");
    await expect(page.getByRole('heading', { name: 'Anonymous reports on this page: 1' })).toBeVisible();
    await sound(page, 'shared page');
    for (const path of ['sample', 'flight?f=broken', 'rules', 'evidence', 'nothing-here']) {
      await page.goto(`http://localhost:4330/${path}`);
      await sound(page, path);
    }
    const other = await context.newPage();
    await other.goto('http://localhost:4330/pack');
    await sound(other, 'empty claim');
    await other.goto('http://localhost:4330/check');
    await other.getByText('Cancelled', { exact: true }).click();
    await sound(other, 'cancelled form');
    await context.close();
  });

test('the menu on a phone: every link, Escape, focus and scroll', async ({ browser }, info) => {
  test.skip(info.project.name !== 'phone', 'A phone test.');
  for (const path of ['/', '/check', '/rules']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`http://localhost:4330${path}`);
    const button = page.locator('.menu summary');
    await button.focus();
    await page.keyboard.press('Enter');
    const panel = page.locator('.menu-panel');
    for (const name of ['How it works', 'Rules', 'Evidence', 'FAQ'])
      await expect(panel.getByRole('link', { name })).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => document.activeElement?.closest('.menu-panel') !== null)).toBe(true);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('.menu') !== null)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(button).toBeFocused();
    await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden');
    await page.close();
  }
});

test('the menu opens without scripts', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  await page.goto('http://localhost:4330/');
  await page.locator('.menu summary').click();
  await expect(page.locator('.menu-panel').getByRole('link', { name: 'Evidence' })).toBeVisible();
  await page.close();
});

test('rules can be searched, and a link to a clause opens it', async ({ page }) => {
  await page.goto('/rules');
  await page.getByLabel('Find a clause').fill('hotel');
  await expect(page.locator('#found')).toContainText(/^\d+ clauses? match/);
  await expect(page.locator('[data-clause]:visible').first()).toContainText(/hotel/i);
  await page.getByLabel('Find a clause').fill('zebra');
  await expect(page.getByText('No clause here uses those words.')).toBeVisible();
  await page.goto('/rules#19.6.1.1(b)');
  await expect(page.locator('[id="19.6.1.1(b)"]')).toBeVisible();
});
