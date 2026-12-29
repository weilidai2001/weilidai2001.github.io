// Captures the homepage's picture of Car Castle from the live page: the castle with its toys out driving.
//
//   node tools/shoot-car-castle.mjs [output.jpg] [page address]
//
// It needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/car-castle.jpg');
const url = process.argv[3] || 'https://weilidai2001.github.io/simulation-car-castle/';

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 750 }, deviceScaleFactor: 2 });
await page.goto(url);
await page.waitForSelector('#load', { state: 'detached', timeout: 60000 });
await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; } #pins * { visibility: hidden !important; }' });
// Park the toys where they show well, then look from low down at the front
await page.evaluate(() => {
  document.getElementById('traffic').click();
  const spots = { blue: [5, 0.1, 31, 2.75], dino: [-5, 9.9, 3, -0.25], red: [27, 0.1, 13, -0.35], green: [-22, 0.1, 26, 0.5], black: [36, 0.9, -19.4, 3.14] };
  for (const [id, [x, y, z, a]] of Object.entries(spots)) {
    const b = castle.byId[id].v.body; b.setTranslation({ x, y, z }, true); b.setRotation({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  castle.controls.minDistance = 1; castle.camera.position.set(22, 27, 62); castle.controls.target.set(-3, 4, 0);
});
await page.waitForTimeout(1500);
await page.screenshot({ path: out, type: 'jpeg', quality: 84, scale: 'css' });
await browser.close();
console.log(out);
