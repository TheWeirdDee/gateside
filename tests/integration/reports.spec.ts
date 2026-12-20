import { expect, test } from '@playwright/test';

const SAMPLE_ID = 'air-peace_lagos_enugu_20260921_0645';

test('two browsers add, update, reload and remove reports through Worker and D1', async ({ browser, request }) => {
  expect(await (await request.get('/api/health')).json()).toMatchObject({ ok: true, answersEnabled: true });
  const contexts = [await browser.newContext(), await browser.newContext()];
  const pages = await Promise.all(contexts.map((context) => context.newPage()));
  const path = `/flight?f=${SAMPLE_ID}`;
  const count = (n: number) => ({ name: `Anonymous reports on this page: ${n}`, exact: true });
  const report = (page: (typeof pages)[number]) => page.getByRole('group', { name: 'Did you get refreshments?' });
  try {
    for (const page of pages) {
      await page.goto(path);
      await report(page).getByText('No', { exact: true }).click();
      await page.getByRole('button', { name: 'Add my report', exact: true }).click();
      await expect(page.getByText('Added. You can change or remove it from this device.')).toBeVisible();
    }
    for (const page of pages) {
      await page.reload();
      await expect(page.getByRole('heading', count(2))).toBeVisible();
      await expect(page.getByText('0 yes, 2 no.')).toBeVisible();
    }
    await report(pages[0]!).getByText('Yes', { exact: true }).click();
    await pages[0]!.getByRole('button', { name: 'Add my report', exact: true }).click();
    await expect(pages[0]!.getByText('1 yes, 1 no.')).toBeVisible();
    await expect(pages[0]!.getByRole('heading', count(2))).toBeVisible();
    await pages[0]!.screenshot({ path: test.info().outputPath('reports.png'), fullPage: true });
  } finally {
    for (const page of pages) {
      if (page.url().includes('/flight')) {
        await page.getByRole('button', { name: 'Remove my report', exact: true }).click();
        await expect(page.getByText('Your report is removed.')).toBeVisible();
      }
    }
    for (const context of contexts) await context.close();
  }
  expect(await (await request.get(`/api/flight?f=${SAMPLE_ID}`)).json()).toMatchObject({ count: 0 });
});
