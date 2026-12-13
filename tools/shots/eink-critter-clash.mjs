// Critter Clash: two devices (host and guest) play a real battle through the public relays.
// The host takes Emberpup (fire), the guest Sproutcub (leaf), so the host's attacks are super
// strong. Decks are shuffled at random; each device keeps its own in localStorage, so the script
// re-picks the partner (the game's "Change partner" button) until the opening hand suits the plan.
//
const KEY = 'critter-clash:v1';
const RELAY = 45000; // how long to wait for the other device through the relays

const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

async function waitStatus(page, re, timeout = RELAY) {
  await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#status').textContent), re.source, {
    timeout,
  });
}

// Whose turn it is in the battle: 'h' or 'g'.
async function turn(host, guest) {
  const deadline = Date.now() + RELAY;
  while (Date.now() < deadline) {
    const [hs, gs] = await Promise.all([host.textContent('#status'), guest.textContent('#status')]);
    if (/^Your turn/.test(hs) && /^Their turn/.test(gs)) return 'h';
    if (/^Your turn/.test(gs) && /^Their turn/.test(hs)) return 'g';
    await host.waitForTimeout(100);
  }
  throw new Error('the devices never agreed whose turn it is');
}

// Pick a partner, and pick again until the opening hand (the first five cards) passes `want`.
async function pickPartner(page, partner, want, log) {
  for (let tries = 0; tries < 500; tries++) {
    await page.click(`#partners [data-partner="${partner}"]`);
    await waitStatus(page, /Pick your team/, 5000);
    const deck = (await saved(page)).game.deck;
    if (want(deck)) {
      log(`${partner}: ${tries + 1} tries`);
      return deck;
    }
    await page.click('#actions [data-act="unpick"]');
    await waitStatus(page, /Choose your partner/, 5000);
  }
  throw new Error(`no good opening hand for ${partner}`);
}

const BASICS = ['emberpup', 'spout', 'sproutcub', 'matchbug', 'chilipep', 'magmole', 'bubblefish', 'octosplash', 'snailor', 'munchling', 'pricklet', 'mushbun'];
const basicsInHand = (deck) => deck.slice(0, 5).filter((c) => BASICS.includes(c)).length;

// The team: `front` first, then the other creatures in the opening hand (deck positions).
function team(deck, front) {
  const picks = [deck.indexOf(front)];
  for (let i = 0; i < 5 && picks.length < 3; i++) if (!picks.includes(i) && BASICS.includes(deck[i])) picks.push(i);
  return picks;
}
const tapCard = (page, i) => page.click(`#hand [data-pick="${i}"]`);

// Attack with move 0 (small) or 1 (big), and wait until the other device has seen it.
async function attack(page, other, m) {
  const moves = (await saved(page)).game.log.length;
  await page.click(`#actions [data-act="atk${m}"]`);
  await other.waitForFunction(
    ({ k, n }) => JSON.parse(localStorage.getItem(k)).game.log.length > n,
    { k: KEY, n: moves },
    { timeout: RELAY },
  );
}

export default async function shoot({ url, newPage, snap, log }) {
  const host = await newPage();
  const guest = await newPage();
  await Promise.all([host.goto(url), guest.goto(url)]);

  // Frames are taken as they happen; the mid-game hero goes to the front.
  const CAPTIONS = {
    hero: 'Grow your creature, then pick a move',
    pick: 'Pick a partner: Emberpup, Spout or Sproutcub',
    team: 'Tap creatures in your hand to build a team',
    super: 'Fire beats leaf, so the attack is super strong',
    book: 'The Critter book shows every creature and move',
  };
  const keep = (name, page) => snap(page, CAPTIONS[name], { first: name === 'hero' });

  // Host a game, then join it on the other device with the keypad.
  await host.click('[data-go="host"]');
  await waitStatus(host, /Waiting for your friend/);
  const code = (await host.textContent('#lobby-code')).trim();
  log('room', code);
  await guest.click('[data-go="join"]');
  for (const d of code) await guest.click(`#keypad [data-key="${d}"]`);
  await guest.click('#keypad [data-key="join"]');
  await waitStatus(host, /Choose your partner/);
  await waitStatus(guest, /Choose your partner/);
  await keep('pick', host);

  // Host: Emberpup and two more creatures in the opening hand, and a Flamehound to grow into by
  // its second turn. Tap two onto the team for the frame, then the third.
  // The cards left in hand by then are short ones (items and basic creatures): a growing creature's
  // taller card would be cut off by the move buttons in portrait.
  const hostDeck = await pickPartner(host, 'emberpup', (d) => {
    if (!d.slice(0, 5).includes('emberpup') || basicsInHand(d) < 3 || !d.slice(0, 7).includes('flamehound')) return false;
    const used = [...team(d, 'emberpup'), d.indexOf('flamehound')];
    return d.slice(0, 7).every((c, i) => used.includes(i) || BASICS.includes(c) || c === 'berry' || c === 'zap');
  }, log);
  const hostTeam = team(hostDeck, 'emberpup');
  await tapCard(host, hostTeam[0]);
  await tapCard(host, hostTeam[1]);
  await keep('team', host);
  await tapCard(host, hostTeam[2]);
  // Guest: Sproutcub in front and two more behind.
  const guestDeck = await pickPartner(guest, 'sproutcub', (d) => d.slice(0, 5).includes('sproutcub') && basicsInHand(d) >= 3, log);
  for (const i of team(guestDeck, 'sproutcub')) await tapCard(guest, i);

  await guest.click('#actions [data-act="ready"]');
  await host.click('#actions [data-act="ready"]');

  // The battle. The host nibbles, grows Emberpup into Flamehound and knocks Sproutcub out with
  // Flame Howl; the guest pats back, then uses Seed Toss once it has the energy.
  let hostTurns = 0;
  for (;;) {
    const who = await turn(host, guest);
    if (who === 'g') {
      const big = await guest.$('#actions [data-act="atk1"]:not([disabled])');
      await attack(guest, host, big ? 1 : 0);
      continue;
    }
    hostTurns++;
    if (hostTurns === 1) {
      await attack(host, guest, 0);
      continue;
    }
    // Second turn: grow Emberpup into Flamehound, then use Flame Howl.
    await host.click('#hand button[aria-label="Flamehound"]');
    await host.click('#actions button:has-text("Grow")');
    await host.waitForSelector('#actions [data-act="atk1"]:not([disabled])');
    await keep('hero', host);
    await attack(host, guest, 1);
    break;
  }
  await guest.waitForSelector('#msg :text("knocked out")', { timeout: RELAY });
  await host.waitForSelector('#msg :text("knocked out")', { timeout: RELAY });
  await keep('super', host);

  // The Critter book, from the menu.
  await guest.click('#menu-btn');
  await guest.click('#modal [data-value="book"]');
  await guest.waitForSelector('#book:not([hidden]) .book-card');
  await keep('book', guest);
}
