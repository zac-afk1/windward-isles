/* Windward · chart taps and sea routes: ports under a tap, courses that go around islands */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const Ch = {};

  /* The port whose pier or island is under a tapped world point, or null.
     Some islands carry two ports (Hispaniola): the nearest one to the tap wins. */
  Ch.portAt = function (wp) {
    let best = null, bd = 95;
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      const d = W.dist(wp.x, wp.y, p.dock.x, p.dock.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) return best;
    const isl = W.World.islandAt(wp.x, wp.y, 26);
    if (isl && isl.ports && isl.ports.length) {
      let near = isl.ports[0], nd = Infinity;
      for (let i = 0; i < isl.ports.length; i++) {
        const p = isl.ports[i];
        const d = W.dist(wp.x, wp.y, p.dock.x, p.dock.y);
        if (d < nd) { nd = d; near = p; }
      }
      return near;
    }
    return null;
  };

  /* ---------- route finder: a grid over the sea with A*, then straight legs ---------- */
  const CELL = 40, COLS = 130, ROWS = 90;
  const BLOCK = 46;      /* grid cells this close to land are closed to routes */
  const LEG = 22;        /* a straight leg keeps at least this far from land */
  const EDGE = 72;       /* routes stay off the edge of the chart */
  const DX = [1, -1, 0, 0, 1, 1, -1, -1];
  const DY = [0, 0, 1, -1, 1, -1, 1, -1];
  let grid = null, gScore = null, came = null, closed = null;
  const hI = [], hF = [];

  function ensureGrid() {
    if (grid) return;
    grid = new Uint8Array(COLS * ROWS);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
        const out = x < EDGE || y < EDGE || x > W.WORLD.w - EDGE || y > W.WORLD.h - EDGE;
        grid[r * COLS + c] = (out || W.World.islandAt(x, y, BLOCK)) ? 1 : 0;
      }
    }
    const N = COLS * ROWS;
    gScore = new Float32Array(N);
    came = new Int32Array(N);
    closed = new Uint8Array(N);
  }

  function hpush(i, f) {
    let k = hI.length;
    hI.push(i); hF.push(f);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hF[p] <= hF[k]) break;
      const ti = hI[p], tf = hF[p]; hI[p] = hI[k]; hF[p] = hF[k]; hI[k] = ti; hF[k] = tf;
      k = p;
    }
  }
  function hpop() {
    const top = hI[0];
    const li = hI.pop(), lf = hF.pop();
    if (hI.length) {
      hI[0] = li; hF[0] = lf;
      let k = 0;
      for (;;) {
        const l = k * 2 + 1, r = l + 1;
        let m = k;
        if (l < hI.length && hF[l] < hF[m]) m = l;
        if (r < hI.length && hF[r] < hF[m]) m = r;
        if (m === k) break;
        const ti = hI[m], tf = hF[m]; hI[m] = hI[k]; hF[m] = hF[k]; hI[k] = ti; hF[k] = tf;
        k = m;
      }
    }
    return top;
  }

  /* true when the straight leg a->b stays at least m away from land */
  function segClear(ax, ay, bx, by, m) {
    const d = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.ceil(d / 10));
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      if (W.World.islandAt(ax + (bx - ax) * k, ay + (by - ay) * k, m)) return false;
    }
    return true;
  }

  /* the nearest open grid cell that can be reached from (x, y) in a straight line */
  function nearestFree(x, y, conn) {
    const c0 = Math.floor(x / CELL), r0 = Math.floor(y / CELL);
    for (let ring = 0; ring <= 10; ring++) {
      let best = null, bd = Infinity;
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = c0 + dc, r = r0 + dr;
          if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
          if (grid[r * COLS + c]) continue;
          const cx = (c + 0.5) * CELL, cy = (r + 0.5) * CELL;
          if (!segClear(x, y, cx, cy, conn)) continue;
          const d = (cx - x) * (cx - x) + (cy - y) * (cy - y);
          if (d < bd) { bd = d; best = { c: c, r: r, x: cx, y: cy }; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  /* the nearest open grid cell, even when no straight line from (x, y) reaches it.
     Used for a ship that sits right beside a shore, where the connected search finds nothing. */
  function nearestFreeAny(x, y) {
    let best = null, bd = Infinity;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (grid[r * COLS + c]) continue;
        const cx = (c + 0.5) * CELL, cy = (r + 0.5) * CELL;
        const d = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (d < bd) { bd = d; best = { c: c, r: r, x: cx, y: cy }; }
      }
    }
    return best;
  }

  /* pull the grid path tight: keep only the corners that still need a turn */
  function smooth(pts) {
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = i + 1;
      for (let k = pts.length - 1; k > i + 1; k--) {
        if (segClear(pts[i].x, pts[i].y, pts[k].x, pts[k].y, LEG)) { j = k; break; }
      }
      out.push(pts[j]);
      i = j;
    }
    return out;
  }

  /* points from (sx, sy) to (gx, gy) in open water, or null when there is no way through */
  function findPath(sx, sy, gx, gy) {
    ensureGrid();
    const s = nearestFree(sx, sy, 14) || nearestFreeAny(sx, sy);
    const g = nearestFree(gx, gy, 10) || nearestFreeAny(gx, gy);
    if (!s || !g) return null;
    const si = s.r * COLS + s.c, gi = g.r * COLS + g.c;
    if (si === gi) return smooth([{ x: sx, y: sy }, { x: s.x, y: s.y }, { x: gx, y: gy }]);

    gScore.fill(Infinity); came.fill(-1); closed.fill(0);
    hI.length = 0; hF.length = 0;
    const h = function (c, r) {
      const dx = Math.abs(c - g.c), dy = Math.abs(r - g.r);
      return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
    };
    gScore[si] = 0;
    hpush(si, h(s.c, s.r));
    let found = false;
    while (hI.length) {
      const cur = hpop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === gi) { found = true; break; }
      const cc = cur % COLS, cr = (cur - cc) / COLS;
      for (let d = 0; d < 8; d++) {
        const dc = DX[d], dr = DY[d];
        const nc = cc + dc, nr = cr + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = nr * COLS + nc;
        if (grid[ni] || closed[ni]) continue;
        /* do not cut past a blocked corner */
        if (dc && dr && (grid[cr * COLS + nc] || grid[nr * COLS + cc])) continue;
        const ng = gScore[cur] + (dc && dr ? 1.4142 : 1);
        if (ng < gScore[ni]) {
          gScore[ni] = ng; came[ni] = cur;
          hpush(ni, ng + h(nc, nr));
        }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let cur = gi; cur !== -1; cur = came[cur]) cells.push(cur);
    cells.reverse();
    const pts = [{ x: sx, y: sy }];
    for (let i = 0; i < cells.length; i++) {
      const idx = cells[i], c = idx % COLS, r = (idx - c) / COLS;
      pts.push({ x: (c + 0.5) * CELL, y: (r + 0.5) * CELL });
    }
    pts.push({ x: gx, y: gy });
    return smooth(pts);
  }

  /* Open-water course to any sea point: { target, route }. Goes around islands in the way. */
  Ch.courseToPoint = function (pt, ship) {
    const gx = W.clamp(pt.x, EDGE + 6, W.WORLD.w - EDGE - 6);
    const gy = W.clamp(pt.y, EDGE + 6, W.WORLD.h - EDGE - 6);
    const goal = { x: gx, y: gy };
    let path = null;
    if (!W.World.islandAt(gx, gy, LEG) && segClear(ship.x, ship.y, gx, gy, LEG)) {
      path = [{ x: ship.x, y: ship.y }, goal];
    } else {
      path = findPath(ship.x, ship.y, gx, gy);
      if (!path || path.length < 2) path = [{ x: ship.x, y: ship.y }, goal];
    }
    return { target: path[1], route: path.slice(2) };
  };

  /* Course to a pier: { target, route, approach }. Goes around the island if land is in the way. */
  Ch.courseTo = function (port, ship) {
    const a = port.dockAngle;
    /* aim a little past the pier, in open water, so the ship stops inside trading range */
    const approach = { x: port.dock.x + Math.cos(a) * 30, y: port.dock.y + Math.sin(a) * 30 };
    const c = Ch.courseToPoint(approach, ship);
    return { target: c.target, route: c.route, approach: approach };
  };

  W.Chart = Ch;
})();
