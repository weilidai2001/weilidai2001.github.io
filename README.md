# weilidai2001.github.io

My homepage, live at https://weilidai2001.github.io/. It has two pages:

- **The front page** (`index.html`) introduces the site, shows each project, and lists the games in
  a section of their own.
- **The games page** (`games/index.html`) is a picker made for black-and-white e-ink screens (a Boox
  Note Air 2 and a Kindle Paperwhite) and fine in any browser. Every game has a tile; tap one and
  its panel shows below, in place: a screenshot, a short description, who it is for, and a **Play**
  button.

The picker used to be the front page, so old links such as `/#eink-chess` are sent on to
`/games/#eink-chess`.

Both pages are generated. Edit `projects.json`, `games.json`, `css/`, `js/games.js` or
`tools/build.mjs`, then:

```bash
npm install
npm run build
npm start                 # http://localhost:8660
```

GitHub Pages serves the `main` branch as it is, so commit the built pages too.

## Adding a project

Add it to `projects.json`, with a 1200x750 picture and a 720-wide copy in `images/`, and rebuild.
One project fills the row; two or more sit two to a row. `note` is optional.
`node tools/shoot-toy-stall.mjs`, `node tools/shoot-road-trainer.mjs`,
`node tools/shoot-keep-my-cat.mjs`, `node tools/shoot-kingston.mjs`,
`node tools/shoot-fruits.mjs`, `node tools/shoot-car-castle.mjs`, `node tools/shoot-castle-parkour.mjs`,
`node tools/shoot-home-exercise.mjs`, `node tools/shoot-skating.mjs` and `node tools/shoot-murals.mjs` recapture their pictures (make the small copies with `sips -Z 720`).

## The games page: made for e-ink

- **One screen, nothing to scroll.** Dragging to scroll is slow and imprecise on e-ink, so all the
  tiles fit on one screen and the panel fills what is left: the picture is sized to the room below
  the tiles, so the page fits the Boox (702x936 CSS px) and the Kindle kiosk (536x680) alike. Every
  game's picture is the same size and Play is always in the same place, so nothing jumps between
  tabs. Phones get a stacked layout that scrolls.
- **Nothing moves on its own.** No slideshow, animation or transitions: every repaint costs battery
  and leaves ghosting. Tap a picture, or its arrows, to step through that game's screenshots.
- **Pure black and white**, big tap targets, the picked tile inverted. What changes on a tap has
  square corners: a rounded corner is anti-aliased into greys, which makes the panel use its slow
  full-grey refresh. Dashed tiles are laptop games, not for e-ink.
- **Light to load.** CSS and JS are inlined into the page, and only the picked game's picture
  loads (then its next one, ready for a tap): a cold load on the Kindle takes 15-20 s.
- The picked game is kept in the URL (`#eink-chess`) and in localStorage, so Back from a game
  lands on it again. So does the kiosk's Home button, once it is pointed at `/games/`.
- Screenshots are 16-level grey PNGs, the levels a Carta panel shows, at the tablet's own layout
  size, so they look like the game does on the device. **Clear ghosting** flashes the screen black
  then white.
- Plain ES5 and CSS without grid, `gap`, `inset`, `aspect-ratio` or `min()/max()`, for the Boox
  WebView. With scripts off, every game's panel shows, one under another.

## Adding or updating a game

1. Add it to `games.json` (`section` is `eink`, `learn` or `laptop`; `short` is the tile's label,
   if the title is too long). An icon at `icons/<id>.svg` is shown on the tile and the panel.
2. Write `tools/shots/<id>.mjs`, which plays the live game and takes the frames (see the comment at
   the top of `tools/shoot.mjs`; `tools/shots/animal-chess.mjs` is a short example).
3. Capture and rebuild:

```bash
npm run shots -- <id>     # or no id for every game; drives the live sites with Playwright
npm run build
```

Check the games page still fits one screen at 536x680 and 702x936 after adding a game. Tiles go five a row, and get smaller once a row more would squeeze the picture: the Kindle
kiosk fits 20 games that way, the Boox 25. Past that the tiles will need pages. The online games (Battleship, Critter Clash,
Pao De Kuai) are captured by two or more browser pages playing each other through the public
relays, so they need the internet.
