import { mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import sharp from 'sharp';

/** Takes the landing's captures from a running build: BASE_URL, or the local Worker. */
const BASE = process.env.BASE_URL ?? 'http://localhost:8787';
const OUT = 'public/landing';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const tap = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

async function open(width: number, height: number, path: string) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** Scrolls the part that matters to just under the page's header, then takes what is on screen. */
async function shot(page: Page, target: string, name: string) {
  await page.locator(target).evaluate((el) => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 76);
  });
  await sharp(await page.screenshot())
    .webp({ quality: 88 })
    .toFile(`${OUT}/${name}.webp`);
}

async function run(suffix: string, width: number, height: number) {
  const form = await open(width, height, '/check');
  await form.locator('label.option', { hasText: /^Delayed$/ }).click();
  await form.getByLabel('Airline').selectOption('Air Peace');
  await form.getByLabel('From').selectOption('Lagos');
  await form.getByLabel('To', { exact: true }).selectOption('Enugu');
  await form.locator('input[type=date]').first().fill('2026-09-21');
  await form.locator('input[type=time]').first().fill('06:45');
  await form.getByText('They gave a new time').click();
  await form.locator('input[type=time]').nth(1).fill('16:50');
  await shot(form, 'main', `form${suffix}`);

  const page = await open(width, height, '/sample');
  await page.getByRole('link', { name: 'See what applies' }).click();
  await shot(page, '[data-shot=result]', `result${suffix}`);
  await tap(page, 'Prepare my claim');
  await tap(page, 'Use sample details');
  await tap(page, 'Write my letter');
  const pack = suffix ? '#panel' : '[data-shot=pack]';
  await shot(page, pack, `letter${suffix}`);
  await page.getByRole('tab', { name: 'Refund date' }).click();
  await tap(page, 'Use a sample date');
  await shot(page, pack, `refund${suffix}`);
}

async function share() {
  const page = await open(1200, 630, '/');
  await page.addStyleTag({
    content: '.nav, .hero .small { display: none !important } .hero { padding-top: 64px !important }',
  });
  await sharp(await page.screenshot())
    .resize(1200, 630)
    .png({ palette: true })
    .toFile('public/share.png');
}

try {
  await Promise.all([run('', 1200, 700), run('-phone', 412, 550), share()]);
  console.log(`Captured from ${BASE}`);
} finally {
  await browser.close();
}
