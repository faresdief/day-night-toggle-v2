/* Day & Night toggle — theme, stars, keyboard and swipe. No dependencies. */
(function () {
  'use strict';

  var STORAGE_KEY = 'dnt:theme';
  var root = document.documentElement;
  var toggle = document.getElementById('toggle');
  var track = toggle.querySelector('.track');
  var thumb = toggle.querySelector('.thumb');
  var starsEl = document.getElementById('stars');
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  /* ---------- theme ---------- */

  function storedTheme() {
    try {
      var v = localStorage.getItem(STORAGE_KEY);
      return v === 'day' || v === 'night' ? v : null;
    } catch (e) {
      return null;
    }
  }

  function remember(theme) {
    try { localStorage.setItem(STORAGE_KEY, theme); } catch (e) { /* private mode */ }
  }

  function isNight() {
    return root.getAttribute('data-theme') === 'night';
  }

  function paint(theme) {
    var night = theme === 'night';
    root.setAttribute('data-theme', theme);
    toggle.setAttribute('aria-checked', night ? 'true' : 'false');
    toggle.setAttribute('aria-label', night ? 'Night mode, on' : 'Night mode, off');
    if (themeMeta) themeMeta.setAttribute('content', night ? '#06070f' : '#f7f5f0');
    clearDrag();
  }

  function setTheme(theme, opts) {
    paint(theme);
    if (!opts || opts.save !== false) remember(theme);
  }

  function flip() {
    setTheme(isNight() ? 'day' : 'night');
  }

  // Follow the system only while the visitor has not made a choice.
  var onSystemChange = function (e) {
    if (!storedTheme()) paint(e.matches ? 'night' : 'day');
  };
  if (systemDark.addEventListener) systemDark.addEventListener('change', onSystemChange);
  else if (systemDark.addListener) systemDark.addListener(onSystemChange);

  /* ---------- pointer: tap and swipe ---------- */

  var dragging = false;
  var startX = 0;
  var lastX = 0;
  var travel = 0;
  var swipedAt = 0;

  function geometry() {
    var trackW = track.offsetWidth;
    var thumbW = thumb.offsetWidth;
    var pad = parseFloat(getComputedStyle(thumb).left) || 4;
    travel = Math.max(0, trackW - pad * 2 - thumbW);
    return { pad: pad };
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function clearDrag() {
    track.classList.remove('is-dragging');
    thumb.style.transform = '';
  }

  toggle.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    dragging = true;
    startX = lastX = e.clientX;
    geometry();
    if (toggle.setPointerCapture) {
      try { toggle.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });

  toggle.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - startX;
    lastX = e.clientX;
    if (Math.abs(dx) < 3) return;
    track.classList.add('is-dragging');
    var base = isNight() ? 0 : travel;
    thumb.style.transform = 'translate3d(' + clamp(base + dx, 0, travel) + 'px, 0, 0)';
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    var dx = e.clientX - startX;
    var passed = Math.abs(dx) > Math.max(22, travel * 0.32);
    if (passed && ((!isNight() && dx < 0) || (isNight() && dx > 0))) {
      swipedAt = Date.now();
      flip();
    }
    clearDrag();
  }

  toggle.addEventListener('pointerup', endDrag);
  toggle.addEventListener('pointercancel', function () {
    dragging = false;
    clearDrag();
  });

  toggle.addEventListener('click', function () {
    // A swipe already flipped the switch; don't flip it back.
    if (Date.now() - swipedAt < 400) return;
    flip();
  });

  /* ---------- keyboard ---------- */

  toggle.addEventListener('keydown', function (e) {
    var key = e.key;
    if (key === 'ArrowLeft' || key === 'ArrowUp') {
      e.preventDefault();
      setTheme('day');
    } else if (key === 'ArrowRight' || key === 'ArrowDown') {
      e.preventDefault();
      setTheme('night');
    }
    // Space and Enter are handled by the native button click.
  });

  /* ---------- stars ---------- */

  var LAYERS = [
    { count: 70, dur: '190s', dx: '34px', dy: '-24px', size: [0.8, 1.4], opacity: [0.25, 0.55], twinkle: 0.25 },
    { count: 56, dur: '130s', dx: '-46px', dy: '26px', size: [1.0, 1.9], opacity: [0.40, 0.80], twinkle: 0.35 },
    { count: 40, dur: '85s', dx: '26px', dy: '40px', size: [1.4, 2.6], opacity: [0.60, 1.00], twinkle: 0.50 }
  ];

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function buildStars() {
    if (!starsEl) return;
    var frag = document.createDocumentFragment();

    LAYERS.forEach(function (layer) {
      var group = document.createElement('div');
      group.className = 'stars__layer';
      group.style.setProperty('--dur', layer.dur);
      group.style.setProperty('--dx', layer.dx);
      group.style.setProperty('--dy', layer.dy);

      for (var i = 0; i < layer.count; i++) {
        var star = document.createElement('span');
        star.className = 'star';
        star.style.setProperty('--x', rand(0, 100).toFixed(2) + '%');
        star.style.setProperty('--y', rand(0, 100).toFixed(2) + '%');
        star.style.setProperty('--s', rand(layer.size[0], layer.size[1]).toFixed(2) + 'px');
        star.style.setProperty('--o', rand(layer.opacity[0], layer.opacity[1]).toFixed(2));
        if (Math.random() < layer.twinkle) {
          star.className = 'star star--twinkle';
          star.style.setProperty('--tw', rand(3.5, 8).toFixed(1) + 's');
          star.style.setProperty('--td', rand(-8, 0).toFixed(1) + 's');
        }
        group.appendChild(star);
      }

      frag.appendChild(group);
    });

    starsEl.appendChild(frag);
  }

  /* ---------- go ---------- */

  buildStars();
  paint(root.getAttribute('data-theme') === 'night' ? 'night' : 'day');

  window.addEventListener('resize', function () {
    if (!dragging) clearDrag();
  });
})();
