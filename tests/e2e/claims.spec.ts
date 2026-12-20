import { expect, test, type Page } from '@playwright/test';

/** A broken link still leads to a full check, an old letter never leaves quietly, and nothing is thrown away unasked. */
const NOW = '2026-12-21T14:01:00+01:00';
const tap = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).click();
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const letter = (page: Page) => page.getByTestId('letter');
const clip = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

async function fill(page: Page, airline: string, to: string, fare?: string) {
  await field(page, 'Airline').selectOption(airline);
  await field(page, 'From').selectOption('Lagos');
  await field(page, 'To').selectOption(to);
  await page.getByLabel('Scheduled departure: time').fill('10:00');
  if (fare) {
    await page.getByText('Add your fare and ticket').click();
    await page.getByLabel('Fare paid').fill(fare);
  }
}
async function write(page: Page, name = 'Test Person', reference = '') {
  await page.getByRole('button', { name: 'Prepare my claim' }).click();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel("Phone or email for the airline's reply").fill('0800 000 0000');
  await page.getByText('My money back', { exact: true }).click();
  if (reference) {
    await page.getByText('Booking reference and more').click();
    await page.getByLabel('Booking reference or ticket number').fill(reference);
    await page.getByLabel("Airline's customer-care email").fill('care@example.test');
  }
  await tap(page, 'Write my letter');
  await expect(letter(page)).toBeVisible();
}
async function startNew(page: Page) {
  await page.getByLabel('Menu').click();
  await tap(page, 'Start a new check');
}
const ask = (page: Page) => page.getByRole('dialog', { name: 'Start a new check?' });

test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.setFixedTime(NOW);
});

for (const [name, path] of [
  ['no id', '/flight'],
  ['a cut id', '/flight?f=broken'],
  ['an unknown airline', '/flight?f=made-up-air_lagos_abuja_20261221_1000'],
] as const)
  test(`a shared link with ${name} still leads to a finished letter`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByText('This flight link is not complete.')).toBeVisible();
    await page.getByRole('button', { name: 'Check your flight' }).focus();
    await page.keyboard.press('Enter');
    await fill(page, 'Ibom Air', 'Abuja', '73,911');
    await expect(field(page, 'Airline')).toHaveValue('Ibom Air');
    await tap(page, 'Show what applies');
    await expect(page.getByRole('heading', { name: '4 h 1 min late' })).toBeVisible();
    await write(page);
    await expect(letter(page)).toHaveValue(/Ibom Air flight from Lagos to Abuja[^]*73,911/);
    for (let i = 0; i < 3; i++) await page.goBack();
    await expect(field(page, 'Airline')).toHaveValue('Ibom Air');
    await page.goBack();
    await expect(page.getByText('This flight link is not complete.')).toBeVisible();
  });

test('a history entry whose check is gone still gives a form that works', async ({ page }) => {
  await page.goto('/flight?f=broken');
  await page.evaluate(() => history.replaceState({ j: 'gone', step: 'flight' }, ''));
  await page.reload();
  await tap(page, 'Check your flight');
  await fill(page, 'Air Peace', 'Enugu');
  await expect(field(page, 'Airline')).toHaveValue('Air Peace');
  await page.evaluate(() => history.replaceState({ j: 'gone too', step: 'form' }, ''));
  await page.reload();
  await fill(page, 'Arik Air', 'Abuja');
  await tap(page, 'Show what applies');
  await expect(page.getByText('Arik Air').first()).toBeVisible();
});

