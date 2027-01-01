// Captures the homepage's picture of Into the Murals from the live page: the hadrosaurs at the river.
//
//   node tools/shoot-murals.mjs [output.jpg] [page address] [scene: forest, river or canyon]
//
// It needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/murals.jpg');
const url = process.argv[3] || 'https://weilidai2001.github.io/simulation-murals/';
const scene = process.argv[4] || 'river';

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 2 });
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('requestfailed', (r) => problems.push(`${r.url()} ${r.failure()?.errorText}`));
page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
await page.goto(url);
await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 50000 });
await page.addStyleTag({ content: '#wall, .hud { display: none !important; }' });
await page.evaluate((s) => { murals.at(s, 0.5, s === 'river' ? 1.5 : 0); }, scene);
await page.waitForTimeout(300);
await page.screenshot({ path: out, type: 'jpeg', quality: 86, scale: 'css' });
await browser.close();
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
console.log(out);
