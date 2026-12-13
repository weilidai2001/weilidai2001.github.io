// Dou Dizhu: one tablet against two computer players (works offline, no relay needed).
// Deals until our hand holds a bomb or the rocket, plays with the game's own Hint (leading pairs,
// which the computers answer, to fill the table), and plays the bomb straight after the hero and
// Hint frames so it is on the table for its own frame. The bidding frame comes from a second tablet.

const rank = (c) => (c < 52 ? c >> 2 : c - 39); // js/cards.js: 0 = the 3 ... 12 = the 2, 13/14 jokers

// Four of a kind, else both jokers.
function bombIn(cards) {
  const by = {};
  cards.forEach((c) => (by[rank(c)] = by[rank(c)] || []).push(c));
  for (let r = 0; r <= 12; r++) if (by[r] && by[r].length === 4) return { cards: by[r], rocket: false };
  if (by[13] && by[14]) return { cards: [...by[13], ...by[14]], rocket: true };
  return null;
}

const hand = (page) => page.$$eval('#hand button[data-c]', (bs) => bs.map((b) => Number(b.dataset.c)));
const picked = (page) => page.$$eval('#hand button.sel', (bs) => bs.map((b) => Number(b.dataset.c)));
const over = (page) => page.$('#msg .result').then(Boolean);

// A fresh local game against Normal computers.
async function deal(page, url) {
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#home [data-go="local"]');
  await page.click('#modal [data-skill="normal"]');
  await page.waitForSelector('#play:not([hidden]) #hand button[data-c]');
}

// Wait until it is our turn (the bar turns black) or the deal is over.
async function myTurn(page) {
  await page.waitForFunction(() => document.querySelector('#bar.on') || document.querySelector('#msg .result'), null, {
    timeout: 60000,
  });
  return !(await over(page));
}

// The Hint button's ideas for this turn, in order (it cycles; stop when it comes round again).
function ideas(page) {
  return page.evaluate(() => {
    const out = [];
    for (let i = 0; i < 300; i++) {
      document.querySelector('#actions [data-act="hint"]').click();
      const sel = [...document.querySelectorAll('#hand button.sel')].map((b) => Number(b.dataset.c)).join(',');
      if (out.includes(sel)) break;
      out.push(sel);
    }
    return out.map((s) => s.split(',').map(Number));
  });
}

// Tap Hint until it picks exactly these cards (no tap if it already has).
async function pickIdea(page, cards) {
  const ok = await page.evaluate((want) => {
    const sel = () => [...document.querySelectorAll('#hand button.sel')].map((b) => Number(b.dataset.c)).join(',');
    for (let i = 0; i < 600 && sel() !== want; i++) document.querySelector('#actions [data-act="hint"]').click();
    return sel() === want;
  }, cards.join(','));
  if (!ok) throw new Error('Hint never picked ' + cards.join(','));
}

// One move chosen from the Hint button's ideas, steering clear of the cards in `keep`. When we
// lead and `pairs` is set, lead a pair: the computers answer pairs, which fills the table.
async function move(page, keep = [], pairs = false) {
  if (await page.$('#actions [data-act^="bid"]')) {
    await page.click('#actions [data-act="bid0"]');
    return;
  }
  const canPass = await page.isEnabled('#actions [data-act="pass"]');
  if (!(await page.isEnabled('#actions [data-act="hint"]'))) {
    await page.click('#actions [data-act="pass"]');
    return;
  }
  const list = (await ideas(page)).filter((cards) => !cards.some((c) => keep.includes(c)));
  const pair = list.find((cards) => cards.length === 2 && rank(cards[0]) === rank(cards[1]) && rank(cards[0]) < 12);
  const choice = !canPass && pairs && pair ? pair : list[0];
  if (!choice) {
    await page.click('#actions [data-act="clear"]');
    if (canPass) {
      await page.click('#actions [data-act="pass"]');
      return;
    }
    await page.click('#actions [data-act="hint"]'); // nothing else to lead: break up the bomb
  } else await pickIdea(page, choice);
  await page.click('#actions [data-act="play"]');
}

