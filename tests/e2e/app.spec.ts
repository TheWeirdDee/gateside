import { readFileSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { tally, type Answers } from '../../src/flight/answers';

const NOW = '2026-12-21T13:01:00+01:00';
const SAMPLE = 'air-peace_lagos_enugu_20260921_0645';
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, text: string) => page.getByText(text, { exact: true }).click();

async function enter(page: Page, time = '10:00') {
  await page.goto('/check');
  await page.getByLabel('Airline', { exact: true }).selectOption('Ibom Air');
  await page.getByLabel('From', { exact: true }).selectOption('Lagos');
  await page.getByLabel('To', { exact: true }).selectOption('Abuja');
  await page.getByLabel('Scheduled departure: time').fill(time);
}
async function fare(page: Page, amount: string) {
  await page.getByText('Add your fare and ticket').click();
  await page.getByLabel('Fare paid').fill(amount);
}
async function toSampleLetter(page: Page) {
  await page.getByRole('link', { name: 'See what applies' }).click();
  await expect(page.getByRole('heading', { name: '10 h 5 min later' })).toBeVisible();
  await tap(page, 'Prepare my claim');
  await tap(page, 'Use sample details');
  await tap(page, 'Write my letter');
  await expect(page.getByTestId('letter')).toHaveValue(/^SAMPLE FOR LEARNING\. NOT A REAL CLAIM\./);
}
/** The API, faked with the product's own tally code and one shared store. */
async function fakeApi(contexts: BrowserContext[]) {
  const sets = new Map<string, Answers>();
  for (const c of contexts)
    await c.route('**/api/flight**', async (route) => {
      const req = route.request();
      if (req.method() === 'POST') {
        const body = req.postDataJSON() as { key: string; answers: Answers };
        sets.set(body.key, body.answers);
      }
      if (req.method() === 'DELETE') sets.delete((req.postDataJSON() as { key: string }).key);
      const id = new URL(req.url()).searchParams.get('f') ?? (req.postDataJSON() as { id: string }).id;
      await route.fulfill({ json: tally(id, [...sets.values()], sets.size ? new Date().toISOString() : null) });
    });
}

test('own flight: four fields to four duties', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await enter(page);
  await tap(page, 'Show what applies');
  await expect(page.getByRole('heading', { name: '3 h 1 min late' })).toBeVisible();
  await expect(page.locator('.card.due')).toHaveCount(4);
  await expect(page.locator('.card.due').nth(2)).toContainText('From 12:00');
  await expect(page.getByText("NCAA's published texts differ on compensation").first()).toBeVisible();
  await page.locator('.card.due summary').first().click();
  await expect(page.getByText('it shall provide the passengers with reason(s)').first()).toBeVisible();
});

test('the clock and the duties move each minute', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-21T11:59:30+01:00') });
  await enter(page);
  await tap(page, 'Show what applies');
  await expect(page.getByRole('heading', { name: '1 h 59 min late' })).toBeVisible();
  await expect(page.locator('.card.due')).toHaveCount(2);
  await page.clock.runFor(60_000);
  await expect(page.getByRole('heading', { name: '2 h late' })).toBeVisible();
  await expect(page.locator('.card.due')).toHaveCount(3);
});

test('sample to letter', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Try a reported delay' }).first().click();
  await toSampleLetter(page);
  await expect(page.getByText('Sample details, not a real person.')).toBeVisible();
  await page.getByRole('tab', { name: 'NCAA complaint' }).click();
  await expect(page.getByTestId('complaint')).toHaveValue(
    /^SAMPLE FOR LEARNING[^]*Passenger Complaint against Air Peace/,
  );
});

test('a cancellation told at the gate', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await enter(page);
  await pick(page, 'Cancelled');
  await page.getByLabel('They told you: time').fill('10:30');
  await fare(page, '85,000');
  await tap(page, 'Show what applies');
  await expect(page.getByText('At least ₦21,250.')).toBeVisible();
});

test('outside Nigeria', async ({ page }) => {
  await enter(page);
  await page.getByLabel('To', { exact: true }).selectOption('Outside Nigeria');
  await expect(page.getByText('Gateside covers flights within Nigeria.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show what applies' })).toBeDisabled();
});

test('form errors', async ({ page }) => {
  await page.goto('/check');
  await tap(page, 'Show what applies');
  for (const t of ['Pick an airline.', 'Pick both cities.', 'Set the scheduled time.'])
    await expect(page.getByText(t)).toBeVisible();
  await page.goto('/check?e=delay&a=Air+Peace&f=Lagos&t=Enugu&st=waiting');
  await expect(page.getByText('This link is missing some details.')).toBeVisible();
  await expect(page.getByLabel('Airline', { exact: true })).toHaveValue('Air Peace');
});

test('a wrong phone date shows nothing else', async ({ page }) => {
  await page.clock.setFixedTime('2025-01-01T12:00:00+01:00');
  await enter(page);
  await tap(page, 'Show what applies');
  await expect(page.getByText("This phone's date is set to Wed 1 Jan 2025.")).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(0);
});

test('shared page: two phones, count 2', async ({ browser }) => {
  const contexts = [await browser.newContext(), await browser.newContext()];
  await fakeApi(contexts);
  const pages = await Promise.all(contexts.map((c) => c.newPage()));
  for (const page of pages) {
    await page.goto(`/flight?f=${SAMPLE}`);
    await page.getByRole('group', { name: 'Did you get refreshments?' }).getByText('No', { exact: true }).click();
    await tap(page, 'Add my report');
    await expect(page.getByText('Added. You can change or remove it from this device.')).toBeVisible();
  }
  for (const page of pages) {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Anonymous reports on this page: 2' })).toBeVisible();
    await expect(page.getByText('0 yes, 2 no.')).toBeVisible();
  }
  await tap(pages[0]!, 'Remove my report');
  await expect(pages[0]!.getByRole('heading', { name: 'Anonymous reports on this page: 1' })).toBeVisible();
  for (const c of contexts) await c.close();
});

