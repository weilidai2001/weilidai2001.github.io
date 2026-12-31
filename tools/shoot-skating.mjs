// Captures the homepage's picture of Roller Skating Coach from the live page: a side push in the forward stride.
//
//   node tools/shoot-skating.mjs [output.jpg] [page address]
//
// It needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/skating.jpg');
const url = process.argv[3] || 'https://weilidai2001.github.io/simulation-skating/';

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 2, colorScheme: 'light' });
await page.goto(url);
await page.waitForFunction(() => window.coach);
await page.addStyleTag({ content: '#stage { position: fixed !important; inset: 0; z-index: 9; height: 750px !important; } .over, #map { visibility: hidden; } .tag { font-size: 22px !important; padding: 5px 14px !important; }' });
await page.waitForTimeout(400);
await page.evaluate(() => { coach.pose('stride', 1.2); const { controls: c, camera } = coach.stage; camera.position.sub(c.target).multiplyScalar(.88).add(c.target); for (const v of [c.target, camera.position]) { v.y -= .17; v.x -= .25; } });
await page.waitForTimeout(400);
await page.screenshot({ path: out, type: 'jpeg', quality: 86, scale: 'css' });
await browser.close();
console.log(out);
