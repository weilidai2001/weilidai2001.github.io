// Captures the homepage's picture of The Balancing Toy Stall from the live page.
//
//   node tools/shoot-toy-stall.mjs [output.jpg]
//
// Unlike the game frames (tools/shoot.mjs) this one stays in colour. It needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/toy-stall.jpg');

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
await page.goto('https://weilidai2001.github.io/simulation-xmas-market-stall/?pr=1');
await page.waitForSelector('#load.off', { state: 'attached', timeout: 90000 });
await page.waitForTimeout(6000);
await page.addStyleTag({ content: '#dock, #pad, #lift, #load { display: none !important; }' });
await page.waitForTimeout(500);
await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
await browser.close();
console.log(out);
