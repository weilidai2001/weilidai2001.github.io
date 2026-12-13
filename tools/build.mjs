// Writes index.html from games.json and the frames in shots/<id>/ (see tools/shoot.mjs).
// index.html is generated: edit games.json or this file, then run `npm run build`.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const SECTIONS = [
  {
    id: 'eink',
    title: 'Games',
    note: 'Pure black and white, big buttons, no animation. One tablet, or one device each.',
  },
  { id: 'learn', title: 'Learning', note: 'Short, quiet practice: one question at a time, no timer.' },
  {
    id: 'laptop',
    title: 'Laptop games',
    note: 'Fast, colourful and played on a keyboard, so these are not for e-ink.',
  },
];

// Preview size on the page, in CSS pixels.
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

async function previewHTML(game, lazy) {
  const file = join(root, 'shots', game.id, 'frames.json');
  if (!existsSync(file)) return '<div class="shots none"><p>No pictures yet</p></div>';
  const info = JSON.parse(await readFile(file, 'utf8'));
  const [w, h] = SIZE[info.device] || SIZE.tablet;
  const frames = [];
  for (const f of info.frames) frames.push({ src: await versioned(`shots/${game.id}/${f.file}`), caption: f.caption });
  const first = frames[0];
  // The first frame is plain HTML, so the page works with scripts off; js/home.js adds the rest.
  return `<figure class="shots ${esc(info.device)}" data-frames="${esc(JSON.stringify(frames))}">
          <div class="frame"><img src="${esc(first.src)}" width="${w}" height="${h}"${lazy ? ' loading="lazy"' : ''} alt="${esc(first.caption)}"></div>
          <figcaption>${esc(first.caption)}</figcaption>
        </figure>`;
}

async function cardHTML(game, lazy) {
  const icon = existsSync(join(root, 'icons', `${game.id}.svg`))
    ? `<img class="icon" src="icons/${esc(game.id)}.svg" width="48" height="48" alt="">`
    : '';
  const facts = (game.facts || []).map((f) => `<li>${esc(f)}</li>`).join('');
  return `
      <article class="game" id="${esc(game.id)}">
        ${await previewHTML(game, lazy)}
        <div class="info">
          <h3>${icon}<a href="${esc(game.url)}">${esc(game.title)}</a></h3>
          <p class="blurb">${esc(game.blurb)}</p>
          <ul class="facts">${facts}</ul>
          <a class="play" href="${esc(game.url)}">Play</a>
          <a class="source" href="${esc(game.repo)}">How it works and source code</a>
        </div>
      </article>`;
}

let body = '';
for (const section of SECTIONS) {
  const list = games.filter((g) => g.section === section.id);
  if (!list.length) continue;
  let cards = '';
  // Pictures below the first screen load as they come near it.
  for (const g of list) cards += await cardHTML(g, games.indexOf(g) > 1);
  body += `
    <section class="group" id="${section.id}">
      <h2>${esc(section.title)}</h2>
      <p class="note">${esc(section.note)}</p>
      <div class="list">${cards}
      </div>
    </section>
`;
}

const nav = SECTIONS.filter((s) => games.some((g) => g.section === s.id))
  .map((s) => `<a href="#${s.id}">${esc(s.title)}</a>`)
  .join('');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="color-scheme" content="light">
  <meta name="theme-color" content="#ffffff">
  <meta name="description" content="Browser games made for black-and-white e-ink tablets like the Boox Note Air 2. Nothing to install.">
  <title>E-ink Games</title>
  <link rel="manifest" href="manifest.webmanifest">
  <link rel="icon" href="icons/home.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="icons/home-192.png">
  <link rel="stylesheet" href="${await versioned('css/style.css')}">
</head>
<body>
  <header id="top">
    <div class="head">
      <img class="logo" src="icons/home.svg" width="56" height="56" alt="">
      <div>
        <h1>E-ink Games</h1>
        <p class="lead">Games made for black-and-white e-ink tablets like the Boox Note Air 2, that also play in any
          browser. Tap <b>Play</b>: nothing to install, no accounts, no ads.</p>
      </div>
    </div>
    <div class="bar">
      <nav>${nav}</nav>
      <span class="tools">
        <button type="button" id="motion" hidden>Pause pictures</button>
        <button type="button" id="clear">Clear ghosting</button>
      </span>
    </div>
  </header>
  <main>${body}
  </main>
  <footer>
    <h2>On a Boox</h2>
    <p>Open a game, then use the browser menu's <b>Add to Home screen</b> to get it as a full-screen app; most work
      offline after the first visit. In the E-Ink Center, the <b>Normal</b> or <b>HD</b> refresh mode shows the
      pictures best. If old images linger on the screen, tap <b>Clear ghosting</b>.</p>
    <p>The pictures above change slowly, one step every few seconds, and stop on their own after a few rounds.</p>
    <p><a href="https://github.com/weilidai2001">More on GitHub</a></p>
  </footer>
  <div id="flash" hidden></div>
  <script src="${await versioned('js/home.js')}"></script>
</body>
</html>
`;

await writeFile(join(root, 'index.html'), html);
console.log(`index.html: ${games.length} games`);
