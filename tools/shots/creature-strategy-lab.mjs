// Creature Strategy Lab: write IF cards for Pip, run the battle, step through the replay. The saved
// game is one localStorage entry ('creature-strategy-lab'). The first three islands are cleared
// with the game's own reference plans, and Twin Falls ("order two rules") has one lost run with
// the two cards the wrong way round; the frames then drive the real screens in the e-ink look.

const KEY = 'creature-strategy-lab';

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  page.on('console', (m) => m.type() === 'error' && log('console error:', m.text()));
  const eink = new URL('?eink', url).href;

  // Write the saved game from a page of the same site that does not run the app.
  await page.goto(new URL('manifest.webmanifest', url).href);
  await page.evaluate(
    async ([key, base]) => {
      const { simulate } = await import(base + 'js/engine.js');
      const { missionById } = await import(base + 'js/missions.js');
      const clone = (x) => JSON.parse(JSON.stringify(x));
      let at = Date.now() - 3600e3;
      const entry = (m, plan, number) => {
        const run = simulate(m, plan);
        return { id: 'run-' + m.id + '-' + number, number, createdAt: (at += 60e3), prediction: null, variantId: run.variantId, run };
      };
      const missions = {};
      for (const id of ['pebble-bridge', 'fog-bank', 'berry-wood']) {
        const m = missionById(id);
        const e = entry(m, m.reference, 1);
        if (e.run.outcome !== 'win') throw new Error(id + ': the reference plan did not win');
        missions[id] = { cleared: true, bestTurn: e.run.finalTurn, hintLevel: 0, draft: clone(m.reference), runs: [e], surprise: null, runCount: 1 };
      }
      const tf = missionById('twin-falls');
      const wrong = clone(tf.reference);
      wrong.rules.reverse();
      wrong.name = 'Berry first';
      const lost = entry(tf, wrong, 1);
      if (lost.run.outcome === 'win') throw new Error('twin-falls: the swapped plan won');
      missions['twin-falls'] = { cleared: false, bestTurn: null, hintLevel: 0, draft: clone(tf.reference), runs: [lost], surprise: null, runCount: 1 };
      localStorage.clear();
      localStorage.setItem(
        key,
        JSON.stringify({
          schemaVersion: 1,
          companion: 'Pip',
          prefs: { eink: true, predict: false, speed: 1 },
          lastMission: 'twin-falls',
          missions,
          notebook: [],
          seen: { quiet: true, glow: true },
          learned: { cue: true },
        }),
      );
    },
    [KEY, url],
  );

  const turnLabel = () => page.textContent('#turn-label');
  // Clicks scroll the page to the button; put the part a frame is about at the top instead.
  const top = (sel) => page.$eval(sel, (el) => el.scrollIntoView({ block: 'start' }));

  // Twin Falls, cards back in the right order.
  await page.goto(eink);
  await page.waitForSelector('#continue-row [data-id="twin-falls"]');
  await page.click('#continue-row [data-id="twin-falls"]');
  await page.waitForSelector('#mission:not([hidden]) #cards .card, #mission:not([hidden]) #cards li');
  await top('#arena');
  await snap(page, 'Teach Pip a rule: each card reads like a sentence');

  // The lost run, with the cards the wrong way round: the end says which turn to watch again.
  await page.click('[data-act="view-run"]');
  await page.waitForSelector('#result .result');
  await page.$eval('#result .result', (el) => el.scrollIntoView({ block: 'end' }));
  await snap(page, 'A lost run points to the turn that mattered');

  // Run the fixed plan and step to the storm on turn 3: the first card fits and is used.
  await page.click('[data-act="back-draft"]');
  await page.waitForSelector('[data-act="run"]');
  await page.click('[data-act="run"]');
  await page.waitForSelector('#timeline');
  for (let i = 0; i < 40 && !/^Turn 3 .*decide/.test(await turnLabel()); i++) await page.click('[data-act="next"]');
  if (!/^Turn 3 .*decide/.test(await turnLabel())) throw new Error('never reached turn 3: ' + (await turnLabel()));
  await top('#arena');
  await snap(page, 'Step through the replay: which card was used', { first: true });

  // Compare the two runs turn by turn.
  await page.click('#stage-bottom [data-act="compare"]');
  await page.waitForSelector('#compare:not([hidden]) .cmp-table');
  await top('.cmp-plans');
  await snap(page, 'Change one card, then compare the two runs');

  await page.goto(eink);
  await page.waitForSelector('#islands .island');
  await top('#continue-row');
  await snap(page, 'Six islands, one idea each');
}