// Cards showing in a seat's spot on the table for this round.
const shown = (page) =>
  page.evaluate(() =>
    ['#opp-l .opp-play', '#opp-r .opp-play', '#mine .mine-play'].map((s) => document.querySelectorAll(s + ' .minis:not(.old) .mini').length),
  );

export default async function shoot({ url, newPage, snap, log }) {
  const page = await newPage();

  // Deal until we hold a bomb or the rocket, bid 3, and play with Hint until it is our turn with
  // plenty of both computers' cards on the table and a full hand. If the hand gets too small
  // first, deal again, asking a little less after a few tries.
  let bomb = null;
  let misses = 0;
  for (let tries = 1; ; tries++) {
    if (tries > 80) throw new Error('no usable deal in 80 tries');
    await deal(page, url);
    bomb = bombIn(await hand(page));
    if (!bomb) continue;
    await page.waitForFunction(() => document.querySelector('#bar.on') || document.querySelector('[data-act="hint"]'), null, {
      timeout: 30000,
    });
    if (await page.$('[data-act="bid3"]:not([disabled])')) await page.click('[data-act="bid3"]');
    log(`deal ${tries}: ${bomb.rocket ? 'rocket' : 'bomb'} in hand`);
    const levels = [[12, 6], [12, 6], [12, 6], [12, 6], [11, 5], [11, 5], [10, 4], [10, 2]];
    const [minCards, minShown] = levels[Math.min(misses, levels.length - 1)];
    let hero = false;
    while (await myTurn(page)) {
      const [l, r, me] = await shown(page);
      const n = (await hand(page)).length;
      if (n < minCards) break; // too few cards left for a good hero: deal again
      if (l && r && l + r + me >= minShown) {
        // ...and an answer that keeps the bomb, for the Hint frame.
        hero = (await ideas(page)).some((cards) => !cards.some((c) => bomb.cards.includes(c)));
        if (await page.isEnabled('#actions [data-act="clear"]')) await page.click('#actions [data-act="clear"]');
        if (hero) break;
      }
      await move(page, bomb.cards, true);
    }
    if (hero) break;
    misses++;
    log('no hero moment, dealing again');
  }
  await snap(page, 'Beat the last play with a bigger set, or pass');

  // The bidding, on a second tablet: wait for a deal where a computer bids before us.
  const bidPage = await newPage();
  for (let tries = 1; ; tries++) {
    if (tries > 30) throw new Error('never got to bid in 30 deals');
    await deal(bidPage, url);
    await bidPage.waitForFunction(() => document.querySelector('#bar.on') || document.querySelector('[data-act="hint"]'), null, {
      timeout: 30000,
    });
    if (!(await bidPage.$('[data-act="bid1"]'))) continue; // a computer bid 3 first
    const said = await bidPage.$('#opp-l .said, #opp-r .said');
    if (said || tries >= 8) break;
  }
  await snap(bidPage, 'Bid 1, 2 or 3 to become the landlord');
  await bidPage.close();

  // Hint picks a play: picked cards turn black. Skip any idea that breaks up the bomb.
  const idea = (await ideas(page)).find((cards) => !cards.some((c) => bomb.cards.includes(c)));
  if (idea) await pickIdea(page, idea);
  await snap(page, 'Hint picks cards for you; picked cards turn black');

  // Play the bomb now if it beats the table, otherwise on a later turn.
  if (await page.isEnabled('#actions [data-act="clear"]')) await page.click('#actions [data-act="clear"]');
  for (;;) {
    for (const c of bomb.cards) await page.click(`#hand button[data-c="${c}"]`);
    if (await page.$('#actions [data-act="play"].primary')) break;
    await page.click('#actions [data-act="clear"]');
    await move(page, bomb.cards);
    if (!(await myTurn(page))) throw new Error('the deal ended before the bomb was played');
  }
  await page.click('#actions [data-act="play"]');
  await page.waitForSelector('#mine .mine-play .minis');
  await snap(page, bomb.rocket ? 'The rocket beats everything and doubles the score' : 'Four of a kind is a bomb: it doubles the score');

  // Play the deal out with Hint.
  while (await myTurn(page)) await move(page);
  await snap(page, 'Round over: the score is the bid, doubled per bomb');
}
