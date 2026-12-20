import { chromium } from '@playwright/test';
import sharp from 'sharp';

/** Makes the picture shown when a link to Gateside is shared, from a running build: BASE_URL, or the local Worker. */
const BASE = process.env.BASE_URL ?? 'http://localhost:8787';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({
    content:
      '.bar > :not(.wordmark), .hero .small { display: none !important } .bar { position: absolute; top: 28px; left: 56px; width: auto; margin: 0; padding: 0; background: none; border: 0; box-shadow: none } .wordmark { font-size: 30px } .wordmark svg { width: 40px; height: 40px } .hero { min-height: 630px; padding: 40px 56px 0 !important }',
  });
  await sharp(await page.screenshot())
    .png({ palette: true })
    .toFile('public/share.png');
  console.log(`Captured from ${BASE}`);
} finally {
  await browser.close();
}
