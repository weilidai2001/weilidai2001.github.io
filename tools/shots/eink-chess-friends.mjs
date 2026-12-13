// Chess Friends: one child against computer friends, plus practice challenges. Everything the app
// keeps is one localStorage entry ('chess-friends:v1'); a saved game against a friend comes back
// with the home screen's "Carry on" button.

const KEY = 'chess-friends:v1';
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// The child (White) against Clever Rabbit. The rabbit's queen has wandered off d8, so the knight
// on d5 can take c7 with check and hit the rook on a8 too.
const MOVES = 'e2e4 e7e5 g1f3 b8c6 b1c3 g8f6 f1c4 f8c5 d2d3 d7d6 e1g1 c8g4 c1g5 h7h6 g5f6 d8f6 c3d5 f6g6';

const blank = () => ({ levels: {}, handicap: {}, challenges: {}, stickers: {}, games: 0 });

function saved() {
  const stars = (best) => ({ best, played: best.length + 1 });
  return {
    version: 1,
    profiles: [
      { id: 'p1', name: 'Player 1' },
      { id: 'p2', name: 'Player 2' },
    ],
    current: 'p1',
    progress: {
      p1: {
        // Sleepy Pawn and Little Mouse beaten, so Clever Rabbit is "Try me next!".
        levels: {
          1: { played: 4, won: 3, lost: 1, drawn: 0, streak: 2 },
          2: { played: 3, won: 2, lost: 1, drawn: 0, streak: 2 },
          3: { played: 1, won: 0, lost: 1, drawn: 0, streak: 0 },
        },
        handicap: { 1: -0.24, 2: 0.16, 3: 0.4 },
        challenges: {
          king: stars([3, 3, 3]),
          rook: stars([3, 3, 2]),
          bishop: stars([3, 2, 1]),
          queen: stars([3, 1, 0]),
          knight: stars([2, 0, 0]),
        },
        stickers: { 'first-move': 1, capture: 1, check: 1, 'practice-king': 1, 'beat-1': 1, 'beat-2': 1 },
        games: 8,
      },
      p2: blank(),
    },
    sessions: {
      p1: {
        kind: 'ai',
        mode: 'friend',
        level: 3,
        friendly: true,
        handicap: 0.4,
        child: 'w',
        fen: START_FEN,
        kingless: false,
        moves: MOVES.split(' '),
        memory: { window: [], count: 0, missed: 0 },
        seed: 20261213,
        rules: 'chess',
        undos: 0,
        hints: 0,
        wasBehind: false,
        result: null,
        earned: [],
      },
    },
    settings: {},
  };
}

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  page.on('console', (m) => m.type() === 'error' && log('console error:', m.text()));
  const tap = (sq) => page.click(`#board [data-square="${sq}"]`);
  const settled = () => page.waitForFunction(() => !document.querySelector('#board .float'));

  // Write the saved data from a page of the same site that does not run the app (so the app
  // cannot save over it), then open the app. The home screen stays hidden until every module
  // has loaded; a file that failed to load over the network gets one more try.
  await page.goto(new URL('manifest.webmanifest', url).href);
  await page.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify(data)), [KEY, saved()]);
  await page.goto(url);
  const home = '#home:not([hidden]) [data-go="resume"]';
  await page.waitForSelector(home, { timeout: 15000 }).catch(async () => {
    log('home screen did not show, reloading');
    await page.reload();
    await page.waitForSelector(home);
  });
  await page.click(home);
  await page.waitForSelector('#app:not([hidden]) #board [data-square="d5"]');

  // Knight takes c7: check, and a fork of king and rook. The rabbit can only move its king.
  await tap('d5');
  await page.waitForSelector('#board .sq.sel');
  await tap('c7');
  await page.waitForFunction(() => /moved its|took your/.test(document.querySelector('#player-top .player-status').textContent));
  await settled();
  await snap(page, 'Playing Clever Rabbit: good moves get a cheer');

  // Back to before the fork, then a move that would leave the queen to be taken.
  await page.click('#controls [data-action="undo"]');
  await page.waitForFunction(() => document.querySelector('#board [data-square="d5"]').getAttribute('aria-label').includes('knight'));
  await tap('f3');
  await page.waitForSelector('#board .sq.sel');
  await tap('g5');
  await page.waitForSelector('#modal:not([hidden]) .modal-body p');
  await snap(page, 'A warning before you leave a piece to be taken');
  await page.click('#modal .modal-buttons button.primary'); // Think again
  await page.waitForSelector('#modal', { state: 'hidden' });

  await page.click('#controls [data-action="menu"]');
  await page.click('#modal .modal-buttons button:has-text("Home")');
  await page.click('#home:not([hidden]) [data-go="friends"]');
  await page.waitForSelector('#friends:not([hidden]) .card.friend');
  await snap(page, 'Ten computer friends, each one a bit harder');

  await page.click('#friends [data-go="home"]');
  await page.click('#home:not([hidden]) [data-go="practice"]');
  await page.waitForSelector('#practice:not([hidden]) #challenge-list .card');
  await snap(page, 'Twelve challenges, up to three stars a round');

  // Hunts are laid out from a random seed: pin it so the frame is the same every run.
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
  await page.evaluate(() => {
    let a = 20261213;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  await page.click('#practice [data-challenge="knight"][data-round="1"]');
  await page.waitForSelector('#app:not([hidden]) #board .mark-star');
  await page.click('#board .sq[aria-label*="White knight"]');
  await page.waitForSelector('#board .sq.sel');
  await snap(page, 'Jump the knight to collect every star');
}
