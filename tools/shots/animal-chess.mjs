// Animal Chess: one tablet, tap-tap moves. White moves first, from the bottom.
export default async function shoot({ url, newPage, snap }) {
  const open = async () => {
    const page = await newPage(); // fresh storage, so a fresh game
    await page.goto(url);
    await page.waitForSelector('#board [data-square="a3"]');
    return page;
  };
  const tapper = (page) => (sq) => page.click(`#board [data-square="${sq}"]`);

  // Hero: a few moves in, the black rat has just taken the white elephant.
  const game = await open();
  const tap = tapper(game);
  for (const [from, to] of [
    ['a3', 'a4'], // white elephant
    ['a7', 'a6'], // black rat
    ['g3', 'g4'], // white rat
    ['a6', 'a5'], // black rat, next to the elephant
    ['g1', 'g2'], // white lion
    ['a5', 'a4'], // black rat takes the elephant
  ]) {
    await tap(from);
    await tap(to);
  }
  await snap(game, 'The rat is weakest, but it can take the elephant');

  const fresh = await open();
  await tapper(fresh)('e3'); // white leopard, next to the river
  await snap(fresh, 'Tap an animal to see where it can go');

  await fresh.click('#controls [data-action="rules"]');
  await fresh.waitForSelector('#modal:not([hidden])');
  await snap(fresh, 'The rules, explained with pictures');
}
