// Writes index.html from games.json and the frames in shots/<id>/ (see tools/shoot.mjs).
// index.html is generated: edit games.json, css/style.css, js/home.js or this file, then run
// `npm run build`. The CSS and JS are inlined, so the page is one request: a cold load on the
// Kindle kiosk takes 15-20 s, and every extra request adds to it.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Tiles follow this order. Only laptop games carry a note: they will not work on e-ink.
const SECTIONS = [
  { id: 'eink' },
  { id: 'learn' },
  { id: 'laptop', note: 'Laptop game: fast, colourful and played on a keyboard, so not for e-ink.' },
];

// Picture size with scripts off, in CSS pixels; js/home.js fits it to the screen.
const SIZE = { tablet: [240, 320], laptop: [240, 180] };

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// A short content hash in each image URL, so a recaptured frame is never served stale.
const versioned = async (rel) => {
  const hash = createHash('sha1')
    .update(await readFile(join(root, rel)))
    .digest('hex')
    .slice(0, 8);
  return `${rel}?v=${hash}`;
};

const games = JSON.parse(await readFile(join(root, 'games.json'), 'utf8'));
const ordered = SECTIONS.flatMap((s) => games.filter((g) => g.section === s.id));
const icon = (id) => (existsSync(join(root, 'icons', `${id}.svg`)) ? `icons/${id}.svg` : null);

function tileHTML(game) {
  const src = icon(game.id);
  const img = src ? `<img src="${esc(src)}" width="36" height="36" alt="">` : '';
  return `
      <a class="tile ${esc(game.section)}" href="#${esc(game.id)}" id="tab-${esc(game.id)}" data-tab="${esc(game.id)}" role="tab" aria-controls="${esc(game.id)}">${img}<span>${esc(game.short || game.title)}</span></a>`;
}

async function pictureHTML(game) {
  const file = join(root, 'shots', game.id, 'frames.json');
  if (!existsSync(file)) return '<div class="shots none"><p>No pictures yet</p></div>';
  const info = JSON.parse(await readFile(file, 'utf8'));
  const [w, h] = SIZE[info.device] || SIZE.tablet;
  const frames = [];
  for (const f of info.frames) frames.push({ src: await versioned(`shots/${game.id}/${f.file}`), caption: f.caption });
  const first = frames[0];
  // Lazy: a hidden panel's picture loads only when its tab is picked. js/home.js adds the arrows.
  return `<figure class="shots ${esc(info.device)}" data-frames="${esc(JSON.stringify(frames))}">
          <div class="frame"><img src="${esc(first.src)}" width="${w}" height="${h}" loading="lazy" alt="${esc(first.caption)}"></div>
          <figcaption>${esc(first.caption)}</figcaption>
        </figure>`;
}

async function panelHTML(game) {
  const src = icon(game.id);
  const img = src ? `<img class="icon" src="${esc(src)}" width="40" height="40" alt="">` : '';
  const note = SECTIONS.find((s) => s.id === game.section)?.note;
  const facts = (game.facts || []).map((f) => `<li>${esc(f)}</li>`).join('');
  return `
      <article class="panel" id="${esc(game.id)}" role="tabpanel" aria-labelledby="tab-${esc(game.id)}">
        ${await pictureHTML(game)}
        <div class="info">
          <h2>${img}<span>${esc(game.title)}</span></h2>
          ${note ? `<p class="warn">${esc(note)}</p>` : ''}
          <p class="blurb">${esc(game.blurb)}</p>
          <ul class="facts">${facts}</ul>
          <a class="play" href="${esc(game.url)}">Play</a>
          <a class="source" href="${esc(game.repo)}">How it works and source code</a>
        </div>
      </article>`;
}

let panels = '';
for (const g of ordered) panels += await panelHTML(g);

const css = (await readFile(join(root, 'css/style.css'), 'utf8')).trim();
const js = (await readFile(join(root, 'js/home.js'), 'utf8')).trim();

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#ffffff">
  <meta name="description" content="Browser games made for black-and-white e-ink tablets like the Boox Note Air 2 and Kindle Paperwhite. Nothing to install.">
  <title>E-ink Games</title>
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="icons/home.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="icons/home-192.png">
  <script>document.documentElement.className = 'js';</script>
  <style>
${css}
  </style>
</head>
<body>
  <header class="head">
    <div class="brand">
      <img src="icons/home.svg" width="36" height="36" alt="">
      <h1>E-ink Games</h1>
    </div>
    <div class="tools">
      <a class="btn" href="#help" id="tab-help" data-tab="help" role="tab" aria-controls="help">Help</a>
      <button type="button" id="clear">Clear ghosting</button>
    </div>
  </header>
  <nav class="tiles" role="tablist" aria-label="Games">${ordered.map(tileHTML).join('')}
  </nav>
  <main class="panels" id="panels">${panels}
      <article class="panel help" id="help" role="tabpanel" aria-labelledby="tab-help">
        <h2>About these games</h2>
        <p>Games made for black-and-white e-ink screens like the Boox Note Air 2 and Kindle Paperwhite, that also
          play in any browser. Tap a game above, then <b>Play</b>: nothing to install, no accounts, no ads.</p>
        <p><b>On a Boox:</b> open a game, then use the browser menu's <b>Add to Home screen</b> to get it as a
          full-screen app; most work offline after the first visit. In the E-Ink Center, the <b>Normal</b> or
          <b>HD</b> refresh mode shows the pictures best.</p>
        <p><b>Ghosting:</b> if old images linger on the screen, tap <b>Clear ghosting</b>.</p>
        <p>Tap a game's picture, or its arrows, to see more of it. Dashed tiles are laptop games.</p>
        <p><a href="https://github.com/weilidai2001">More on GitHub</a></p>
      </article>
  </main>
  <div id="flash" hidden></div>
  <script>
${js}
  </script>
</body>
</html>
`;

await writeFile(join(root, 'index.html'), html);
console.log(`index.html: ${games.length} games`);
