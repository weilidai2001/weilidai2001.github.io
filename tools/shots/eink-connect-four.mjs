// E-ink Connect Four: against ten computer friends, two players on one tablet, or two devices
// online. The game on the device is one localStorage entry ('eink-connect-four:v1', the columns
// played from 0 on the left) and results against each friend another, so each frame loads a
// position and the app picks it up.

const KEY = 'eink-connect-four:v1';
const FRIENDS = 'eink-connect-four:friends:v1';
const SETTINGS = { drop: 'one', anim: 'steps', board: 'hatch', numbers: true, starts: 'turns' };

// You (Black) against Happy Hedgehog: White has three on the way up and wins in column 6 unless
// you block it. Positions found by letting the friends play each other.
const BLOCK = [4, 3, 2, 6, 3, 3, 6, 4, 2, 4, 2, 2];
// You (Black) against Little Ladybug, one disc from four in a row in column 3.
const WIN = [0, 0, 6, 0, 3, 6, 0, 5, 3, 5, 3, 3, 1, 4];
// Two players on one tablet, White went first this time.
const TWO = [4, 2, 5, 3, 6, 2, 2, 0, 1, 3, 1, 1, 6];

// Sleepy Snail and Little Ladybug beaten, so Busy Bee says "Try me next!".
const RECORD = { 1: { won: 3, lost: 1, drawn: 0 }, 2: { won: 1, lost: 2, drawn: 0 } };

const state = (extra) =>
  Object.assign({ mode: 'ai', level: 1, human: 'b', aiColor: 'b', aiFirst: 'turns', first: 'b', moves: [], score: { b: 0, w: 0, d: 0 }, scored: null, settings: SETTINGS }, extra);

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  // The online lobby tries several public relays; one refusing a WebSocket is expected.
  page.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && log('console error:', m.text()));
  const column = (col) => page.click(`#board [data-col="${col}"]`);

  // Write the saved game from a page of the same site that does not run the app, so the app
  // cannot save over it on the way out. A file that failed to load over the network gets one
  // more try.
  const load = async (data) => {
    await page.goto(new URL('manifest.webmanifest', url).href);
    await page.evaluate(
      ([key, fkey, d, r]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify(d));
        localStorage.setItem(fkey, JSON.stringify(r));
      },
      [KEY, FRIENDS, data, RECORD],
    );
    await page.goto(url);
    const ready = '#board .cell';
    await page.waitForSelector(ready, { timeout: 15000 }).catch(async () => {
      log('board did not show, reloading');
      await page.reload();
      await page.waitForSelector(ready);
    });
  };

  await load(state({ level: 4, moves: BLOCK }));
  await page.click('#controls [data-action="hint"]');
  await page.waitForSelector('#heads .head.hint');
  await snap(page, 'Hint says when to block, and where');

  await page.click('#controls [data-action="new"]');
  await page.click('#modal [data-pick="ai"]');
  await page.waitForSelector('#friends:not([hidden]) .card');
  await snap(page, 'Ten computer friends, from age five to grown-up');

  await load(state({ level: 2, moves: WIN }));
  await column(2);
  await page.waitForSelector('#modal:not([hidden]) .result-face');
  await snap(page, 'Four in a row wins, and the next friend is waiting');

  await load(state({ mode: 'local', first: 'w', moves: TWO, score: { b: 2, w: 3, d: 0 } }));
  await snap(page, 'Two players share one tablet and keep score');

  await load(state({ mode: 'local', moves: [] }));
  await page.click('#controls [data-action="new"]');
  await page.click('#modal [data-pick="host"]');
  await page.waitForSelector('#lobby:not([hidden]) #lobby-code');
  // The room opens over public relays; the code is the point of the frame, so go on without it.
  await page
    .waitForFunction(() => /Waiting/.test(document.querySelector('#lobby-status').textContent), null, { timeout: 20000 })
    .catch(() => {});
  await snap(page, 'Or play on two devices with a four-digit room code');
}
