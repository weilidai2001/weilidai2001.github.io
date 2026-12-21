/* Tabs for an e-ink screen: tap a game's tile and its panel shows in place, with nothing to scroll
   and nothing moving on its own. The picture is sized to the room left on the screen, so the page
   fits a Boox Note Air 2 and the Kindle Paperwhite kiosk alike. The picked game is kept in the URL
   and in localStorage, so Back from a game, or the kiosk's Home button, lands on it again.
   Plain ES5, for the Boox WebView; build.mjs inlines it at the end of the page. */
(function () {
  'use strict';

  var KEY = 'eink-games:game';
  var NARROW = 480; // below this (phones) the panel stacks and the page scrolls
  var GAP = 8; // kept free under the panel
  var MIN_PIC = 160; // 120 px wide: room for the arrows on one line
  var COMPACT_BELOW = 210; // a smaller picture than this: make the tiles smaller instead
  var MAX_PIC = 560;

  var root = document.documentElement;
  var tabs = {};
  var panels = {};
  var shows = {};
  var current = null;
  var capH = MAX_PIC; // lowered when a panel's words need more room than its picture leaves
  var fitStyle = document.createElement('style');
  document.getElementsByTagName('head')[0].appendChild(fitStyle);

  function hasClass(e, c) {
    return (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0;
  }
  function setClass(e, c, on) {
    var has = hasClass(e, c);
    if (on && !has) e.className += ' ' + c;
    if (!on && has) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.appendChild(document.createTextNode(text));
    return e;
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';
  function chevron(left) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('viewBox', '0 0 22 22');
    svg.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', left ? 'M14 3 6 11l8 8' : 'M8 3l8 8-8 8');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '3.5');
    p.setAttribute('stroke-linecap', 'square');
    svg.appendChild(p);
    return svg;
  }

  /* One game's pictures: tap the picture or the arrows to step. Nothing steps on its own. */
  function Show(fig, name) {
    var self = this;
    this.frames = JSON.parse(fig.getAttribute('data-frames'));
    this.img = fig.querySelector('img');
    this.cap = fig.querySelector('figcaption');
    this.i = 0;
    this.loaded = {};
    if (this.frames.length < 2) return;

    var frame = fig.querySelector('.frame');
    frame.className += ' tap';
    frame.setAttribute('role', 'button');
    frame.setAttribute('tabindex', '0');
    frame.setAttribute('aria-label', 'Next picture of ' + name);
    frame.onclick = function () {
      self.step(1);
    };
    frame.onkeydown = function (e) {
      if (e.keyCode === 13 || e.keyCode === 32) {
        e.preventDefault();
        self.step(1);
      }
    };

    var pager = el('div', 'pager');
    var prev = el('button');
    prev.type = 'button';
    prev.setAttribute('aria-label', 'Previous picture of ' + name);
    prev.appendChild(chevron(true));
    prev.onclick = function () {
      self.step(-1);
    };
    var next = el('button');
    next.type = 'button';
    next.setAttribute('aria-label', 'Next picture of ' + name);
    next.appendChild(chevron(false));
    next.onclick = function () {
      self.step(1);
    };
    this.count = el('span', 'count', '1 / ' + this.frames.length);
    this.count.setAttribute('aria-hidden', 'true');
    pager.appendChild(prev);
    pager.appendChild(this.count);
    pager.appendChild(next);
    fig.insertBefore(pager, this.cap);
    this.cap.setAttribute('aria-live', 'polite');
  }

  // Fetch the next picture ahead of a tap, so it paints in one go rather than in strips; but
  // only once the one on screen is in, so the two don't share a slow connection.
  Show.prototype.preloadNext = function () {
    var self = this;
    var n = (this.i + 1) % this.frames.length;
    if (this.frames.length < 2 || this.loaded[n]) return;
    if (!this.img.complete) {
      this.img.onload = function () {
        self.img.onload = null;
        self.preloadNext();
      };
      return;
    }
    this.loaded[n] = true;
    new Image().src = this.frames[n].src;
  };

  Show.prototype.step = function (by) {
    var n = (this.i + by + this.frames.length) % this.frames.length;
    var f = this.frames[n];
    this.i = n;
    this.img.src = f.src;
    this.img.alt = f.caption;
    this.cap.textContent = f.caption;
    this.count.textContent = n + 1 + ' / ' + this.frames.length;
    this.preloadNext();
  };

  /* Sizing: the picture takes whatever height the tiles leave, so the page never scrolls. */

  var panelH = 0; // every panel fills the screen to the bottom, so Play is always in one place

  var lastH = 0;

  function setPicture(h) {
    var w = Math.round((h * 3) / 4);
    lastH = h;
    fitStyle.textContent =
      (panelH ? '.js .panel{min-height:' + panelH + 'px}' : '') +
      '.js .shots{width:' + (w + 4) + 'px}' +
      '.js .frame img{width:' + w + 'px;height:' + h + 'px}' +
      '.js .laptop .frame img{height:' + Math.round((w * 3) / 4) + 'px}';
  }

  function px(e, prop) {
    return parseFloat(window.getComputedStyle(e, null).getPropertyValue(prop)) || 0;
  }

  // How far the shown panel runs past the bottom of the screen (negative: room to spare).
  function overflow(panel) {
    var h = window.innerHeight || root.clientHeight;
    return panel.getBoundingClientRect().bottom + (window.pageYOffset || 0) + GAP - h;
  }

  function fit() {
    var panel = current && panels[current];
    var img = panel && panel.querySelector('.frame img');
    if ((window.innerWidth || root.clientWidth) < NARROW) {
      panelH = 0;
      fitStyle.textContent = '';
      return;
    }
    var top = panel.getBoundingClientRect().top + (window.pageYOffset || 0);
    if (!img) {
      // The Help panel: fill the screen too, and keep the pictures' last size.
      panelH = Math.floor((window.innerHeight || root.clientHeight) - GAP - top);
      setPicture(lastH || 320);
      return;
    }
    var fig = img.parentNode.parentNode;
    var panelChrome =
      px(panel, 'padding-top') + px(panel, 'padding-bottom') +
      px(panel, 'border-top-width') + px(panel, 'border-bottom-width');
    var figChrome = fig.offsetHeight - img.offsetHeight; // frame border, arrows, caption
    panelH = Math.floor((window.innerHeight || root.clientHeight) - GAP - top);
    var h = panelH - panelChrome - figChrome;
    // More games, more rows of tiles: past a point, smaller tiles leave the picture its room.
    if (h < COMPACT_BELOW && !hasClass(root, 'compact')) {
      setClass(root, 'compact', true);
      fit();
      return;
    }
    // Every panel gets the same picture width, so the words never jump sideways between tabs;
    // a laptop picture is that wide but lies on its side, so it leaves room below.
    // Leave the words at least as much width as the picture.
    var maxW = (panel.clientWidth - px(panel, 'padding-left') - px(panel, 'padding-right')) / 2 - 12;
    h = Math.floor(Math.min(h, (maxW * 4) / 3, capH, MAX_PIC));
    if (h < MIN_PIC) h = MIN_PIC;
    setPicture(h);
    var over = overflow(panel);
    if (over > 0) {
      // The words are the taller side; a narrower picture gives them more width, a line at a time.
      for (var i = 0; i < 10 && over > 0 && h > MIN_PIC; i++) {
        h = Math.max(MIN_PIC, h - 12);
        setPicture(h);
        over = overflow(panel);
      }
      capH = h; // and every other game keeps that size, so nothing jumps between tabs
    }
  }

  /* Tabs */

  function select(id, save) {
    if (!panels[id]) return;
    if (current) {
      setClass(panels[current], 'on', false);
      setClass(tabs[current], 'on', false);
      tabs[current].setAttribute('aria-selected', 'false');
    }
    current = id;
    setClass(panels[id], 'on', true);
    setClass(tabs[id], 'on', true);
    tabs[id].setAttribute('aria-selected', 'true');

    var fig = panels[id].querySelector('.shots[data-frames]');
    // Hidden panels' pictures are lazy, so they wait; this one is needed now, not after the
    // page's load event.
    var pic = fig && fig.querySelector('img');
    if (pic && pic.getAttribute('loading') === 'lazy') pic.setAttribute('loading', 'eager');
    if (fig && !shows[id]) {
      var name = panels[id].querySelector('h2');
      shows[id] = new Show(fig, name ? name.textContent : 'this game');
    }
    if (shows[id]) shows[id].preloadNext();

    if (save) {
      try {
        if (window.history && history.replaceState) history.replaceState(null, '', '#' + id);
        if (id !== 'help') localStorage.setItem(KEY, id);
      } catch (e) {}
    }
    fit();
    if (window.pageYOffset) window.scrollTo(0, 0);
  }

  function fromHash() {
    var h = (location.hash || '').replace(/^#/, '');
    return panels[h] ? h : null;
  }

  function clearGhosting() {
    var flash = document.getElementById('flash');
    flash.className = '';
    flash.hidden = false;
    setTimeout(function () {
      flash.className = 'white';
      setTimeout(function () {
        flash.hidden = true;
      }, 250);
    }, 250);
  }

  try {
    var list = document.querySelectorAll('[data-tab]');
    var first = null;
    for (var i = 0; i < list.length; i++) {
      var id = list[i].getAttribute('data-tab');
      var panel = document.getElementById(id);
      if (!panel) continue;
      tabs[id] = list[i];
      panels[id] = panel;
      list[i].setAttribute('aria-selected', 'false');
      if (!first && id !== 'help') first = id;
      list[i].onclick = (function (id) {
        return function (e) {
          if (e && e.preventDefault) e.preventDefault();
          select(id, true);
        };
      })(id);
    }

    var saved = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch (e) {}
    select(fromHash() || (panels[saved] ? saved : first), false);

    window.addEventListener('hashchange', function () {
      var h = fromHash();
      if (h && h !== current) select(h, true);
    });
    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        capH = MAX_PIC;
        setClass(root, 'compact', false);
        fit();
      }, 200);
    });
    // Fonts or the icons can change heights after the first layout. The browser also jumps to
    // the panel the URL names once the page loads, which on a phone hides the tiles: undo that,
    // unless the game was just picked on the front page, when its panel is what they came for.
    var picked = fromHash() && document.referrer === location.protocol + '//' + location.host + '/';
    window.addEventListener('load', function () {
      fit();
      if (picked && (window.innerWidth || root.clientWidth) < NARROW) panels[current].scrollIntoView();
      else if (window.pageYOffset) window.scrollTo(0, 0);
    });
    document.getElementById('clear').onclick = clearGhosting;
  } catch (err) {
    // Show every panel, as with scripts off, rather than an empty page.
    root.className = '';
    throw err;
  }
})();
