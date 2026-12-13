// London Landlord: 2-4 players pass one tablet. The whole game is one JSON object saved in
// localStorage ('london-landlord:v1'), so a mid-game position is built with the game's own engine
// (window.LL.engine), saved, and the page reloaded. Dice are forced by wrapping LL.engine.roll,
// which the interface looks up at call time.
const KEY = 'london-landlord:v1';
const PLAYERS = [
  { name: 'Ava', token: 'bus' },
  { name: 'Ben', token: 'crown' },
  { name: 'Kit', token: 'teapot' },
];

export default async function shoot({ url, newPage, snap }) {
  const page = await newPage();
  await page.goto(url);
  await page.waitForFunction(() => window.LL && window.LL.engine);

  // Turn 30-odd of a three-player game: Kit to roll, standing on Brixton Road.
  await page.evaluate(
    ({ KEY, PLAYERS }) => {
      const E = window.LL.engine;
      const s = E.newGame(PLAYERS);
      const own = (p, lots) => lots.forEach((pos) => (s.owner[pos] = p));
      own(0, [11, 13, 14, 15, 8]); // Ava: all of Camden, Waterloo, Electric Avenue
      own(1, [1, 3, 5, 12, 16, 19]); // Ben: all of the East End, Paddington, Battersea, Tooley St, Bankside
      own(2, [23, 25, 26, 31, 34, 35]); // Kit: Lombard St, Victoria, Carnaby St, King's Rd, Cheyne Walk, London Bridge
      Object.assign(s.houses, { 11: 3, 13: 3, 14: 2, 1: 4, 3: 5 });
      s.mortgaged[23] = true;
      s.bank = { houses: 32 - 8 - 4, hotels: 11 };
      const at = [24, 2, 9];
      const cash = [520, 380, 940];
      s.players.forEach((pl, i) => {
        pl.pos = at[i];
        pl.cash = cash[i];
      });
      s.turn = 2;
      s.turnNo = 34;
      s.turnStart = s.seq + 1;
      localStorage.setItem(KEY, JSON.stringify(s));
    },
    { KEY, PLAYERS },
  );
  await page.reload();
  await page.waitForSelector('#centre [data-act="roll"]');
  await page.evaluate(() => {
    const E = window.LL.engine;
    const roll = E.roll;
    const dice = [
      [1, 3], // Kit: Brixton Road to Camden High Street, Ava's, with three houses
      [2, 3], // Ava: Threadneedle Street to Covent Garden, for sale
    ];
    E.roll = (s, random, forced) => roll(s, random, forced || dice.shift());
  });

  // Kit lands on Ava's Camden High Street and pays the rent; the outline trail shows the move.
  await page.click('#centre [data-act="roll"]');
  await page.waitForSelector('#centre [data-act="end"]');
  await snap(page, "Kit lands on Ava's street and pays her £465 rent");

  // A fresh game, as it starts: three players, a token each.
  const fresh = await newPage();
  await fresh.goto(url);
  await fresh.waitForSelector('#sheet:not([hidden]) [data-act="start"]');
  await fresh.click('[data-act="setup-n"][data-n="3"]');
  await fresh.click('[data-act="setup-tok"][data-i="1"]'); // Umbrella -> Crown
  for (const [i, pl] of PLAYERS.entries()) await fresh.fill(`input[data-i="${i}"]`, pl.name);
  await snap(fresh, 'Two to four players each pick a token');

  // Ava's turn: lands on Covent Garden, nobody's yet.
  await page.click('#centre [data-act="end"]');
  await page.click('#centre [data-act="roll"]');
  await page.waitForSelector('#centre [data-act="buy"]');
  await snap(page, 'Land on a free street: buy it or auction it');

  await page.click('#centre [data-act="space"][data-pos="29"]');
  await page.waitForSelector('#sheet:not([hidden]) .deed');
  await snap(page, 'Tap a street to see its deed and rent table');
  await page.click('#sheet [data-act="close"]');
  await page.waitForSelector('#sheet', { state: 'hidden' });

  await page.click('#centre [data-act="auction"]');
  await page.click('#centre [data-act="bid"][data-amount="100"]'); // Ava
  await page.click('#centre [data-act="bid"][data-amount="150"]'); // Ben
  await page.waitForSelector('#centre [data-act="drop"]');
  await snap(page, 'If nobody buys it, everyone bids at auction');
}
