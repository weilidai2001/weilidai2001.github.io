# E-ink Games

A homepage for my browser games, made for black-and-white e-ink screens (a Boox Note Air 2 and a
Kindle Paperwhite) and fine in any browser. Every game has a tile; tap one and its panel shows
below, in place: a screenshot, a short description, who it is for, and a **Play** button.

## Made for e-ink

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
- **Light to load.** CSS and JS are inlined into `index.html`, and only the picked game's picture
  loads (then its next one, ready for a tap): a cold load on the Kindle takes 15-20 s.
- The picked game is kept in the URL (`#eink-chess`) and in localStorage, so Back from a game, or
  the kiosk's Home button, lands on it again.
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
npm install
npm run shots -- <id>     # or no id for every game; drives the live sites with Playwright
npm run build             # writes index.html from games.json, css/, js/ and shots/*/frames.json
npm start                 # http://localhost:8660
```

`index.html` is generated, so edit `tools/build.mjs`, `css/style.css`, `js/home.js` or `games.json`
rather than the page. Check the page still fits one screen at 536x680 and 702x936 after adding a
game. Tiles go five a row, and get smaller once a row more would squeeze the picture: the Kindle
kiosk fits 20 games that way, the Boox 25. Past that the tiles will need pages. The online games (Battleship, Critter Clash,
Pao De Kuai) are captured by two or more browser pages playing each other through the public
relays, so they need the internet.
