import { expect, test, type Page } from '@playwright/test';

/** One flight per journey: no tab, reload or Back button may mix two flights or lose one quietly. */
const NOW = '2026-12-21T14:01:00+01:00';
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, text: string) => page.getByText(text, { exact: true }).click();
const letter = (page: Page) => page.getByTestId('letter');

interface Flight {
  airline: string;
  to: string;
  fare?: string;
  time?: string;
}
async function check(page: Page, { airline, to, fare, time = '10:00' }: Flight) {
  await page.goto('/check');
  await page.getByLabel('Airline', { exact: true }).selectOption(airline);
  await page.getByLabel('From', { exact: true }).selectOption('Lagos');
  await page.getByLabel('To', { exact: true }).selectOption(to);
  await page.getByLabel('Scheduled departure: time').fill(time);
  if (fare) {
    await page.getByText('Add your fare and ticket').click();
    await page.getByLabel('Fare paid').fill(fare);
  }
  await tap(page, 'Show what applies');
  await expect(page.getByRole('heading', { name: /late$/ })).toBeVisible();
}
async function details(page: Page, name: string) {
  await tap(page, 'Prepare my claim');
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel("Phone or email for the airline's reply").fill('0800 000 0000');
  if (await page.getByText('My money back', { exact: true }).isVisible()) await pick(page, 'My money back');
}
async function claim(page: Page, flight: Flight, name: string) {
  await check(page, flight);
  await details(page, name);
  await tap(page, 'Write my letter');
  await expect(letter(page)).toBeVisible();
}
const A = { airline: 'Ibom Air', to: 'Abuja', fare: '73,911' };
const B = { airline: 'Air Peace', to: 'Enugu', fare: '85,000' };

test('two tabs never share a flight', async ({ context }) => {
  await context.clock.install({ time: new Date(NOW) });
  const a = await context.newPage();
  await claim(a, A, 'First Person');
  const b = await context.newPage();
  await claim(b, B, 'Second Person');

  await a.bringToFront();
  await context.clock.runFor(130_000);
  await expect(letter(a)).toHaveValue(/Ibom Air flight from Lagos to Abuja[^]*73,911[^]*First Person/);
  await expect(letter(a)).not.toHaveValue(/Air Peace|Enugu|85,000|Second/);
  await a.getByRole('tab', { name: 'NCAA complaint' }).click();
  await expect(a.getByTestId('complaint')).toHaveValue(/Airline: Ibom Air/);
  await a.getByRole('tab', { name: 'Airline letter' }).click();

  // A sample opened in the other tab stays there too.
  await b.goto('/sample');
  await b.getByRole('link', { name: 'See what applies' }).click();
  await tap(b, 'Prepare my claim');
  await tap(b, 'Use sample details');
  await tap(b, 'Write my letter');
  await expect(letter(b)).toHaveValue(/^SAMPLE/);
  await context.clock.runFor(70_000);
  await expect(letter(a)).toHaveValue(/Ibom Air flight from Lagos to Abuja/);
  await expect(letter(a)).not.toHaveValue(/SAMPLE/);
});

test('Back and Forward keep every answer', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await check(page, A);
  await page.goBack();
  for (const [label, value] of [
    ['Airline', 'Ibom Air'],
    ['From', 'Lagos'],
    ['To', 'Abuja'],
    ['Scheduled departure: time', '10:00'],
    ['Fare paid', '73,911'],
  ] as const)
    await expect(page.getByLabel(label, { exact: true })).toHaveValue(value);
  await page.goForward();
  await expect(page.getByText('\u20a673,911', { exact: true })).toBeVisible();
  await details(page, 'Test Person');
  await tap(page, 'Write my letter');
  await expect(letter(page)).toHaveValue(/Test Person/);
  await page.goBack();
  await expect(page.getByLabel('Full name')).toHaveValue('Test Person');
  await page.goForward();
  await expect(letter(page)).toHaveValue(/Test Person/);
});

test('the Back control returns one step at a time', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await claim(page, A, 'Test Person');
  const back = (to: string) => page.getByRole('link', { name: `Back to ${to}` }).click();
  await back('details');
  await expect(page.getByLabel('Full name')).toHaveValue('Test Person');
  await back('result');
  await expect(page.getByRole('heading', { name: '4 h 1 min late' })).toBeVisible();
  await back('flight');
  await expect(page.getByLabel('Airline', { exact: true })).toHaveValue('Ibom Air');
  await back('home');
  await expect(page).toHaveURL('/');
});

test('a result opened from a link still has a way back', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/check?e=delay&a=Air+Peace&f=Lagos&t=Enugu&s=202612211000&st=waiting');
  await page.getByRole('link', { name: 'Back to flight' }).click();
  await expect(page.getByLabel('Airline', { exact: true })).toHaveValue('Air Peace');
  await page.goto('/check?e=delay&a=Air+Peace&f=Lagos&t=Enugu&s=202612211000&st=waiting');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Airline', { exact: true }).selectOption('Arik Air');
  await tap(page, 'Show what applies');
  await expect(page.getByText('Arik Air').first()).toBeVisible();
});

