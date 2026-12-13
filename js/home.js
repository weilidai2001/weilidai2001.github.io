/* Slow slideshows for an e-ink screen.
   Every STEP_MS, each slideshow on screen moves on one picture, all at once, so the panel repaints
   once per step rather than several times. Nothing moves while the page is scrolling or hidden,
   a slideshow you step through yourself stays where you left it, and the pictures stop on their
   own after a while without a tap (every repaint costs battery and leaves ghosting).
   Plain ES5, for the Boox WebView. */
(function () {
  'use strict';

  var STEP_MS = 7000;
  var IDLE_STOP_MS = 4 * 60 * 1000;
  var SCROLL_QUIET_MS = 1500;
  var KEY = 'eink-games:pictures';

  var shows = [];
  var lastInput = Date.now();
  var lastScroll = 0;
  var userPaused = readPref();
  var idleStopped = false;
  var motionBtn = document.getElementById('motion');

  function readPref() {
    try {
      var v = localStorage.getItem(KEY);
      if (v) return v === 'still';
    } catch (e) {}
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function savePref() {
    try {
      localStorage.setItem(KEY, userPaused ? 'still' : 'moving');
    } catch (e) {}
  }

  function el(tag, cls) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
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
    p.setAttribute('stroke', '#000');
    p.setAttribute('stroke-width', '3.5');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p);
    return svg;
  }

  function Show(fig) {
    var self = this;
    this.fig = fig;
    this.frames = JSON.parse(fig.getAttribute('data-frames'));
    this.img = fig.querySelector('img');
    this.cap = fig.querySelector('figcaption');
    this.i = 0;
    this.ready = [true];
    this.preloaded = false;
    this.manual = false;
    if (this.frames.length < 2) return;

    var title = fig.parentNode.querySelector('h3 a');
    var name = title ? title.textContent : 'game';

    var frame = fig.querySelector('.frame');
    frame.className += ' tap';
    frame.setAttribute('role', 'button');
    frame.setAttribute('tabindex', '0');
    frame.setAttribute('aria-label', 'Next picture of ' + name);
    frame.addEventListener('click', function () {
      self.step(1, true);
    });
    frame.addEventListener('keydown', function (e) {
      if (e.keyCode === 13 || e.keyCode === 32) {
        e.preventDefault();
        self.step(1, true);
      }
    });

    var pager = el('div', 'pager');
    var prev = el('button');
    prev.type = 'button';
    prev.setAttribute('aria-label', 'Previous picture of ' + name);
    prev.appendChild(chevron(true));
    prev.addEventListener('click', function () {
      self.step(-1, true);
    });
    var next = el('button');
    next.type = 'button';
    next.setAttribute('aria-label', 'Next picture of ' + name);
    next.appendChild(chevron(false));
    next.addEventListener('click', function () {
      self.step(1, true);
    });
    var dots = el('span', 'dots');
    dots.setAttribute('aria-hidden', 'true');
    this.dots = [];
    for (var i = 0; i < this.frames.length; i++) {
      var d = el('span', i === 0 ? 'dot on' : 'dot');
      this.dots.push(d);
      dots.appendChild(d);
    }
    pager.appendChild(prev);
    pager.appendChild(dots);
    pager.appendChild(next);
    fig.insertBefore(pager, this.cap);
    this.cap.setAttribute('aria-live', 'polite');
    shows.push(this);
  }

  Show.prototype.preload = function () {
    if (this.preloaded) return;
    this.preloaded = true;
    var self = this;
    for (var i = 1; i < this.frames.length; i++) {
      (function (n) {
        var im = new Image();
        im.onload = function () {
          self.ready[n] = true;
        };
        im.src = self.frames[n].src;
      })(i);
    }
  };

  Show.prototype.show = function (n) {
    var f = this.frames[n];
    this.dots[this.i].className = 'dot';
    this.i = n;
    this.dots[n].className = 'dot on';
    this.img.src = f.src;
    this.img.alt = f.caption;
    this.cap.textContent = f.caption;
  };

  Show.prototype.step = function (by, byHand) {
    var n = (this.i + by + this.frames.length) % this.frames.length;
    if (byHand) {
      this.manual = true;
      this.preload();
      noteInput();
    } else if (!this.ready[n]) {
      return; // wait for the picture rather than paint it in pieces
    }
    this.show(n);
  };

  Show.prototype.onScreen = function (margin) {
    var r = this.fig.getBoundingClientRect();
    var h = window.innerHeight || document.documentElement.clientHeight;
    return r.bottom > -margin && r.top < h + margin;
  };

  function moving() {
    return !userPaused && !idleStopped;
  }

  function updateButton() {
    if (!motionBtn) return;
    motionBtn.hidden = !shows.length;
    motionBtn.textContent = moving() ? 'Pause pictures' : 'Play pictures';
  }

  function noteInput() {
    lastInput = Date.now();
    if (idleStopped) {
      idleStopped = false;
      updateButton();
    }
  }

  function preloadNearby() {
    var h = window.innerHeight || 900;
    for (var i = 0; i < shows.length; i++) if (shows[i].onScreen(h)) shows[i].preload();
  }

  function tick() {
    if (!moving()) return;
    var now = Date.now();
    if (now - lastInput > IDLE_STOP_MS) {
      idleStopped = true;
      updateButton();
      return;
    }
    if (document.hidden || now - lastScroll < SCROLL_QUIET_MS) return;
    for (var i = 0; i < shows.length; i++) {
      var s = shows[i];
      if (!s.manual && s.onScreen(0)) s.step(1, false);
    }
    preloadNearby();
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

  var figs = document.querySelectorAll('.shots[data-frames]');
  for (var i = 0; i < figs.length; i++) new Show(figs[i]);

  if (motionBtn) {
    motionBtn.addEventListener('click', function () {
      if (moving()) {
        userPaused = true;
      } else {
        userPaused = false;
        idleStopped = false;
        lastInput = Date.now();
      }
      savePref();
      updateButton();
    });
  }
  document.getElementById('clear').addEventListener('click', clearGhosting);

  window.addEventListener(
    'scroll',
    function () {
      lastScroll = Date.now();
      noteInput();
    },
    { passive: true }
  );
  document.addEventListener('touchstart', noteInput, { passive: true });
  document.addEventListener('mousedown', noteInput);
  document.addEventListener('keydown', noteInput);

  updateButton();
  if (document.readyState === 'complete') preloadNearby();
  else window.addEventListener('load', preloadNearby);
  setInterval(tick, STEP_MS);
})();
