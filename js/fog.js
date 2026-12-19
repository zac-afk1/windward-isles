/* Windward · chart fog: water stays under cloud until the ship sails near it */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const F = { CELL: 100, R: 300 };

  F.cols = Math.ceil(W.WORLD.w / F.CELL);
  F.rows = Math.ceil(W.WORLD.h / F.CELL);
  const N = F.cols * F.rows;
  const LS = 0.15;            /* cloud picture: pixels per world unit */
  let puff = null;

  F.create = function () {
    return { cells: new Uint8Array(N), version: 0, layer: null, lv: -1, lt: 0, lx: -99999, ly: -99999, fresh: true };
  };

  function cellIndex(x, y) {
    const cx = W.clamp(Math.floor(x / F.CELL), 0, F.cols - 1);
    const cy = W.clamp(Math.floor(y / F.CELL), 0, F.rows - 1);
    return cy * F.cols + cx;
  }

  F.isKnown = function (st, x, y) {
    return !!(st && st.fog && st.fog.cells[cellIndex(x, y)]);
  };

  function revealAround(f, x, y, r) {
    const r2 = r * r;
    const c0 = Math.max(0, Math.floor((x - r) / F.CELL)), c1 = Math.min(F.cols - 1, Math.floor((x + r) / F.CELL));
    const r0 = Math.max(0, Math.floor((y - r) / F.CELL)), r1 = Math.min(F.rows - 1, Math.floor((y + r) / F.CELL));
    let changed = false;
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        const i = cy * F.cols + cx;
        if (f.cells[i]) continue;
        const dx = cx * F.CELL + F.CELL / 2 - x, dy = cy * F.CELL + F.CELL / 2 - y;
        if (dx * dx + dy * dy <= r2) { f.cells[i] = 1; changed = true; }
      }
    }
    return changed;
  }

  /* Chart every cell within R of the ship. Safe to call every frame. */
  F.tick = function (st) {
    if (!st || !st.ship) return;
    if (!st.fog) st.fog = F.create();
    const f = st.fog, s = st.ship;
    if (Math.abs(s.x - f.lx) < 16 && Math.abs(s.y - f.ly) < 16) return;
    const first = !!f.fresh;
    f.fresh = false;
    f.lx = s.x; f.ly = s.y;
    let changed = revealAround(f, s.x, s.y, F.R);
    /* when a voyage starts to chart water, chart the whole home port island as well */
    if (first) {
      for (let i = 0; i < W.PORTS.length; i++) {
        const p = W.PORTS[i];
        if (Math.hypot(p.x - s.x, p.y - s.y) < 800 && revealAround(f, p.x, p.y, 560)) changed = true;
      }
    }
    if (changed) f.version++;
  };

  F.save = function (st) {
    if (!st || !st.fog) return null;
    const c = st.fog.cells;
    let out = '';
    for (let i = 0; i < N; i++) out += c[i] ? '1' : '0';
    return out;
  };

  F.load = function (st, data) {
    st.fog = F.create();
    if (typeof data === 'string' && data.length === N) {
      for (let i = 0; i < N; i++) if (data.charCodeAt(i) === 49) st.fog.cells[i] = 1;
      st.fog.version = 1;
      st.fog.fresh = false;
    }
    /* older saves have no fog data: tick() charts the water near the ship */
  };

  function makePuff() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    const g = cv.getContext('2d');
    const gr = g.createRadialGradient(48, 44, 4, 48, 48, 46);
    gr.addColorStop(0, 'rgba(250,252,255,0.95)');
    gr.addColorStop(0.5, 'rgba(236,241,246,0.78)');
    gr.addColorStop(0.82, 'rgba(222,230,238,0.34)');
    gr.addColorStop(1, 'rgba(214,224,234,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(48, 48, 46, 0, Math.PI * 2); g.fill();
    return cv;
  }

  /* A picture of the clouds, cached until the ship charts new water */
  F.layer = function (st) {
    const f = st && st.fog;
    if (!f) return null;
    const now = Date.now();
    if (f.layer && (f.lv === f.version || now - f.lt < 280)) return f.layer;
    if (!puff) puff = makePuff();
    let cv = f.layer;
    if (!cv) cv = f.layer = document.createElement('canvas');
    const pw = Math.round(W.WORLD.w * LS), ph = Math.round(W.WORLD.h * LS);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const g = cv.getContext('2d');
    g.clearRect(0, 0, pw, ph);
    const cs = F.CELL * LS;
    g.fillStyle = 'rgba(203,215,227,0.97)';
    for (let cy = 0; cy < F.rows; cy++) {
      for (let cx = 0; cx < F.cols; cx++) {
        if (f.cells[cy * F.cols + cx]) continue;
        g.fillRect(Math.floor(cx * cs) - 1, Math.floor(cy * cs) - 1, cs + 2, cs + 2);
      }
    }
    for (let cy = 0; cy < F.rows; cy++) {
      for (let cx = 0; cx < F.cols; cx++) {
        if (f.cells[cy * F.cols + cx]) continue;
        const rng = W.rng(cx * 7919 + cy * 104729 + 13);
        for (let k = 0; k < 3; k++) {
          const x = (cx + 0.5 + (rng() - 0.5) * 1.1) * cs;
          const y = (cy + 0.5 + (rng() - 0.5) * 1.1) * cs;
          const size = cs * (1.9 + rng() * 1.5);
          g.drawImage(puff, x - size / 2, y - size / 2, size, size);
        }
      }
    }
    f.lv = f.version;
    f.lt = now;
    return cv;
  };

  W.Fog = F;
})();
