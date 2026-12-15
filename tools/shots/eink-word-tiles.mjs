// Word Tiles: a crossword tile game against ten computer friends, two players on one tablet, or
// two devices online. The game on the device is one localStorage entry ('eink-word-tiles:v1':
// the board size, the seed the bag is shuffled from, who went first and the moves) and results
// against each friend another, so each frame loads a position and the app picks it up.

const KEY = 'eink-word-tiles:v1';
const FRIENDS = 'eink-word-tiles:friends:v1';
const HELP = 'eink-word-tiles:help:v1'; // set: the guide has been seen, so it does not open itself
const SETTINGS = { hide: true, starts: 'turns' };

const play = (tiles) => ({ t: 'play', tiles });

// You against Bouncy Rabbit, ten moves in, 69 to 52; Hint finds HINGED. Positions found by letting
// the friends play each other from these seeds.
const RABBIT = {
  size: 'big',
  seed: 11,
  first: 0,
  moves: [
    play([[4, 7, 'M'], [5, 7, 'O'], [6, 7, 'u'], [7, 7, 'N'], [8, 7, 'T']]),
    play([[7, 5, 'I'], [7, 6, 'N']]),
    play([[3, 6, 'G'], [3, 7, 'A'], [3, 8, 'M'], [3, 9, 'E']]),
    play([[2, 9, 'H'], [4, 9, 'N']]),
    play([[9, 7, 'S'], [9, 8, 'I'], [9, 9, 'T']]),
    play([[10, 9, 'O'], [10, 10, 'I'], [10, 11, 'L']]),
    play([[10, 8, 'S']]),
    play([[8, 11, 'F'], [9, 11, 'A'], [11, 11, 'L']]),
    play([[7, 10, 'D'], [8, 10, 'O']]),
    play([[4, 8, 'E']]),
  ],
};

// Two players on one tablet: Player 1 has just played, and Player 2's letters wait behind Show.
const TWO = {
  size: 'big',
  seed: 23,
  first: 0,
  moves: [
    play([[7, 4, 'F'], [7, 5, 'L'], [7, 6, 'A'], [7, 7, 'G']]),
    play([[8, 7, 'R'], [9, 7, 'E'], [10, 7, 'A'], [11, 7, 'T']]),
    play([[8, 4, 'A'], [9, 4, 'I'], [10, 4, 'R']]),
    play([[3, 5, 'S'], [4, 5, 'N'], [5, 5, 'A'], [6, 5, 'I']]),
    play([[5, 6, 'D'], [5, 7, 'O'], [5, 8, 'B'], [5, 9, 'E']]),
    play([[10, 3, 'O'], [11, 3, 'N'], [12, 3, 'C'], [13, 3, 'E']]),
    play([[4, 9, 'H'], [4, 10, 'O'], [4, 11, 'T']]),
    play([[12, 4, 'U'], [12, 5, 'P']]),
    play([[6, 8, 'Y']]),
  ],
};

const EMPTY = { size: 'big', seed: 5, first: 0, moves: [] };

// Sleepy Snail and Little Ladybug beaten, so Busy Bee says "Try me next!".
const RECORD = { 1: { won: 2, lost: 1, drawn: 0 }, 2: { won: 1, lost: 1, drawn: 0 } };

const state = (game, extra) =>
  Object.assign({ mode: 'ai', level: 5, size: 'big', aiFirst: 'turns', game, score: [0, 0], scored: null, settings: SETTINGS, shown: true }, extra);

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  // The online lobby tries several public relays; one refusing a WebSocket is expected.
  page.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && log('console error:', m.text()));

  // Write the saved game from a page of the same site that does not run the app, so the app
  // cannot save over it on the way out. A file that failed to load over the network gets one
  // more try.
  const load = async (data) => {
    await page.goto(new URL('manifest.webmanifest', url).href);
    await page.evaluate(
      ([key, fkey, hkey, d, r]) => {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify(d));
        localStorage.setItem(fkey, JSON.stringify(r));
        localStorage.setItem(hkey, '1');
      },
      [KEY, FRIENDS, HELP, data, RECORD],
    );
    await page.goto(url);
    const ready = '#board .sq';
    await page.waitForSelector(ready, { timeout: 15000 }).catch(async () => {
      log('board did not show, reloading');
      await page.reload();
      await page.waitForSelector(ready);
    });
  };

  // Hint needs the word list, which loads after the board shows: ask until the idea is down.
  const hint = async () => {
    for (let k = 0; k < 40; k++) {
      await page.click('#controls [data-action="hint"]');
      const down = await page.waitForSelector('#board .sq.pend', { timeout: 500 }).catch(() => null);
      if (down) return;
    }
    log('hint did not put a word down');
  };

  await load(state(RABBIT));
  await hint();
  await snap(page, 'Stuck? Hint puts a good word on the board', { first: true });

  await page.click('#coach');
  await page.waitForSelector('#modal:not([hidden])');
  await snap(page, 'Tap the line under the board to see how a word scores');

  await load(state(EMPTY, { mode: 'local' }));
  await page.click('#controls [data-action="menu"]');
  await page.click('#modal [data-menu="rules"]');
  await page.click('#modal button.primary');
  await page.click('#modal button.primary');
  await snap(page, 'A picture guide for players who have never played');

  await load(state(EMPTY, { mode: 'local' }));
  await page.click('#controls [data-action="menu"]');
  await page.click('#modal [data-menu="new"]');
  await page.click('#modal [data-pick="ai"]');
  await page.waitForSelector('#friends:not([hidden]) .card');
  await snap(page, 'Ten computer friends, from age five to grown-up');

  await load(state(TWO, { mode: 'local', shown: false, score: [1, 2] }));
  await snap(page, 'Two players share one tablet, and each keeps their letters hidden');

  await load(state(EMPTY, { mode: 'local' }));
  await page.click('#controls [data-action="menu"]');
  await page.click('#modal [data-menu="new"]');
  await page.click('#modal [data-pick="host"]');
  await page.waitForSelector('#lobby:not([hidden]) #lobby-code');
  // The room opens over public relays; the code is the point of the frame, so go on without it.
  await page
    .waitForFunction(() => /Waiting/.test(document.querySelector('#lobby-status').textContent), null, { timeout: 20000 })
    .catch(() => {});
  await snap(page, 'Or play on two devices with a four-digit room code');
}