test('a letter edited for one airline cannot leave as a letter to another', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { out: string[] };
    w.out = [];
    window.print = () => void w.out.push('print');
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => void w.out.push(`share ${d.text}`),
    });
  });
  const sent = () => page.evaluate(() => (window as unknown as { out: string[] }).out);
  await page.goto('/check');
  await fill(page, 'Ibom Air', 'Abuja', '73,911');
  await tap(page, 'Show what applies');
  await write(page, 'Test Person', 'QX7PLM');
  const mine = `${await letter(page).inputValue()}\nMy own words.`;
  await letter(page).fill(mine);

  await tap(page, 'Edit');
  await field(page, 'Airline').selectOption('Air Peace');
  await field(page, 'To').selectOption('Enugu');
  await tap(page, 'Show what applies');
  const same = page.getByRole('dialog', { name: 'Is this the same booking?' });
  await expect(same).toContainText(/Airline[^]*Ibom Air[^]*Air Peace[^]*Abuja[^]*Enugu/);
  await same.getByRole('button', { name: /^Same booking/ }).click();
  await page.getByRole('button', { name: 'Prepare my claim' }).click();
  // The address of the other airline does not follow.
  await page.getByText('Booking reference and more').click();
  await expect(page.getByLabel("Airline's customer-care email")).toHaveValue('');
  await expect(page.getByLabel('Booking reference or ticket number')).toHaveValue('QX7PLM');
  await tap(page, 'Write my letter');

  const review = page.getByRole('group', { name: 'Review the changes' });
  await expect(review).toContainText(/Airline[^]*Ibom Air[^]*Air Peace/);
  await expect(review.getByRole('alert')).toContainText(/Ibom Air, Abuja/);
  await expect(letter(page)).toHaveValue(mine);
  await page.evaluate(() => navigator.clipboard.writeText('untouched'));
  const send = isMobile
    ? page.getByRole('button', { name: 'Share', exact: true })
    : page.getByRole('link', { name: 'Email it' });
  for (const way of [page.getByRole('button', { name: 'Copy', exact: true }), send]) {
    await way.click();
    await expect(review).toBeFocused();
  }
  await page.getByRole('button', { name: 'Print or save as PDF' }).click();
  expect(await clip(page)).toBe('untouched');
  expect(await sent()).toEqual([]);
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  await expect(page.locator('.print-letter')).not.toContainText(/Ibom Air|Air Peace/);

  // The words go only after a yes, and then everything names one flight.
  await tap(page, 'Replace with a new draft');
  await tap(page, 'Keep my words');
  await expect(letter(page)).toHaveValue(mine);
  await tap(page, 'Replace with a new draft');
  await tap(page, 'Replace');
  await expect(review).toHaveCount(0);
  await tap(page, 'Copy');
  expect(await clip(page)).toMatch(/Subject: [^\n]*Lagos to Enugu[^]*QX7PLM[^]*Air Peace flight from Lagos to Enugu/);
  expect(await clip(page)).not.toMatch(/Ibom|Abuja|My own words/);
  if (!isMobile) {
    const mail = decodeURIComponent((await send.getAttribute('href'))!);
    expect(mail).toMatch(/subject=Request for Refund after Flight Delay: Lagos to Enugu[^&]*&body=[^]*Air Peace/);
    expect(mail).not.toMatch(/Ibom|Abuja|care@/);
  }
});

test('another booking starts clean, and the first claim stays open', async ({ page }) => {
  await page.goto('/check');
  await fill(page, 'Ibom Air', 'Abuja', '73,911');
  await tap(page, 'Show what applies');
  await write(page, 'First Person', 'QX7PLM');
  await letter(page).fill('First words.');
  await tap(page, 'Edit');
  await field(page, 'Airline').selectOption('Air Peace');
  await tap(page, 'Show what applies');
  await tap(page, 'Go back to the form');
  await expect(field(page, 'Airline')).toHaveValue('Air Peace');
  await tap(page, 'Show what applies');
  await tap(page, /^A different booking/);
  await expect(page.getByText('Air Peace').first()).toBeVisible();
  await expect(page.getByText('73,911')).toHaveCount(0);
  await page.goBack();
  await expect(field(page, 'Airline')).toHaveValue('Air Peace');
  await page.goForward();
  await write(page, 'Second Person');
  await expect(letter(page)).toHaveValue(/Air Peace[^]*Second Person/);
  await expect(letter(page)).not.toHaveValue(/First|QX7PLM|73,911|Ibom/);

  await page.getByLabel('Menu').click();
  await tap(page, /Open claim ?Ibom Air, Lagos to Abuja/);
  await expect(letter(page)).toHaveValue('First words.');
  await tap(page, 'Edit');
  await expect(field(page, 'Airline')).toHaveValue('Ibom Air');
  await expect(page.getByLabel('Fare paid')).toHaveValue('73911');
});

