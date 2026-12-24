// Captures the homepage's picture of Fruit, Rearranged from the live page: a lime and some berries, each
// whole, part way and finished, as six boards on the wall.
//
//   node tools/shoot-fruits.mjs [output.jpg] [height] [page address]
//
// It stays in colour, and needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/fruits.jpg');
const height = +(process.argv[3] || 750);
const url = process.argv[4] || 'https://weilidai2001.github.io/simulation-fruits/';
const rows = [['armchair', [0, 30, 100]], ['ice-lolly', [0, 52, 100]]];

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const shoot = async ([id, moments]) => {
  // reduced motion: nothing moves unless the slider does
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, reducedMotion: 'reduce' });
  await page.goto(`${url}#${id}`);
  await page.waitForSelector('#load', { state: 'detached', timeout: 60000 });
  const cells = [];
  for (const t of moments) {
    await page.locator('#scrub').fill(String(t));
    await page.addStyleTag({ content: 'header, main, #note { visibility: hidden; position: absolute !important; height: 0 !important; overflow: hidden; }' });
    await page.evaluate(() => dispatchEvent(new Event('resize')));
    await page.waitForTimeout(600);
    const h = 850, w = (h * 400) / (height / 2);
    cells.push((await page.screenshot({ type: 'png', clip: { x: 700 - w / 2, y: 112, width: w, height: h } })).toString('base64'));
    await page.evaluate(() => document.querySelectorAll('body > style, head > style:last-of-type').forEach((s) => /visibility: hidden; position/.test(s.textContent) && s.remove()));
  }
  await page.close();
  return cells;
};
const cells = (await Promise.all(rows.map(shoot))).flat();
const sheet = await browser.newPage({ viewport: { width: 1200, height } });
await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(3,400px)">${cells.map((c) => `<img src="data:image/png;base64,${c}" style="width:400px;height:${height / 2}px;display:block">`).join('')}`);
await sheet.waitForTimeout(300);
await sheet.screenshot({ path: out, type: 'jpeg', quality: 84 });
await browser.close();
console.log(out);
