// E-ink Sudoku: one player, ten animal levels from 4x4 to 9x9. The saved state is one localStorage
// entry ('eink-sudoku:v1'). Each frame makes a puzzle from a fixed seed with the game's own
// engine, writes it there, fills in some of the answers, and lets the app pick it up.

const KEY = 'eink-sudoku:v1';

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  page.on('console', (m) => m.type() === 'error' && log('console error:', m.text()));

  // Write the saved game from a page of the same site that does not run the app, so the app
  // cannot save over it on the way out.
  const load = async (level, seed, fill, solved) => {
    await page.goto(new URL('manifest.webmanifest', url).href);
    await page.evaluate(
      async ([key, base, level, seed, fill, solved]) => {
        const { generate } = await import(base + 'js/engine.js');
        const { LEVELS } = await import(base + 'js/levels.js');
        const L = LEVELS[level - 1];
        const p = generate({ size: L.size, blanks: L.blanks, techniques: L.techniques, seed });
        const board = p.puzzle.slice();
        for (let i = 0; i < board.length && fill > 0; i++) {
          if (!board[i]) {
            board[i] = p.solution[i];
            fill--;
          }
        }
        const game = {
          level,
          size: L.size,
          seed,
          number: (solved[level] || 0) + 1,
          puzzle: p.puzzle,
          solution: p.solution,
          board,
          crossed: board.map(() => 0),
          history: [],
          done: false,
        };
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify({ level, check: true, solved, games: { [level]: game }, seenRules: true }));
      },
      [KEY, url, level, seed, fill, solved || {}],
    );
    await page.goto(url);
    const ready = '#board .cell';
    await page.waitForSelector(ready, { timeout: 15000 }).catch(async () => {
      log('board did not show, reloading');
      await page.reload();
      await page.waitForSelector(ready);
    });
  };
  // The empty squares and their answers.
  const empties = () =>
    page.evaluate((key) => {
      const s = JSON.parse(localStorage.getItem(key));
      const g = s.games[s.level];
      return g.board.map((v, i) => [i, g.solution[i], v]).filter((x) => !x[2]);
    }, KEY);
  const cell = (i) => page.click(`#board .cell[data-i="${i}"]`);
  const num = (v) => page.click(`#pad [data-v="${v}"]`);
  const tool = (a) => page.click(`#tools [data-action="${a}"]`);
  const wrongs = (answer, size) => Array.from({ length: size }, (_, k) => k + 1).filter((v) => v !== answer);

  // Busy Bee's 4x4, ruling numbers out in two squares.
  await load(3, 11, 2, { 1: 3, 2: 3 });
  let open = await empties();
  await cell(open[0][0]);
  await tool('pencil');
  await num(wrongs(open[0][1], 4)[0]);
  await cell(open[1][0]);
  await tool('pencil');
  const w = wrongs(open[1][1], 4);
  await num(w[0]);
  await num(w[1]);
  await snap(page, 'Rule out: cross numbers off in a square until one is left');

  // Curious Cat's 6x6: a hint frames where to look and says why.
  await load(6, 5, 4, { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 });
  await tool('hint');
  await page.waitForSelector('#tools [data-action="hint"].on');
  await snap(page, 'Hint shows where to look and why, then fills it in');

  await tool('menu');
  await page.click('#modal [data-m="levels"]');
  await page.waitForSelector('#levels:not([hidden]) .card');
  await snap(page, 'Ten animal friends, from 4x4 at age five to 9x9 for grown-ups');

  // Sleepy Snail's first puzzle, one square to go.
  await load(1, 3, 3, { 1: 2 });
  open = await empties();
  await cell(open[0][0]);
  await num(open[0][1]);
  await page.waitForSelector('#modal:not([hidden]) .win');
  await snap(page, 'Solve three and the next friend is waiting');

  // Wise Owl's 9x9 for grown-ups.
  await load(10, 8, 12, {});
  open = await empties();
  await cell(open[3][0]);
  await tool('pencil');
  for (const v of wrongs(open[3][1], 9).slice(0, 5)) await num(v);
  await snap(page, 'Up to 9x9, with a scratch pad in every square');
}
