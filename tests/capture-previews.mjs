// Regenerates the README screenshots into docs/. Run: node tests/capture-previews.mjs (with `npm run preview` running on :4173)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const URL = process.env.PREVIEW_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'), args: process.platform === 'win32' ? [] : ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await page.screenshot({ path: 'docs/preview-title.png' });
await page.click('#btnPlay'); await page.waitForTimeout(250);
// light up a few stages for the map screenshot
await page.screenshot({ path: 'docs/preview-map.png' });
await page.click('.level-card:not(.locked)'); await page.waitForTimeout(2700);
await page.screenshot({ path: 'docs/preview-gameplay.png' });
// co-op lobby screenshot
await page.evaluate(() => window.__bolt.openCoop());
await page.waitForTimeout(200);
await page.screenshot({ path: 'docs/preview-coop.png' });
await browser.close();
console.log('previews saved');