test('words kept after a small change leave only once checked', async ({ page }) => {
  await page.goto('/check');
  await fill(page, 'Ibom Air', 'Abuja', '73,911');
  await tap(page, 'Show what applies');
  await write(page);
  await letter(page).fill('My words, with no facts in them.');
  // A new time from the airline is news about the same flight, so nothing asks.
  await tap(page, 'Edit');
  await page.getByText('They gave a new time', { exact: true }).click();
  await page.getByLabel('New departure: time').fill('16:50');
  await page.getByLabel('They told you: time').fill('09:50');
  await tap(page, 'Show what applies');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Prepare my claim' }).click();
  await page.getByLabel('Full name').fill('New Name');
  await tap(page, 'Write my letter');
  const review = page.getByRole('group', { name: 'Review the changes' });
  await expect(review).toContainText(/What happened[^]*Moved to/);
  await expect(review).toContainText(/Name[^]*Test Person[^]*New Name/);
  await tap(page, 'I checked it, use my words');
  await expect(review).toHaveCount(0);
  await tap(page, 'Copy');
  expect(await clip(page)).toBe('My words, with no facts in them.');
});

test('the NCAA link waits for an edited complaint to be reviewed', async ({ page }) => {
  await page.goto('/check');
  await fill(page, 'Ibom Air', 'Abuja');
  await tap(page, 'Show what applies');
  await write(page);
  await page.getByRole('tab', { name: 'NCAA complaint' }).click();
  await page.getByTestId('complaint').fill('My complaint.');
  await page.getByText('Sent, and not resolved').click();
  await page.getByLabel('The day you sent it').fill('2026-12-21');
  const portal = page.getByRole('link', { name: "Open NCAA's portal" });
  await expect(portal).toHaveCount(0);
  await tap(page, 'Review your complaint first');
  await expect(page.getByRole('group', { name: 'Review the changes' })).toBeFocused();
  await tap(page, 'I checked it, use my words');
  await expect(portal).toHaveAttribute('target', '_blank');
});

