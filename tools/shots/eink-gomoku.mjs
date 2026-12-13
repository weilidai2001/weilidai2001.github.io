// E-ink Gomoku: against the computer, two players on one tablet, or two devices online. Games are
// saved in localStorage ('eink-gomoku:v1', points numbered row by row from the top-left), so each
// frame loads a position and the app picks it up.

const KEY = 'eink-gomoku:v1';
const RECORD = 'eink-gomoku:record:v1';

// "h8" on a board of `size` lines: columns a.. from the left, rows 1.. from the bottom.
const point = (name, size) => (size - Number(name.slice(1))) * size + 'abcdefghijklmno'.indexOf(name[0]);
const line = (names, size) => names.split(' ').map((n) => point(n, size));
const settings = (extra) => Object.assign({ size: 15, view: 'fixed', place: 'tap', helpers: 'five', numbers: false, coords: true, level: 1, human: 'b' }, extra);

// Bouncy Bunny (White) has four up the i file, blocked at the top: Black must stop i5.
const WATCH_OUT = 'h8 i9 g9 i8 i10 i7 g7 i6';
// Little Turtle forgot to block: Black's open four on row 8 makes five at j8 (or e8).
const OPEN_FOUR = 'h8 h9 g8 g9 i8 k10 f8 e9';
// Two players, 9 x 9: White has an open three up the f file.
const TABLE = 'e5 f5 d4 f6 d6 f7';

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  // The online lobby tries several public relays; one refusing a WebSocket is expected.
  page.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && log('console error:', m.text()));

  // Write the saved game from a page of the same site that does not run the app, so the app
  // cannot save over it on the way out. A file that failed to load over the network gets one
  // more try.
  const load = async (data, record) => {
    await page.goto(new URL('manifest.webmanifest', url).href);
    await page.evaluate(
      ([key, rkey, d, r]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify(d));
        localStorage.setItem(rkey, JSON.stringify(r));
      },
      [KEY, RECORD, data, record || {}],
    );
    await page.goto(url);
    const ready = `#board .pt[data-i="${data.size * data.size - 1}"]`;
    await page.waitForSelector(ready, { timeout: 15000 }).catch(async () => {
      log('board did not show, reloading');
      await page.reload();
      await page.waitForSelector(ready);
    });
  };
  const record = { 1: { w: 3, l: 1, d: 0, streak: 2 }, 2: { w: 1, l: 0, d: 0, streak: 1 }, 3: { w: 0, l: 1, d: 0, streak: -1 } };

  await load({ mode: 'ai', size: 15, moves: line(WATCH_OUT, 15), level: 3, human: 'b', settings: settings({ level: 3 }) }, record);
  await page.waitForSelector('#board .pt.danger');
  await snap(page, 'Rings warn you when someone can make five');

  await page.click('#controls [data-action="new"]');
  await page.click('#modal [data-pick="ai"]');
  await page.waitForSelector('#levels:not([hidden]) .level');
  await snap(page, 'Ten computer levels, from age five to grown-up');

  await load({ mode: 'ai', size: 15, moves: line(OPEN_FOUR, 15), level: 2, human: 'b', settings: settings({ level: 2 }) }, record);
  await page.click(`#board .pt[data-i="${point('j8', 15)}"]`);
  await page.waitForSelector('#modal:not([hidden]) .modal-body p');
  await snap(page, 'Five in a row wins. Two wins and the next level is waiting');

  await load({ mode: 'two', size: 9, moves: line(TABLE, 9), level: 1, human: 'b', settings: settings({ size: 9, view: 'table', helpers: 'three', numbers: true }) });
  await page.waitForSelector('#board .pt.three');
  await snap(page, 'Two players face to face on one tablet, here on the small board');

  await load({ mode: 'two', size: 15, moves: [], level: 1, human: 'b', settings: settings() });
  await page.click('#controls [data-action="new"]');
  await page.click('#modal [data-pick="host"]');
  await page.waitForSelector('#lobby:not([hidden]) #lobby-code');
  // The room opens over public relays; the code is the point of the frame, so go on without it.
  await page
    .waitForFunction(() => /Waiting/.test(document.querySelector('#lobby-status').textContent), null, { timeout: 20000 })
    .catch(() => {});
  await snap(page, 'Or play on two devices with a four-digit room code');
}
