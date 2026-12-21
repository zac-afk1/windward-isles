/* Windward · small shared helpers */
(function () {
  'use strict';
  const W = (window.W = window.W || {});

  W.isTextEntryTarget = function (el) {
    if (!el) return false;
    try {
      if (el.isContentEditable) return true;
      let node = el;
      while (node && node !== document.body && node !== document.documentElement) {
        const tag = (node.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
        if (node.isContentEditable) return true;
        if (node.getAttribute && node.getAttribute('contenteditable') !== null && node.getAttribute('contenteditable') !== 'false') return true;
        node = node.parentElement;
      }
    } catch (e) {}
    return false;
  };

  W.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  W.lerp = function (a, b, t) { return a + (b - a) * t; };
  W.dist = function (ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); };

  W.normAngle = function (a) {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  };
  W.angleDiff = function (from, to) { return W.normAngle(to - from); };

  /* Deterministic pseudo random generator (mulberry32 style) */
  W.rng = function (seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  W.fmt = function (n) {
    return Math.round(n).toLocaleString('en-US');
  };

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  /* Day 0 = 12 May 1665. Months are 30 days, years 360 days. */
  W.dateString = function (day) {
    const abs = 1665 * 360 + 4 * 30 + 11 + Math.floor(day);
    const year = Math.floor(abs / 360);
    const rem = abs % 360;
    const month = Math.floor(rem / 30);
    const dom = (rem % 30) + 1;
    return dom + ' ' + MONTHS[month] + ' ' + year;
  };

  W.windDir = function (clock) {
    return -1.0 + 0.045 * clock + 0.85 * Math.sin(clock * 0.032);
  };

  /* Rounded rectangle path (works on every browser) */
  W.rr = function (ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  };
})();
