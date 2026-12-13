# E-ink Games

A homepage for my browser games, made to be read on a black-and-white e-ink tablet (Boox Note Air 2)
and fine in any browser. Each game gets a card: a short description, who it is for, a **Play** link,
and a slow slideshow of real screenshots, like the screenshot carousel in an app store.

## Made for e-ink

- Pure black and white, big tap targets, no CSS animation or transitions.
- The slideshows step, they don't animate: every 7 seconds each slideshow on screen moves on one
  picture, all at the same moment, so the panel repaints once per step. Nothing changes while the
  page is scrolling or hidden, pictures are preloaded so each one paints in one go, and they stop
  on their own after four minutes without a tap. **Pause pictures** keeps them still for good.
- Tap a picture (or the arrows) to step through it yourself; that slideshow then stays put.
- Screenshots are 16-level grey PNGs, the levels a Carta panel shows, at the tablet's own layout
  size, so they look like the game does on the device.
- **Clear ghosting** flashes the screen black then white.
- Plain ES5 and CSS without `gap`, `inset`, `aspect-ratio` or `min()/max()`, for the Boox WebView.
  With scripts off, each card shows its first picture.

## Adding or updating a game

1. Add it to `games.json` (`section` is `eink`, `learn` or `laptop`). An icon at `icons/<id>.svg`
   is shown next to the title if present.
2. Write `tools/shots/<id>.mjs`, which plays the live game and takes the frames (see the comment at
   the top of `tools/shoot.mjs`; `tools/shots/animal-chess.mjs` is a short example).
3. Capture and rebuild:

```bash
npm install
npm run shots -- <id>     # or no id for every game; drives the live sites with Playwright
npm run build             # writes index.html from games.json and shots/*/frames.json
npm start                 # http://localhost:8660
```

`index.html` is generated, so edit `tools/build.mjs` or `games.json` rather than the page. The
online games (Battleship, Critter Clash, Pao De Kuai) are captured by two or more browser pages
playing each other through the public relays, so they need the internet.
