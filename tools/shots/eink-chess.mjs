// E-ink Chess: two players on one tablet, tap-tap moves. Positions are loaded as saved games
// (localStorage 'eink-chess:v1' keeps the moves as UCI), which the app replays move by move.

const KEY = 'eink-chess:v1';

// Italian Game, Greco line: both sides castled, a bishop and two pawns traded each way.
const MIDGAME = 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d4 e5d4 c3d4 c5b4 c1d2 b4d2 b1d2 d7d5 e4d5 f6d5 d1b3 c6e7 e1g1 e8g8 f1e1 c7c6';
// White's pawn walks up the b-file and can take the rook on a8.
const PROMOTION = 'e2e4 d7d5 e4d5 c7c6 d5c6 g8f6 c6b7 b8d7';

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  // The online lobby tries several public relays; one refusing a WebSocket is expected.
  page.on('console', (m) => m.type() === 'error' && !/WebSocket/.test(m.text()) && log('console error:', m.text()));
  const tap = (sq) => page.click(`#board [data-square="${sq}"]`);
  const settled = () => page.waitForFunction(() => !document.querySelector('#board .float'));

  // Write the saved game from a page of the same site that does not run the app, so the app
  // cannot save over it on the way out. The board is drawn once every module has loaded; a file
  // that failed to load over the network gets one more try.
  const loadGame = async (moves, settings) => {
    await page.goto(new URL('manifest.webmanifest', url).href);
    await page.evaluate(
      ([key, data]) => localStorage.setItem(key, JSON.stringify(data)),
      [KEY, { moves: moves.split(' '), result: null, settings, flipped: false, clock: null }],
    );
    await page.goto(url);
    const ready = '#board [data-square="e2"]';
    await page.waitForSelector(ready, { timeout: 15000 }).catch(async () => {
      log('board did not show, reloading');
      await page.reload();
      await page.waitForSelector(ready);
    });
    await page.waitForFunction(() => document.querySelector('#last-move').textContent.length > 0);
  };

  await loadGame(MIDGAME, { view: 'fixed' });
  await snap(page, 'Two players take turns on one tablet');

  await tap('c4');
  await page.waitForSelector('#board .sq.sel');
  await snap(page, 'Tap a piece to see where it can go');

  await page.click('#controls [data-action="menu"]');
  await page.click('#modal [data-setting="view"][data-value="table"]');
  await page.waitForSelector('#modal [data-setting="view"][data-value="table"].on');
  await page.click('#modal .modal-buttons button');
  await page.waitForSelector('#modal', { state: 'hidden' });
  await settled();
  await snap(page, "Face to face: Black's pieces turn to face Black");

  await loadGame(PROMOTION, { view: 'fixed' });
  await tap('b7');
  await page.waitForSelector('#board .sq.sel');
  await tap('a8');
  await page.waitForSelector('#modal .promo');
  await snap(page, 'A pawn that reaches the end becomes a new piece');
  await page.click('#modal .modal-buttons button'); // Cancel
  await page.waitForSelector('#modal', { state: 'hidden' });

  await page.click('#controls [data-action="new"]');
  await page.click('#modal [data-pick="host"]');
  await page.waitForSelector('#lobby:not([hidden]) #lobby-code');
  // The room opens over public relays; the code is the point of the frame, so go on without it.
  await page
    .waitForFunction(() => /Waiting/.test(document.querySelector('#lobby-status').textContent), null, { timeout: 20000 })
    .catch(() => {});
  await snap(page, 'Play on two devices with a four-digit room code');
}
