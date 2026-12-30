// Captures the homepage's picture of Castle Parkour from the live page: Kit on the green bridge.
//
//   node tools/shoot-castle-parkour.mjs [output.jpg] [page address]
//
// It needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/castle-parkour.jpg');
const url = process.argv[3] || 'https://weilidai2001.github.io/simulation-castle-parkour/';

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 2 });
await page.goto(url);
await page.waitForSelector('#load', { state: 'detached', timeout: 60000 });
await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; } .sheet * { visibility: hidden !important; }' });
await page.evaluate(async () => {
  game.begin(); game.player.teleport([13.6, 26.6, 3.6], 0.35);
  await new Promise(r => setTimeout(r, 500));
  game.manual = true; game.view([-12, 36, 58], [9.5, 15.5, 8], 42);
});
await page.screenshot({ path: out, type: 'jpeg', quality: 84, scale: 'css' });
await browser.close();
console.log(out);
