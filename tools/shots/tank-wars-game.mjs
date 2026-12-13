// Iron Sight (3D tank wars, Three.js): a laptop keyboard game. The default mission is co-op base
// defence, two players split screen: 1P drives with the arrows + Enter, 2P with WASD + Space,
// and V cycles the camera (Behind Tank, Turret Sight, High Chase, Full Map View).
//
// The game puts itself on window.tankGame. Headless Chromium renders WebGL on SwiftShader at a
// few frames a second and the game caps each frame's step, so play would crawl: the game is
// stepped three times per drawn frame while playing (same steps, fewer pictures). Both tanks are
// steered at the nearest enemy through the keyboard, and the drawing loop is stopped on the
// frame after a player destroys an enemy in front of them, so the explosion is in the picture.
export const device = 'laptop';

const KEYS = [
  { up: 'ArrowUp', left: 'ArrowLeft', right: 'ArrowRight', fire: 'Enter' },
  { up: 'KeyW', left: 'KeyA', right: 'KeyD', fire: 'Space' },
];

// Keys each player should hold: face the nearest enemy and close in; once locked on, hold
// position at a distance and let the auto-aim fire.
const plans = (page) =>
  page.evaluate(() => {
    const g = window.tankGame;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    return g.players.map((p) => {
      if (!p.alive) return [];
      const t = p.lockedTarget;
      if (t) return Math.hypot(t.x - p.x, t.z - p.z) > 22 ? ['up'] : [];
      let best = null;
      let bestD = Infinity;
      for (const e of g.enemies) {
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        if (e.alive && d < bestD) [best, bestD] = [e, d];
      }
      if (!best) return ['up'];
      const turn = wrap(Math.atan2(-(best.x - p.x), -(best.z - p.z)) - p.yaw);
      if (Math.abs(turn) < 0.15) return ['up'];
      return [turn > 0 ? 'left' : 'right', ...(Math.abs(turn) < 0.8 ? ['up'] : [])];
    });
  });

// Press V until the camera button names the wanted view.
async function camera(page, name) {
  for (let i = 0; i < 4 && !(await page.textContent('#btn-camera')).includes(name); i++) {
    await page.keyboard.press('KeyV');
  }
}

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.tankGame);
  await page.evaluate(() => {
    const g = window.tankGame;
    if (typeof g._update === 'function') {
      const step = g._update.bind(g);
      g._update = (dt) => {
        step(dt);
        if (g.state === 'PLAYING' || g.state === 'STAGE_INTRO') {
          step(dt);
          step(dt);
        }
      };
    }
    window.__raf = window.requestAnimationFrame;
    window.__kill = null; // frames drawn since a player destroyed an enemy 6-30 m ahead
    if (g.bus) g.bus.on('tank:destroyed', ({ attacker, victim }) => {
      if (!attacker || !attacker.isPlayer || !victim || victim.isPlayer) return;
      const d = Math.hypot(victim.x - attacker.x, victim.z - attacker.z);
      if (d >= 6 && d <= 30 && window.__kill === null) window.__kill = 0;
    });
  });

  await page.click('#btn-launch'); // DEPLOY TO BATTLEFIELD, co-op, 2P split
  await page.waitForFunction(() => window.tankGame.state === 'PLAYING', null, { timeout: 60000 });
  await camera(page, 'High Chase');
  for (const k of KEYS) await page.keyboard.down(k.fire);

  let caught = false;
  let gaveUp = false;
  const moment = page
    .waitForFunction(
      () => {
        if (window.__kill === null) return false;
        const g = window.tankGame;
        // Both players alive, each with open ground ahead rather than a wall filling their half.
        const clear = (p) =>
          p.alive && g.arenaGrid.hasClearLineOfSight(p.x, p.z, p.x - Math.sin(p.yaw) * 12, p.z - Math.cos(p.yaw) * 12);
        if (g.state !== 'PLAYING' || !g.players.every(clear)) {
          window.__kill = null;
          return false;
        }
        if (++window.__kill < 2) return false;
        window.requestAnimationFrame = () => 0; // the game's next frame is never drawn
        return true;
      },
      null,
      { polling: 'raf', timeout: 90000 },
    )
    .then(
      () => (caught = true),
      () => (gaveUp = true),
    );
  const held = [new Set(), new Set()];
  while (!caught && !gaveUp) {
    const want = await plans(page);
    for (let j = 0; j < KEYS.length; j++) {
      const keys = new Set(want[j]);
      for (const k of held[j]) if (!keys.has(k)) await page.keyboard.up(KEYS[j][k]);
      for (const k of keys) if (!held[j].has(k)) await page.keyboard.down(KEYS[j][k]);
      held[j] = keys;
    }
    await page.waitForTimeout(200);
  }
  await moment;
  if (!caught) log('no enemy destroyed in view within 90 s; taking the shot as it is');
  await snap(page, 'Two players, split screen, destroy an enemy tank');

  // Carry on, seen from above.
  for (let j = 0; j < KEYS.length; j++) for (const k of held[j]) await page.keyboard.up(KEYS[j][k]);
  await page.evaluate(() => {
    window.requestAnimationFrame = window.__raf;
    window.requestAnimationFrame((t) => window.tankGame._loop(t));
  });
  await camera(page, 'Full Map');
  await page.keyboard.down(KEYS[0].up);
  await page.keyboard.down(KEYS[1].up);
  await page.waitForTimeout(2500); // a few drawn frames for the overview camera to settle
  await snap(page, 'Full map view: the whole arena from above');
}
