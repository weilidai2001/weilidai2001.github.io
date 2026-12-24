// Captures the homepage's picture of Keep My Cat from the live game: three moments of it, side by
// side on phones.
//
//   node tools/shoot-keep-my-cat.mjs [output.jpg]
//   BASE=http://localhost:5173/ node tools/shoot-keep-my-cat.mjs   try a local copy

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/keep-my-cat.jpg');
const url = process.env.BASE || 'https://weilidai2001.github.io/keep-my-cat-2026/';

const browser = await chromium.launch();
const phone = await browser.newPage({ viewport: { width: 375, height: 700 }, deviceScaleFactor: 2 });
phone.on('pageerror', (e) => console.error('page error:', e.message));

const shots = [];
const press = (name) => phone.getByRole('button', { name }).click();
const snap = async () => {
  await phone.mouse.move(0, 0);
  await phone.waitForTimeout(2000); // let the picture arrive and the balance count up
  shots.push(`data:image/png;base64,${(await phone.screenshot()).toString('base64')}`);
};

await phone.goto(url);
await snap();
for (const name of ['Start', 'Skip intro', /^Start mission/, 'No, it takes too long.', 'Continue']) await press(name);
await press(/^Start mission/);
await snap();
for (const name of ['Sounds fun!', 'Continue']) await press(name);
await snap();

const [title, mission, map] = shots;
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
await page.setContent(`<style>
  body { margin: 0; height: 750px; display: flex; justify-content: center; align-items: center; gap: 44px;
    background: radial-gradient(circle at 50% 40%, #6a7d89, #44545f); }
  img { width: 310px; border: 9px solid #14191d; border-radius: 40px; box-shadow: 0 24px 48px rgb(0 0 0 / 35%); }
</style>${[mission, title, map].map((src) => `<img src="${src}">`).join('')}`);
await page.screenshot({ path: out, type: 'jpeg', quality: 84 });
await browser.close();
console.log(out);
