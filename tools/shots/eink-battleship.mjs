// E-ink Battleship: two devices (host and guest) play a real game through the public relays.
// The host places its fleet by hand and wins; the guest shuffles and fires back between shots.
// Each device keeps its fleet in localStorage, so the script reads the guest's fleet there to aim.
//
const KEY = 'eink-battleship:v1';
const N = 10;
const SIZES = [5, 4, 3, 3, 2]; // classic fleet: Carrier, Battleship, Cruiser, Submarine, Destroyer
const RELAY = 45000; // how long to wait for the other device through the relays

const cell = (name) => (name.charCodeAt(0) - 65) * N + Number(name.slice(1)) - 1; // 'B3' -> 12
const shipCells = (p, size) => Array.from({ length: size }, (_, k) => (p.v ? (p.r + k) * N + p.c : p.r * N + p.c + k));

const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);

async function waitStatus(page, re, timeout = RELAY) {
  await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('#status').textContent), re.source, {
    timeout,
  });
}

// Whose turn it is once both fleets are locked in: 'h', 'g', or null when the game is over.
async function turn(host, guest) {
  const deadline = Date.now() + RELAY;
  while (Date.now() < deadline) {
    const [hs, gs] = await Promise.all([host.textContent('#status'), guest.textContent('#status')]);
    if (/Your turn/.test(hs) && /Opponent/.test(gs)) return 'h';
    if (/Your turn/.test(gs) && /Opponent/.test(hs)) return 'g';
    if (/You won|You lost/.test(hs) && /You won|You lost/.test(gs)) return null;
    await host.waitForTimeout(100);
  }
  throw new Error('the devices never agreed whose turn it is');
}

// Tap a square to aim, and again to fire. Wait until the other device has answered the shot.
const aim = (page, i) => page.click(`#target .cell[data-i="${i}"]`);
async function fire(page, me, i, aimed) {
  const before = (await saved(page)).game.log.filter((v) => v.by === me && v.res).length;
  if (!aimed) await aim(page, i);
  await aim(page, i);
  await page.waitForFunction(
    ({ k, who, n }) => JSON.parse(localStorage.getItem(k)).game.log.filter((v) => v.by === who && v.res).length > n,
    { k: KEY, who: me, n: before },
    { timeout: RELAY },
  );
  await page.waitForFunction(() => !/Firing/.test(document.querySelector('#status').textContent), null, { timeout: RELAY });
}

export default async function shoot({ url, newPage, snap, log }) {
  const host = await newPage();
  const guest = await newPage();
  await Promise.all([host.goto(url), guest.goto(url)]);

  // Frames are taken as they happen; the mid-game hero goes to the front.
  const CAPTIONS = {
    hero: 'Take turns firing: X is a hit, a dot is a miss',
    code: 'Read out the room code to the other player',
    join: 'Type the room code on the other device',
    place: 'Tap squares to place your ships, or Shuffle',
    won: 'Sink all five ships to win',
  };
  const keep = (name, page) => snap(page, CAPTIONS[name], { first: name === 'hero' });

  // Host a game and wait for the room to open on the relays.
  await host.click('[data-go="host"]');
  await waitStatus(host, /Waiting for the other player/);
  const code = (await host.textContent('#lobby-code')).trim();
  log('room', code);
  await keep('code', host);

  // Join on the other device with the keypad.
  await guest.click('[data-go="join"]');
  for (const d of code) await guest.click(`#keypad [data-key="${d}"]`);
  await keep('join', guest);
  await guest.click('#keypad [data-key="join"]');
  await waitStatus(host, /Place your fleet/);
  await waitStatus(guest, /Place your fleet/);

  // Host places the fleet by hand: tap a square for the next ship, Turn to run the next one down.
  const own = (name) => host.click(`#own .cell[data-i="${cell(name)}"]`);
  const turnNext = () => host.click('#actions [data-act="turn"]');
  await own('B2'); // Carrier, across
  await turnNext();
  await own('D9'); // Battleship, down
  await turnNext();
  await own('H2'); // Cruiser, across
  await turnNext(); // the Submarine will run down
  await keep('place', host);
  await own('E5'); // Submarine
  await turnNext();
  await own('J7'); // Destroyer, across
  await host.waitForSelector('#actions [data-act="ready"]:not([disabled])');

  // The guest shuffles; both lock their fleets in.
  await guest.click('#actions [data-act="shuffle"]');
  await guest.click('#actions [data-act="ready"]');
  await host.click('#actions [data-act="ready"]');
  await waitStatus(host, /Your turn|Opponent/);
  await waitStatus(guest, /Your turn|Opponent/);

  // Plan the shots. The host finds each of the guest's ships with a miss or two between;
  // the guest mostly misses, hitting the host's Carrier and Destroyer now and then.
  const hostFleet = (await saved(host)).game.fleet;
  const guestFleet = (await saved(guest)).game.fleet;
  const occupied = (fleet) => new Set(fleet.flatMap((p, id) => shipCells(p, SIZES[id])));
  // open water in a shuffled order, so the misses spread over the board
  const water = (fleet, seed) => {
    const occ = occupied(fleet);
    const out = [];
    for (let i = 0; i < N * N; i++) if (!occ.has(i)) out.push(i);
    for (let i = out.length - 1; i > 0; i--) {
      seed = (seed * 16807) % 2147483647;
      const j = seed % (i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const hostMisses = water(guestFleet, 7);
  const hostShots = [hostMisses.shift(), hostMisses.shift()];
  let hero = -1;
  [4, 2, 1, 3, 0].forEach((id, k) => {
    // Destroyer, Cruiser, Battleship, Submarine, Carrier
    shipCells(guestFleet[id], SIZES[id]).forEach((c, j) => {
      if (id === 1 && j === 2) hero = hostShots.length; // aim here for the hero frame
      hostShots.push(c);
      if (j === 0 && k < 3) hostShots.push(hostMisses.shift());
    });
    if (k < 2) hostShots.push(hostMisses.shift());
  });
  const guestMisses = water(hostFleet, 11);
  const guestHits = [...shipCells(hostFleet[0], 5).slice(1, 4), ...shipCells(hostFleet[4], 2)];
  const guestShots = [];
  for (let k = 0; guestShots.length < hostShots.length; k++) {
    guestShots.push(k % 3 === 2 && guestHits.length ? guestHits.shift() : guestMisses.shift());
  }

  let h = 0;
  let g = 0;
  for (let who = await turn(host, guest); who; who = await turn(host, guest)) {
    if (who === 'g') {
      await fire(guest, 'g', guestShots[g++]);
      continue;
    }
    const aimed = h === hero;
    if (aimed) {
      // Mid-game: two ships sunk and the Battleship hit twice. Aim at the next square.
      await aim(host, hostShots[h]);
      await host.waitForSelector('#actions [data-act="fire"]:not([disabled])');
      await keep('hero', host);
    }
    await fire(host, 'h', hostShots[h++], aimed);
  }
  log(`host fired ${h} shots, guest ${g}`);

  await waitStatus(host, /You won/);
  // Wait for the other fleet to arrive, so the end screen is settled.
  await host.waitForFunction(() => /fleet revealed/.test(document.querySelector('#target-note').textContent), null, {
    timeout: RELAY,
  });
  await keep('won', host);
}
