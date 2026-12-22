// Captures the homepage's picture of the UK Road Trainer from the live page.
//
//   node tools/shoot-road-trainer.mjs [output.jpg] [seed] [seconds]
//
// Like the toy stall's, this one stays in colour and needs a graphics card.

import { chromium } from 'playwright';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'images/road-trainer.jpg');
const seed = Number(process.argv[3] || 11), seconds = Number(process.argv[4] || 7.5);

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
page.on('pageerror', e => console.error('page error:', e.message));
await page.goto('https://weilidai2001.github.io/simulation-car-driving/');
await page.click('[data-l=manor]');
await page.click('[data-v=drive]');
await page.click('#start');
// Replay a fixed bit of traffic, rolling up towards the line, then hold it still.
await page.evaluate(([seed, seconds]) => {
  const t = window.__trainer;
  t.S.round.seed = seed;
  t.begin(true);
  const p = t.S.sim.player;
  for (let i = 0; i < seconds * 60; i++) {
    const left = p.route.sLine - p.s - p.len / 2 - 9;
    t.S.sim.cmd = p.v * p.v / 6 > left ? { gas: 0, brake: 1 } : { gas: 1, brake: 0 };
    t.S.sim.step();
  }
  t.S.state = 'hold';
}, [seed, seconds]);
await page.addStyleTag({ content: '.top, .ctl, .toast { display: none !important; }' });
await page.waitForTimeout(700);
await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
await browser.close();
console.log(out);