test('a reload keeps the flight, clears what is private and says so', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await claim(page, A, 'Private Person');
  await letter(page).fill('My own private words.');
  const saved = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(saved).not.toMatch(/Private Person|private words|73,?911|0800 000/);
  await page.reload();
  await expect(page.getByText(/This page reloaded, so the details and letter you had here were cleared/)).toBeVisible();
  await expect(page.getByText('Ibom Air').first()).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveValue('');
});

test('a claim kept on purpose survives a reload, and starting new removes it', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await check(page, A);
  await details(page, 'Kept Person');
  await page.getByText('Keep this claim if the page reloads').click();
  await tap(page, 'Write my letter');
  await letter(page).fill('Words I chose to keep.');
  await page.reload();
  await expect(letter(page)).toHaveValue('Words I chose to keep.');
  await page.getByLabel('Menu').click();
  await tap(page, 'Start a new check');
  await tap(page, 'Stay here');
  await expect(letter(page)).toHaveValue('Words I chose to keep.');
  await page.getByLabel('Menu').click();
  await tap(page, 'Start a new check');
  await tap(page, 'Discard and start new');
  await expect(page.getByLabel('Airline', { exact: true })).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))).not.toMatch(
    /Kept|chose to keep/,
  );
  await page.goBack();
  await expect(page.getByText('No claim is open in this tab')).toBeVisible();
});

test('the claim address alone never guesses a flight', async ({ page, context }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/pack');
  await expect(page.getByText('No claim is open in this tab')).toBeVisible();
  await check(page, A);
  const other = await context.newPage();
  await other.clock.setFixedTime(NOW);
  await other.goto('/pack');
  await expect(other.getByText('No claim is open in this tab')).toBeVisible();
  await other.getByRole('button', { name: /^Resume Ibom Air, Lagos to Abuja/ }).click();
  await expect(other.getByRole('heading', { name: '4 h 1 min late' })).toBeVisible();
  // The fare was never stored, so it cannot come back.
  await expect(other.getByText('73,911')).toHaveCount(0);
});

test('edits outlive changed answers until a new draft is asked for', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await claim(page, A, 'Test Person');
  await letter(page).fill('My letter.');
  await page.getByRole('tab', { name: 'NCAA complaint' }).click();
  await expect(page.getByRole('link', { name: "Open NCAA's portal" })).toHaveCount(0);
  await page.getByTestId('complaint').fill('My complaint.');
  await pick(page, 'Sent, and not resolved');
  await page.getByLabel('The day you sent it').fill('2026-12-21');
  await page.getByText('A copy of your ticket.').click();
  await expect(page.getByTestId('complaint')).toHaveValue('My complaint.');
  await expect(page.getByText(/Your words are still here, unchanged/)).toBeVisible();
  await tap(page, 'Replace with a new draft');
  await tap(page, 'Replace');
  await expect(page.getByRole('link', { name: "Open NCAA's portal" })).toBeVisible();
  await expect(page.getByTestId('complaint')).toHaveValue(/Subject: Passenger Complaint against Ibom Air/);
  await page.getByRole('tab', { name: 'Airline letter' }).click();
  await expect(letter(page)).toHaveValue('My letter.');

  // New facts for the same claim: the words stay, with a warning.
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByLabel('Scheduled departure: time').fill('09:00');
  await tap(page, 'Show what applies');
  await page.getByRole('button', { name: /^Same booking/ }).click();
  await tap(page, 'Prepare my claim');
  await tap(page, 'Write my letter');
  await expect(letter(page)).toHaveValue('My letter.');
  await expect(page.getByText(/Your words are still here, unchanged/)).toBeVisible();
});

test('a sample is marked when copied, even after the marker is edited out', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/sample');
  await page.getByRole('link', { name: 'See what applies' }).click();
  await tap(page, 'Prepare my claim');
  await tap(page, 'Use sample details');
  await tap(page, 'Write my letter');
  await letter(page).fill('Looks like a real claim.');
  await expect(page.getByText('Sample. Not a real claim. Do not send.')).toBeVisible();
  await tap(page, 'Copy');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^SAMPLE FOR LEARNING\. NOT A REAL CLAIM[^]*Looks like/,
  );
  await expect(page.locator('.print-letter')).toContainText('SAMPLE FOR LEARNING');
});

test('it works when the browser refuses storage', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(() => {
    for (const k of ['getItem', 'setItem', 'removeItem'] as const)
      Storage.prototype[k] = () => {
        throw new DOMException('denied', 'SecurityError');
      };
  });
  await claim(page, A, 'Test Person');
  await expect(letter(page)).toHaveValue(/Ibom Air flight from Lagos to Abuja/);
  await page.goBack();
  await page.goBack();
  await page.goBack();
  await expect(page.getByLabel('Airline', { exact: true })).toHaveValue('Ibom Air');
});
