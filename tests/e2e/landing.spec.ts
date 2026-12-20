import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  [360, 800],
  [412, 915],
  [768, 1024],
  [1366, 768],
  [1440, 900],
] as const;

for (const [width, height] of VIEWPORTS)
  for (const javaScriptEnabled of [true, false])
    test(`landing at ${width}x${height}, scripts ${javaScriptEnabled ? 'on' : 'off'}`, async ({ browser }, info) => {
      test.skip(info.project.name !== 'laptop', 'This test sets its own viewports.');
      const context = await browser.newContext({
        viewport: { width, height },
        javaScriptEnabled,
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await page.goto('http://localhost:4330/', { waitUntil: 'networkidle' });
      const found = await page.evaluate(() => {
        const shown = (e: Element) => getComputedStyle(e).visibility !== 'hidden';
        return {
          sideways: document.documentElement.scrollWidth - innerWidth,
          faint: [...document.querySelectorAll('h1,h2,h3,.lead')].filter((e) => getComputedStyle(e).opacity === '0')
            .length,
          spill: [...document.querySelectorAll('h1,h2,h3,p:not(.giant),a,button,dd')]
            .filter((e) => {
              const r = e.getBoundingClientRect();
              return shown(e) && r.width > 1 && (r.right > innerWidth + 1 || r.left < -1);
            })
            .map((e) => e.textContent?.trim().slice(0, 40)),
          small: [...document.querySelectorAll('.btn, .nav a, button')]
            .filter((e) => shown(e) && e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 43.5)
            .map((e) => e.textContent?.trim()),
          headings: document.querySelectorAll('h1').length,
        };
      });
      expect(found).toEqual({ sideways: 0, faint: 0, spill: [], small: [], headings: 1 });
      const start = await page.getByRole('main').getByRole('link', { name: 'Check my flight' }).first().boundingBox();
      expect(start!.y + start!.height).toBeLessThan(height);
      await context.close();
    });

test('the moving panels can be picked and paused', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('#how');
  await stage.scrollIntoViewIfNeeded();
  await stage.getByRole('button', { name: 'Pause' }).click();
  await expect(stage.getByRole('button', { name: 'Play' })).toBeVisible();
  await stage.getByRole('button', { name: /Send the letter/ }).click();
  await expect(stage.locator('.on img')).toHaveAttribute('alt', /send the letter/);
});

test('dragging the clock changes what applies', async ({ page }) => {
  await page.goto('/');
  const clock = page.getByRole('slider');
  await clock.scrollIntoViewIfNeeded();
  await expect(page.getByRole('heading', { name: '3 items apply now' })).toBeVisible();
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
  await clock.fill('185');
  await expect(page.getByRole('heading', { name: '4 items apply now' })).toBeVisible();
  await clock.fill('0');
  await expect(page.getByRole('heading', { name: 'Nothing applies yet' })).toBeVisible();
});
