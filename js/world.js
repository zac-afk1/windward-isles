/* Windward · world: islands, coastlines, collision, pre-rendered island sprites */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const World = { islands: [] };

  function harmonics(seed) {
    const rng = W.rng(seed * 7919 + 17);
    return [
      [2, 0.05 + rng() * 0.06, rng() * 6.28],
      [3, 0.04 + rng() * 0.04, rng() * 6.28],
      [5, 0.02 + rng() * 0.025, rng() * 6.28],
      [7, 0.010 + rng() * 0.012, rng() * 6.28]
    ];
  }

  World.coastR = function (isl, theta) {
    let r = 1;
    const h = isl.h;
    for (let i = 0; i < h.length; i++) r += h[i][1] * Math.sin(h[i][0] * theta + h[i][2]);
    return isl.r * r;
  };

  function makeIslandSprite(isl) {
    const SS = 1.5;
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.ceil(isl.pad * 2 * SS);
    const g = cv.getContext('2d');
    const c = cv.width / 2;
    const s = SS;
    const rng = W.rng(isl.seed * 31 + 5);

    /* shallow turquoise water halo */
    const halo = g.createRadialGradient(c, c, isl.r * 0.84 * s, c, c, isl.r * 1.53 * s);
    halo.addColorStop(0, 'rgba(92,218,214,0.52)');
    halo.addColorStop(0.45, 'rgba(64,188,202,0.30)');
    halo.addColorStop(1, 'rgba(40,150,180,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(c, c, isl.r * 1.53 * s, 0, Math.PI * 2);
    g.fill();

    const poly = function (scale, n) {
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = World.coastR(isl, a) * scale * s;
        const x = c + Math.cos(a) * r;
        const y = c + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
    };

    /* foam, wet sand, beach */
    poly(1.085, 90); g.strokeStyle = 'rgba(255,255,255,0.42)'; g.lineWidth = 3 * s; g.stroke();
    poly(1.05, 90); g.fillStyle = '#c9a463'; g.fill();
    poly(1.0, 90); g.fillStyle = '#f0dda6'; g.fill();

    /* vegetation rings */
    poly(0.86, 90); g.fillStyle = '#55a24a'; g.fill();
    poly(0.75, 90); g.fillStyle = '#3f8c3d'; g.fill();
    poly(0.56, 90); g.fillStyle = '#327b38'; g.fill();

    /* trees */
    const treeCount = Math.round((isl.r * isl.r) / 125);
    for (let i = 0; i < treeCount; i++) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * World.coastR(isl, a) * 0.8 * s;
      const x = c + Math.cos(a) * rr;
      const y = c + Math.sin(a) * rr;
      const rad = (2.2 + rng() * 3.3) * s;
      g.fillStyle = 'rgba(18,48,20,0.36)';
      g.beginPath(); g.arc(x + rad * 0.3, y + rad * 0.36, rad, 0, Math.PI * 2); g.fill();
      g.fillStyle = rng() < 0.5 ? '#2a6b2c' : '#378134';
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(150,208,116,0.42)';
      g.beginPath(); g.arc(x - rad * 0.3, y - rad * 0.3, rad * 0.45, 0, Math.PI * 2); g.fill();
    }

    /* hills */
    const hillCount = Math.max(1, Math.floor(isl.r / 72));
    for (let i = 0; i < hillCount; i++) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * isl.r * 0.32 * s;
      const x = c + Math.cos(a) * rr;
      const y = c + Math.sin(a) * rr;
      const rad = (isl.r * 0.1 + rng() * isl.r * 0.055) * s;
      g.fillStyle = 'rgba(36,76,38,0.6)';
      g.beginPath(); g.ellipse(x + rad * 0.26, y + rad * 0.38, rad, rad * 0.7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5d9a4a';
      g.beginPath(); g.ellipse(x, y, rad, rad * 0.68, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#80b862';
      g.beginPath(); g.ellipse(x - rad * 0.2, y - rad * 0.18, rad * 0.55, rad * 0.36, 0, 0, Math.PI * 2); g.fill();
    }

    /* coast outline */
    poly(1.0, 90);
    g.strokeStyle = 'rgba(110,80,40,0.5)';
    g.lineWidth = 1.8 * s;
    g.stroke();
    return cv;
  }

  World.build = function () {
    World.islands = [];
    const defs = W.PORTS.map(function (p) {
      return { port: p, x: p.x, y: p.y, r: p.r, seed: p.seed };
    }).concat(W.ISLETS.map(function (it, k) {
      return { port: null, x: it.x, y: it.y, r: it.r, seed: 900 + k * 13 };
    }));

    for (let i = 0; i < defs.length; i++) {
      const isl = defs[i];
      isl.h = harmonics(isl.seed);
      isl.pad = isl.r * 1.56;
      isl.sprite = makeIslandSprite(isl);
      World.islands.push(isl);
      if (isl.port) {
        const p = isl.port;
        p.isle = isl;
        const cr = World.coastR(isl, p.dockAngle);
        p.shore = { x: isl.x + Math.cos(p.dockAngle) * cr, y: isl.y + Math.sin(p.dockAngle) * cr };
        p.dock = { x: isl.x + Math.cos(p.dockAngle) * (cr + 38), y: isl.y + Math.sin(p.dockAngle) * (cr + 38) };
      }
    }
  };

  /* Returns the island at (x, y), grown by margin, or null */
  World.islandAt = function (x, y, margin) {
    const m = margin || 0;
    for (let i = 0; i < World.islands.length; i++) {
      const isl = World.islands[i];
      const dx = x - isl.x, dy = y - isl.y;
      const lim = isl.r * 1.3 + m;
      if (dx * dx + dy * dy > lim * lim) continue;
      const a = Math.atan2(dy, dx);
      if (Math.hypot(dx, dy) < World.coastR(isl, a) + m) return isl;
    }
    return null;
  };

  World.shallowAt = function (x, y) {
    for (let i = 0; i < World.islands.length; i++) {
      const isl = World.islands[i];
      const dx = x - isl.x, dy = y - isl.y;
      const lim = isl.r * 1.3 + 34;
      if (dx * dx + dy * dy > lim * lim) continue;
      const a = Math.atan2(dy, dx);
      if (Math.hypot(dx, dy) < World.coastR(isl, a) + 30) return true;
    }
    return false;
  };

  W.World = World;
})();
