// Captures the homepage's picture of Kingston, Told in Thread from the live page: one scene, held
// still, without the captions and controls.
//
//   node tools/shoot-kingston.mjs [output.jpg]
//   SCENE=coaches AT=5 node tools/shoot-kingston.mjs   try another scene, at a given second

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/kingston.jpg');
const { SCENE = 'may', AT = '6', BASE = 'https://weilidai2001.github.io/kingston-history/' } = process.env;

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 740 } });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(BASE);
await page.waitForSelector('body.ready', { timeout: 30000 });
// with the captions gone the scene can use the full height; it lays itself out again on a resize
await page.addStyleTag({ content: ':root { --deck: 24px !important; } .label, #year, #thread, #wait { display: none !important; }' });
await page.setViewportSize({ width: 1200, height: 750 });
await page.waitForTimeout(500);
await page.evaluate(([id, t]) => window.kingston.pose(id, t), [SCENE, Number(AT)]);
await page.waitForTimeout(800);
await page.screenshot({ path: out, type: 'jpeg', quality: 78 });
await browser.close();
console.log(out);
