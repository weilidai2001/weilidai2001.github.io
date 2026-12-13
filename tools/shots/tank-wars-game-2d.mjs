// Battle City (2D): a laptop keyboard game. The title menu is driven with the arrow keys and
// Enter; then 1P drives with WASD + Space, 2P with the arrows + Enter. The game runs on
// requestAnimationFrame at 60 updates a second, so a battle needs real seconds of play.
//
// The game object is exposed to the page (one line appended to js/game.js as it is served; the
// source is untouched) so both tanks can be steered at the nearest enemy, still only through
// the keyboard, and the loop stopped on the frame where an enemy tank blows up. If that hook ever
// stops matching the game, the tanks drive a fixed route instead and the shot is taken after it.
export const device = 'laptop';

const KEYS = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'Space' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', fire: 'Enter' },
];

// For each player, the way to drive: line up with an enemy, then face it. The second player
// goes after a different enemy from the first when there is one, so the two spread out.
const aims = (page) =>
  page.evaluate(() => {
    const g = window.__game;
    const taken = [];
    return g.players.map((p) => {
      let best = null;
      let bestD = Infinity;
      for (const e of g.enemies) {
        const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y) + (taken.includes(e) ? 1000 : 0);
        if (d < bestD) [best, bestD] = [e, d];
      }
      if (!p.alive || !best) return 'up';
      taken.push(best);
      const dx = best.x - p.x;
      const dy = best.y - p.y;
      if (Math.abs(dx) < 6) return dy < 0 ? 'up' : 'down';
      if (Math.abs(dy) < 6) return dx < 0 ? 'left' : 'right';
      if (Math.abs(dx) < Math.abs(dy)) return dx < 0 ? 'left' : 'right';
      return dy < 0 ? 'up' : 'down';
    });
  });

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  await page.route('**/js/game.js', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()) + '\n;try { window.__game = game; } catch (e) {}\n';
    await route.fulfill({ response: res, body });
  });
  await page.goto(url);
  await page.waitForSelector('#game-canvas');
  const hooked = await page.waitForFunction(() => window.__game, null, { timeout: 5000 }).then(
    () => true,
    () => false,
  );

  await page.keyboard.press('ArrowDown'); // 2 PLAYERS
  await page.keyboard.press('Enter');
  if (hooked) await page.waitForFunction(() => window.__game.state === 'PLAYING');
  else await page.waitForTimeout(2200); // the "STAGE 1" card lasts 105 frames
  for (const k of KEYS) await page.keyboard.down(k.fire);

  // Two tanks up their lanes, out of the base.
  const held = [null, null];
  const steer = async (dirs) => {
    for (let i = 0; i < KEYS.length; i++) {
      if (held[i] === dirs[i]) continue;
      if (held[i]) await page.keyboard.up(KEYS[i][held[i]]);
      await page.keyboard.down(KEYS[i][dirs[i]]);
      held[i] = dirs[i];
    }
  };
  await steer(['up', 'up']);
  await page.waitForTimeout(1500);

  let caught = false;
  if (hooked) {
    // Stop the game loop on the frame an enemy tank is mid-explosion, with both players alive.
    let gaveUp = false;
    const moment = page
      .waitForFunction(
        () => {
          const g = window.__game;
          const ready =
            g.state === 'PLAYING' &&
            g.eagleAlive &&
            g.explosions.some((e) => e.big && e.timer >= 6 && e.timer <= 16) &&
            g.enemies.length >= 2 &&
            g.players.every((p) => p.alive);
          if (ready) window.requestAnimationFrame = () => 0;
          return ready;
        },
        null,
        { polling: 'raf', timeout: 40000 },
      )
      .then(
        () => (caught = true),
        () => (gaveUp = true),
      );
    while (!caught && !gaveUp) {
      await steer(await aims(page));
      await page.waitForTimeout(150);
    }
    await moment;
    if (!caught) log('no enemy blown up in 40 s; taking the shot as it is');
  } else {
    log('game object not reachable; driving a fixed route');
    for (const dirs of [['right', 'left'], ['up', 'up'], ['left', 'right'], ['up', 'up']]) {
      await steer(dirs);
      await page.waitForTimeout(600);
    }
  }
  await snap(page, 'Two players defend the eagle from enemy tanks');

  const title = await newPage();
  await title.goto(url);
  await title.waitForSelector('#game-canvas');
  await title.waitForTimeout(500); // the title screen draws on its first frames
  await snap(title, 'One to three players on one keyboard');
}
