// Pao De Kuai: three tablets (Ann hosts, Bo and Cy join with the room code) through the public
// MQTT relays. Every frame is Ann's screen. Moves come from each player's Hint button.
//
// Frame 1 (the hero) comes from a game in progress, so the lobby frame is taken after it: Ann goes
// back to Menu > Players & rules, which is the same lobby, then starts a fresh game and plays it
// out for the picking and scoring frames. Any game that doesn't give a good moment is dealt again
// from the lobby.

const NAMES = ['Ann', 'Bo', 'Cy'];

async function setName(page, name) {
  await page.waitForSelector('#modal:not([hidden]) #name-input');
  await page.fill('#name-input', name);
  await page.click('#modal .modal-buttons .primary');
  await page.waitForSelector('#modal', { state: 'hidden' });
}

// Whose turn it is: the index of the page that may move, or -1 once the game is over.
async function whoseTurn(pages) {
  const until = Date.now() + 90000;
  while (Date.now() < until) {
    for (let i = 0; i < pages.length; i++) {
      const s = await pages[i].evaluate(() => {
        if (document.querySelector('#their-zone table.results')) return 'over';
        return document.querySelector('#bar.on') && document.querySelector('#actions [data-act="hint"]') ? 'turn' : '';
      });
      if (s === 'over') return -1;
      if (s === 'turn') return i;
    }
    await pages[0].waitForTimeout(150);
  }
  throw new Error('nobody got a turn for 90 s (relay down?)');
}

// One move from the Hint button: its first idea, or pass when nothing beats the table.
async function move(page) {
  if (!(await page.isEnabled('#actions [data-act="hint"]'))) {
    await page.click('#actions [data-act="pass"]');
  } else {
    await page.click('#actions [data-act="hint"]');
    await page.click('#actions [data-act="play"]');
  }
  await handedOn(page);
}

// Wait until this page has handed the turn on.
function handedOn(page) {
  return page.waitForFunction(() => !(document.querySelector('#bar.on') && document.querySelector('#actions [data-act="hint"]')), null, {
    timeout: 15000,
  });
}

const cardsIn = (page, sel) => page.$$eval(sel, (els) => els.length);

// The Hint button's ideas for this turn, in order (it cycles; stop when it comes round again).
function ideas(page) {
  return page.evaluate(() => {
    const out = [];
    for (let i = 0; i < 300; i++) {
      document.querySelector('#actions [data-act="hint"]').click();
      const sel = [...document.querySelectorAll('#hand .card.sel')].map((c) => Number(c.dataset.c)).join(',');
      if (out.includes(sel)) break;
      out.push(sel);
    }
    return out.map((s) => s.split(',').map(Number));
  });
}

// Tap Hint until it picks exactly these cards.
async function pickIdea(page, cards) {
  const ok = await page.evaluate((want) => {
    const sel = () => [...document.querySelectorAll('#hand .card.sel')].map((c) => Number(c.dataset.c)).join(',');
    for (let i = 0; i < 600 && sel() !== want; i++) document.querySelector('#actions [data-act="hint"]').click();
    return sel() === want;
  }, cards.join(','));
  if (!ok) throw new Error('Hint never picked ' + cards.join(','));
}

