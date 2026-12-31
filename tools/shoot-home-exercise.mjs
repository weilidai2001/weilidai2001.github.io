// Captures the homepage's picture of Home Exercise Coach from the live page: the bottom of a push-up.
//
//   node tools/shoot-home-exercise.mjs [output.jpg] [page address]
//
// It needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/home-exercise.jpg');
const url = process.argv[3] || 'https://weilidai2001.github.io/simulation-home-exercise/';

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 2, colorScheme: 'light' });
await page.goto(url);
await page.waitForFunction(() => window.coach);
await page.addStyleTag({ content: '#stage { position: fixed !important; inset: 0; z-index: 9; height: 750px !important; } .over { visibility: hidden; } .tag { font-size: 22px !important; padding: 5px 14px !important; }' });
await page.waitForTimeout(400);
await page.evaluate(() => { coach.pose('push-up', .93); const c = coach.stage.controls; c.object.position.sub(c.target).multiplyScalar(.8).add(c.target); c.target.y -= .32; c.object.position.y -= .32; });
await page.waitForTimeout(400);
await page.screenshot({ path: out, type: 'jpeg', quality: 86, scale: 'css' });
await browser.close();
console.log(out);
