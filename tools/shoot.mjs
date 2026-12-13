// Captures the preview frames shown on the homepage.
//
//   node tools/shoot.mjs                 every game in games.json
//   node tools/shoot.mjs eink-chess ...  just these
//   BASE=http://localhost:8650/ node tools/shoot.mjs eink-battleship   try a local copy
//
// Each game has a module in tools/shots/<id>.mjs:
//
//   export const device = 'tablet';           // or 'laptop' (keyboard games)
//   export default async function shoot({ url, newPage, snap, log }) { ... }
//
//   newPage()            a fresh page in its own browser context (own storage), so two pages can
//                        play each other as two devices
//   snap(page, caption)  saves the next frame: shots/<id>/1.png, 2.png ... with its caption
//   snap(page, caption, { first: true })
//                        puts this frame at the front instead. Frame 1 is the one people see first
//                        (and the only one with scripts off), so make it a moment from mid-game,
//                        even though it happens after the opening screens.
//
// Frames are saved as 16-level greyscale PNGs, the levels an e-ink Carta panel shows.

import { chromium } from 'playwright';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Boox Note Air 2: 1404 x 1872 panel, Android 11. Its browser lays pages out about 702 px wide.
const DEVICES = {
  tablet: {
    context: {
      viewport: { width: 702, height: 936 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      userAgent:
        'Mozilla/5.0 (Linux; Android 11; NoteAir2) AppleWebKit/537.36 (KHTML, like Gecko) ' +
        'Chrome/101.0.4951.61 Safari/537.36',
    },
    out: '600x800',
  },
  laptop: {
    context: { viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 },
    out: '800x600',
  },
};

const games = JSON.parse(await readFile(join(root, 'games.json'), 'utf8'));
const wanted = process.argv.slice(2);
const list = wanted.length ? wanted.map((id) => games.find((g) => g.id === id) || { id }) : games;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;

for (const game of list) {
  if (!game.url) {
    console.error(`${game.id}: not in games.json`);
    failed++;
    continue;
  }
  const started = Date.now();
  const log = (...a) => console.log(`[${game.id}]`, ...a);
  const mod = await import(pathToFileURL(join(root, 'tools', 'shots', `${game.id}.mjs`)).href).catch((e) => {
    console.error(`${game.id}: no tools/shots/${game.id}.mjs (${e.message})`);
    return null;
  });
  if (!mod) {
    failed++;
    continue;
  }
  const device = DEVICES[mod.device || 'tablet'];
  const url = process.env.BASE || game.url;
  const outDir = join(root, 'shots', game.id);
  const rawDir = await mkdtemp(join(tmpdir(), `shots-${game.id}-`));
  const contexts = [];
  const frames = [];

  const newPage = async (extra = {}) => {
    const context = await browser.newContext({ ...device.context, serviceWorkers: 'block', ...extra });
    contexts.push(context);
    const page = await context.newPage();
    page.on('pageerror', (e) => log('page error:', e.message));
    return page;
  };

  let taken = 0;
  const snap = async (page, caption, { first = false } = {}) => {
    const raw = join(rawDir, `${++taken}.png`);
    await page.waitForTimeout(300); // let the last repaint land
    await page.screenshot({ path: raw });
    const frame = { raw, caption };
    if (first) frames.unshift(frame);
    else frames.push(frame);
    log(`frame ${taken}${first ? ' (first)' : ''}: ${caption}`);
  };

  try {
    await mod.default({ url, newPage, snap, log });
    if (!frames.length) throw new Error('no frames captured');
    await rm(outDir, { recursive: true, force: true });
    await mkdir(outDir, { recursive: true });
    frames.forEach((f, i) => (f.file = `${i + 1}.png`));
    for (const f of frames) {
      await run('magick', [
        f.raw,
        '-colorspace', 'Gray',
        '-filter', 'Lanczos',
        '-resize', `${device.out}!`,
        '+dither',
        '-posterize', '16',
        '-strip',
        '-define', 'png:color-type=0',
        '-define', 'png:bit-depth=4',
        join(outDir, f.file),
      ]);
    }
    const [w, h] = device.out.split('x').map(Number);
    await writeFile(
      join(outDir, 'frames.json'),
      JSON.stringify(
        { device: mod.device || 'tablet', width: w, height: h, frames: frames.map(({ file, caption }) => ({ file, caption })) },
        null,
        2,
      ) + '\n',
    );
    log(`saved ${frames.length} frames in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  } catch (e) {
    failed++;
    console.error(`[${game.id}] FAILED: ${e.stack || e.message}`);
    // Keep whatever was captured so the failure can be looked at.
    for (const f of frames) console.error(`[${game.id}]   captured so far: ${f.raw} (${f.caption})`);
  } finally {
    for (const c of contexts) await c.close().catch(() => {});
  }
}

await browser.close();
process.exit(failed ? 1 : 0);