export default async function shoot({ url, newPage, snap, log }) {
  const pages = [];
  for (let i = 0; i < 3; i++) pages.push(await newPage());
  const [ann, bo, cy] = pages;

  // Ann hosts and names herself.
  await ann.goto(url);
  await ann.click('#home [data-go="host"]');
  await setName(ann, NAMES[0]);
  await ann.waitForFunction(() => /^\d{4}$/.test(document.querySelector('#lobby-code').textContent));
  const code = await ann.textContent('#lobby-code');
  log('room', code);

  // Bo and Cy name themselves and join on the keypad.
  for (const [i, page] of [bo, cy].entries()) {
    await page.goto(url);
    await page.click('#home [data-go="name"]');
    await setName(page, NAMES[i + 1]);
    await page.click('#home [data-go="join"]');
    for (const d of code) await page.click(`#keypad [data-key="${d}"]`);
    await page.click('#keypad [data-key="join"]');
  }
  const everyoneIn = () =>
    ann.waitForFunction(
      () => {
        const box = document.querySelector('#lobby-seats');
        return box && box.querySelectorAll('li:not(.free)').length === 3 && !/away/.test(box.textContent) && !document.querySelector('#start-btn').disabled;
      },
      null,
      { timeout: 60000 },
    );
  const start = async () => {
    await ann.click('#start-btn');
    for (const page of pages) await page.waitForSelector('#play:not([hidden]) #hand .card', { timeout: 30000 });
  };
  // Host: back to the lobby (Menu > Players & rules, or the button at the end of a game), which
  // deals a fresh game with no tribute when started.
  const toLobby = async () => {
    if (await ann.$('#actions [data-act="lobby"]')) await ann.click('#actions [data-act="lobby"]');
    else {
      await ann.click('#menu-btn');
      await ann.click('#modal [data-value="lobby"]');
    }
    await ann.waitForSelector('#modal:not([hidden]) .modal-buttons .primary');
    await ann.click('#modal .modal-buttons .primary');
    for (const page of pages) await page.waitForSelector('#lobby:not([hidden])', { timeout: 30000 });
    await everyoneIn();
  };
  await everyoneIn();
  await start();

  // Play until it is Ann's turn with someone's cards she can beat, her own last play on the table and
  // most of her hand left. If her hand gets too small first, deal again from the lobby, asking a
  // bit less each time.
  for (let misses = 0; ; misses++) {
    if (misses > 6) throw new Error('no hero moment in 7 games');
    const [minHeld, minShown] = [[12, 4], [11, 4], [10, 3], [8, 2]][Math.min(misses, 3)];
    let hero = false;
    for (let i; (i = await whoseTurn(pages)) >= 0; ) {
      if (i === 0) {
        const theirs = await cardsIn(ann, '#their-zone .row .card');
        const mine = await cardsIn(ann, '#my-zone .row .card');
        const held = await cardsIn(ann, '#hand .card');
        if (held < minHeld) break; // too few cards left for a good hero: deal again
        const toBeat = (await ann.$('#their-zone.beat')) && (await ann.isEnabled('#actions [data-act="hint"]'));
        if (toBeat && mine && theirs + mine >= minShown) {
          hero = true;
          break;
        }
      }
      await move(pages[i]);
    }
    if (hero) break;
    log('no hero moment in that game, dealing again');
    await toLobby();
    await start();
  }
  await snap(ann, 'Beat the last play with the same shape, or pass');

  // The lobby, where friends join and the host picks the rules for the next game.
  await toLobby();
  await snap(ann, 'Join with the room code; the host picks the rules');
  await start();

  // On Ann's turn, pick the longest idea Hint has (picked cards turn black): a straight or a
  // triple shows picking best. Ask for less as the game goes on.
  for (let misses = 0; ; misses++) {
    if (misses > 6) throw new Error('no picking moment in 7 games');
    let found = false;
    let turns = 0;
    for (let i; (i = await whoseTurn(pages)) >= 0; ) {
      if (i === 0 && (await ann.isEnabled('#actions [data-act="hint"]'))) {
        const list = await ideas(ann);
        const best = list.filter((cards) => cards.length < 8).sort((a, b) => b.length - a.length)[0];
        if (best && best.length >= (turns < 2 ? 3 : turns < 4 ? 2 : 1)) {
          await pickIdea(ann, best);
          found = true;
          break;
        }
        await pickIdea(ann, list[0]);
        await ann.click('#actions [data-act="play"]');
        await handedOn(ann);
        turns++;
        continue;
      }
      await move(pages[i]);
    }
    if (found) break;
    log('no picking moment in that game, dealing again');
    await toLobby();
    await start();
  }
  await snap(ann, 'Tap cards to pick them, or let Hint suggest a play');
  await ann.click('#actions [data-act="play"]');

  // Play the game out.
  for (let i; (i = await whoseTurn(pages)) >= 0; ) await move(pages[i]);
  await ann.waitForSelector('#their-zone table.results');
  await snap(ann, 'The others pay the winner a point per card left');
}