test('starting again asks first when there is anything to lose', async ({ page }) => {
  await page.goto('/check');
  await startNew(page);
  await expect(ask(page)).toHaveCount(0);
  await field(page, 'Airline').selectOption('Ibom Air');
  await startNew(page);
  await expect(ask(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(ask(page)).toHaveCount(0);
  await expect(page.getByLabel('Menu').first()).toBeFocused();
  await expect(field(page, 'Airline')).toHaveValue('Ibom Air');
  await startNew(page);
  await tap(page, 'Discard and start new');
  await expect(field(page, 'Airline')).toHaveValue('');

  await page.getByText('Add your fare and ticket').click();
  await page.getByLabel('Fare paid').fill('50,000');
  await startNew(page);
  await tap(page, 'Stay here');
  await expect(page.getByLabel('Fare paid')).toHaveValue('50,000');
  await page.reload();
  await expect(page.getByLabel('Fare paid')).toHaveValue('');
  await expect(page.getByText(/The fare was cleared when the page reloaded/)).toBeVisible();
});

test('discarding a flight stops offering it, and leaves another tab alone', async ({ page, context }) => {
  const other = await context.newPage();
  await other.clock.setFixedTime(NOW);
  await other.goto('/check');
  await fill(other, 'Arik Air', 'Abuja');
  await page.goto('/check');
  await fill(page, 'Ibom Air', 'Abuja');
  await tap(page, 'Show what applies');
  await startNew(page);
  await tap(page, 'Discard and start new');
  await page.reload();
  await expect(field(page, 'Airline')).toBeEnabled();
  await expect(page.getByText('Your last check')).toHaveCount(0);
  await expect(field(other, 'Airline')).toHaveValue('Arik Air');
  // A sample is nobody's work.
  await page.goto('/sample');
  await page.getByRole('link', { name: 'See what applies' }).click();
  await startNew(page);
  await expect(field(page, 'Airline')).toHaveValue('');
});

test('links that leave Gateside open a new tab, and the logo is on every page', async ({ page }) => {
  for (const path of ['/', '/rules', '/evidence', '/sample', '/check', '/nothing-here']) {
    await page.goto(path);
    await expect(page.locator('header .logo-mark')).toBeVisible();
    const stay = await page
      .locator('a[href^="http"]:not([target="_blank"])')
      .evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
    expect(stay, path).toEqual([]);
  }
});

test('the letter fits what happened, and grows into a follow-up and a complaint', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => void window.dispatchEvent(new Event('beforeprint'));
  });
  await page.goto('/check');
  await fill(page, 'Ibom Air', 'Abuja');
  await page.getByText('It has left', { exact: true }).click();
  await page.getByLabel('It left: time').fill('10:14');
  await tap(page, 'Show what applies');
  await page.getByRole('button', { name: 'Prepare my claim' }).click();
  await page.getByLabel('Full name').fill('Test Person');
  await page.getByLabel("Phone or email for the airline's reply").fill('0800 000 0000');
  const reason = page.getByRole('group', { name: 'Did they tell you the reason for the delay?' });
  await expect(page.getByLabel(/When did they tell you/)).toHaveCount(0);
  await reason.getByText('Yes', { exact: true }).click();
  await page.getByLabel(/When did they tell you/).fill('10:10');
  await tap(page, 'Write my letter');
  await expect(
    page.getByText('Request for Written Confirmation of the Reason for Flight Delay', { exact: true }),
  ).toBeVisible();
  await expect(letter(page)).toHaveValue(/a delay of 14 minutes[^]*I was given a reason at 10:10 WAT\./);
  await expect(letter(page)).not.toHaveValue(/compensation|refund/i);

  await page.getByRole('link', { name: 'Back to details' }).click();
  await reason.getByText('Not sure', { exact: true }).click();
  await tap(page, 'Update my letter');
  await expect(letter(page)).toHaveValue(
    /Subject: Request for Explanation of Flight Delay: Lagos to Abuja, 21 December 2026/,
  );
  await tap(page, 'Print or save as PDF');
  expect(await page.title()).toBe('Request for Explanation of Flight Delay: Lagos to Abuja, 21 December 2026');
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));

  // A clause nobody has checked is pointed out, and the passenger's own subject is kept for the email.
  const first = await letter(page).inputValue();
  await letter(page).fill(first.replace('19.6.1.1 ', '19.66.6.6 ').replace(/Subject: .*/, 'Subject: My own subject'));
  await expect(page.getByRole('alert').filter({ hasText: '19.66.6.6' })).toContainText('Gateside has no record of');
  await letter(page).fill(first);

  await expect(page.getByText('Follow-up', { exact: true })).toHaveCount(0);
  await page.getByText('Sent, waiting for an answer', { exact: true }).click();
  await page.getByLabel('The day you sent it').fill('2026-12-21');
  await tap(page, 'Write a follow-up');
  await expect(letter(page)).toHaveValue(
    /Subject: Follow-up to My Letter of 21 December 2026[^]*I have not received a reply/,
  );
  await page.getByText('First letter', { exact: true }).click();
  await expect(letter(page)).toHaveValue(first);

  await page.getByRole('tab', { name: 'NCAA complaint' }).click();
  await page.getByText('Sent, and not resolved').click();
  await page.getByText('Yes, but not settled').click();
  await expect(page.getByTestId('complaint')).toHaveValue(/Ibom Air has replied, but the matter remains unresolved/);
  await page.getByText('Resolved', { exact: true }).click();
  await expect(page.getByText('Resolved, so there is nothing to file')).toBeVisible();
  await expect(page.getByTestId('complaint')).toHaveCount(0);
  await expect(page.getByRole('link', { name: "Open NCAA's portal" })).toHaveCount(0);
});