test('a reply that never comes does not leave the report sending', async ({ page, context }) => {
  await page.clock.install();
  await fakeApi([context]);
  await page.goto(`/flight?f=${SAMPLE}`);
  await expect(page.getByRole('heading', { name: 'Anonymous reports on this page: 0' })).toBeVisible();
  let stall = true;
  await context.route('**/api/flight/answers', (route) => (stall ? undefined : route.fallback()));
  await page.getByRole('group', { name: 'Did you get refreshments?' }).getByText('No', { exact: true }).click();
  await tap(page, 'Add my report');
  await expect(page.getByRole('button', { name: 'Sending' })).toBeDisabled();
  await page.clock.runFor(10_500);
  await expect(page.getByText('It will not count twice.')).toBeVisible();
  stall = false;
  await tap(page, 'Add my report');
  await expect(page.getByText('Added. You can change or remove it from this device.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Anonymous reports on this page: 1' })).toBeVisible();
});

test('a garbled reply is refused, and the page still works', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let garbled = true;
  await page.route('**/api/flight**', (r) =>
    r.fulfill({ json: garbled ? { count: 3 } : tally(SAMPLE, [{ refreshments: 'no' }], null) }),
  );
  await page.goto(`/flight?f=${SAMPLE}`);
  await expect(page.getByText('Reports did not load. The clock and the clauses still work.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check what applies to me' })).toBeVisible();
  garbled = false;
  await tap(page, 'Try again');
  await expect(page.getByRole('heading', { name: 'Anonymous reports on this page: 1' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a new time is an announcement, not a wait', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-21T10:05:00+01:00');
  await enter(page);
  await pick(page, 'They gave a new time');
  await page.locator('input[type=time]').nth(1).fill('16:30');
  await tap(page, 'Show what applies');
  await expect(page.getByRole('heading', { name: '6 h 30 min later' })).toBeVisible();
  await expect(page.locator('.card.now')).toHaveCount(1);
  await expect(page.locator('.card.ahead')).toHaveCount(3);
  await expect(page.locator('.card.differs')).toContainText('Possible compensation');
});

test('the complaint opens only after the airline has had the letter', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await enter(page, '08:00');
  await tap(page, 'Show what applies');
  await tap(page, 'Prepare my claim');
  await page.getByLabel('Full name').fill('Test Person');
  await page.getByLabel("Phone or email for the airline's reply").fill('0800');
  await tap(page, 'Write my letter');
  await page.getByTestId('letter').fill('My own words.');
  await page.getByRole('tab', { name: 'NCAA complaint' }).click();
  await expect(page.getByTestId('complaint')).toHaveValue(/^DRAFT\. NOT READY TO FILE\./);
  await expect(page.getByText('Prepare now. Write to the airline first.')).toBeVisible();
  await pick(page, 'Sent, and not resolved');
  await page.getByLabel('The day you sent it').fill('2026-12-21');
  await expect(page.getByText('Ready to file')).toBeVisible();
  await page.getByRole('tab', { name: 'Airline letter' }).click();
  await expect(page.getByTestId('letter')).toHaveValue('My own words.');
});

test('calendar file', async ({ page }) => {
  await page.goto('/sample');
  await toSampleLetter(page);
  await page.getByRole('tab', { name: 'Refund date' }).click();
  await tap(page, 'Use a sample date');
  await expect(page.getByText('Day 14 is Mon 5 Oct 2026.')).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), tap(page, 'Download calendar reminder')]);
  expect(file.suggestedFilename()).toBe('gateside-refund-air-peace-20260921.ics');
  expect(readFileSync((await file.path())!, 'utf8').split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
});

test('no request or stored value carries a name, a reference, a contact or a fare', async ({ page, context }) => {
  await page.clock.setFixedTime(NOW);
  await fakeApi([context]);
  const sent: string[] = [];
  page.on('request', (r) => sent.push(`${r.url()} ${r.postData() ?? ''}`));
  await enter(page);
  await fare(page, '73911');
  await tap(page, 'Show what applies');
  await expect(page.getByText('₦73,911', { exact: true })).toBeVisible();
  await tap(page, 'Prepare my claim');
  await page.getByLabel('Full name').fill('Adaeze Testname');
  await page.getByText('Booking reference and more').click();
  await page.getByLabel('Booking reference or ticket number').fill('QX7PLM');
  await page.getByLabel("Phone or email for the airline's reply").fill('private@contact.test');
  await pick(page, 'My money back');
  await tap(page, 'Write my letter');
  await expect(page.getByTestId('letter')).toHaveValue(/73,911/);
  await tap(page, "Open this flight's shared page");
  await page.getByRole('group', { name: 'Did you get refreshments?' }).getByText('No', { exact: true }).click();
  await tap(page, 'Add my report');
  await expect(page.getByText('Added. You can change or remove it from this device.')).toBeVisible();
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  const secrets = /Adaeze|QX7PLM|private(@|%40)contact|73,?911/;
  expect(sent.join('\n')).not.toMatch(secrets);
  expect(stored).not.toMatch(secrets);
  const self = new URL(page.url()).origin;
  expect(sent.every((s) => s.startsWith(self) || s.startsWith('blob:') || s.startsWith('data:'))).toBe(true);
  expect(await context.cookies()).toEqual([]);
});

test('offline: the sample still reaches a letter', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.goto('/sample');
  await toSampleLetter(page);
  await page.goto('/rules');
  await expect(page.getByRole('heading', { name: "Over six hours: NCAA's texts differ" })).toBeVisible();
});
