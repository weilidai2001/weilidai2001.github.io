// Garden Defence Lab: plan a garden as a little program, run the battle, scrub the replay. The
// saved state is one localStorage entry ('garden-defence-lab:v1'). Each frame writes plans built
// from the game's own saved best solutions (tools/solutions.json), then drives the real screens
// in the e-ink look (?eink).

const KEY = 'garden-defence-lab:v1';

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();
  page.on('console', (m) => m.type() === 'error' && log('console error:', m.text()));
  const eink = new URL('?eink', url).href;

  // Write the saved game from a page of the same site that does not run the app.
  await page.goto(new URL('manifest.webmanifest', url).href);
  await page.evaluate(
    async ([key, base]) => {
      const { compile } = await import(base + 'tools/lab.mjs');
      const { simulateAll, passed, validateProgram } = await import(base + 'js/engine.js');
      const { levelById } = await import(base + 'js/levels.js');
      const solutions = await (await fetch(base + 'tools/solutions.json')).json();
      const plan = (id) => compile(solutions[id].genome);
      const levels = {};
      for (const id of ['first-sprout', 'three-lanes', 'shell-shock', 'sunrise', 'rush-hour', 'frozen-lane'])
        levels[id] = { plans: { A: plan(id) }, active: 'A', solved: true, tries: 3, seenIntro: true };
      // Plan B on Mystery Lane: the same program with one block taken away, the first one whose
      // loss makes a battle go wrong, so the compare screen has a difference to show.
      const a = plan('mystery-lane');
      const ml = levelById('mystery-lane');
      let b = null;
      for (let i = 0; i < a.instructions.length && !b; i++) {
        const c = JSON.parse(JSON.stringify(a));
        c.instructions.splice(i, 1);
        if (!validateProgram(c, ml).length && !passed(simulateAll(ml, c, { record: false }))) b = c;
      }
      b = b || JSON.parse(JSON.stringify(a));
      b.instructions.forEach((ins, i) => (ins.id = 'b' + i));
      levels['mystery-lane'] = { plans: { A: a, B: b }, active: 'A', solved: false, tries: 2, seenIntro: true };
      levels['double-trouble'] = { plans: { A: plan('double-trouble') }, active: 'A', solved: false, tries: 1, seenIntro: true };
      localStorage.clear();
      localStorage.setItem(key, JSON.stringify({ eink: true, levels, notebook: {}, seenHelp: true }));
    },
    [KEY, url],
  );

  const open = async (id) => {
    await page.goto(eink);
    await page.waitForSelector(`[data-level="${id}"]`);
    await page.click(`[data-level="${id}"]`);
    await page.waitForSelector('#game:not([hidden]) #prog-list');
  };
  const run = async () => {
    await page.click('[data-foot="run"]');
    await page.waitForSelector('#game[data-mode="watch"]');
  };
  const forward = async (seconds) => {
    for (let i = 0; i < seconds; i++) await page.click('[data-t="fwd1"]');
  };

  // Double Trouble mid-battle: the debugger shows which block is running and why.
  await open('double-trouble');
  await run();
  await forward(84);
  await snap(page, 'Scrub the replay: the debugger explains every step', { first: true });

  // Mystery Lane's program, with WAIT UNTIL and IF.
  await open('mystery-lane');
  await snap(page, 'Tap to plant: each plant becomes a program block');

  await run();
  await page.click('[data-t="end"]');
  await page.waitForSelector('#modal:not([hidden]) .result');
  await snap(page, 'Every run explains itself and asks what to try next');

  await open('mystery-lane');
  await page.waitForSelector('#btn-compare:not([hidden])');
  await page.click('#btn-compare');
  await page.waitForSelector('#compare:not([hidden])');
  for (let i = 0; i < 100; i++) await page.click('[data-ct="fwd"]');
  await snap(page, 'Change one thing in Plan B, then compare');

  await page.goto(eink);
  await page.waitForSelector('[data-level]');
  await snap(page, 'Eleven experiments: where, what order, when and if');
}
