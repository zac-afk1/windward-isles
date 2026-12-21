/* Windward · world: islands shaped like the real Caribbean, coastlines, collision, pre-rendered island sprites */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const World = { islands: [] };

  /* ---------- polygon helpers (world units) ---------- */
  function polyArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }

  function polyCentroid(pts) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      const f = p.x * q.y - q.x * p.y;
      a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    if (Math.abs(a) < 1e-6) {
      let sx = 0, sy = 0;
      for (let i = 0; i < pts.length; i++) { sx += pts[i].x; sy += pts[i].y; }
      return { x: sx / pts.length, y: sy / pts.length };
    }
    return { x: cx / (3 * a), y: cy / (3 * a) };
  }

  function inPoly(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / l;
    t = W.clamp(t, 0, 1);
    return Math.hypot(px - ax - dx * t, py - ay - dy * t);
  }

  function distPoly(pts, x, y) {
    let m = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const d = distSeg(x, y, a.x, a.y, b.x, b.y);
      if (d < m) m = d;
    }
    return m;
  }

  function rayDist(pts, cx, cy, ang) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    let best = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ex = b.x - a.x, ey = b.y - a.y;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((a.x - cx) * ey - (a.y - cy) * ex) / den;
      const u = ((a.x - cx) * dy - (a.y - cy) * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t > best) best = t;
    }
    return best;
  }

  /* ---------- coastline radius lookup (render, mini map and checks use this) ---------- */
  const LUT = 180;
  World.coastR = function (isl, theta) {
    let a = theta % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    const f = a / (Math.PI * 2) * LUT;
    const i = Math.floor(f) % LUT, j = (i + 1) % LUT;
    return isl.rad[i] + (isl.rad[j] - isl.rad[i]) * (f - Math.floor(f));
  };

  /* ---------- island sprites ---------- */
  function makeIslandSprite(isl) {
    const SS = Math.min(1.5, 1280 / (isl.pad * 2));
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.max(8, Math.ceil(isl.pad * 2 * SS));
    const g = cv.getContext('2d');
    const c = cv.width / 2;
    const rng = W.rng(isl.seed * 31 + 5);
    const pts = isl.pts, n = pts.length, cx = isl.x, cy = isl.y;

    /* coastline scaled outward or inward around the centre */
    function path(scale) {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = c + (pts[i].x - cx) * scale * SS;
        const y = c + (pts[i].y - cy) * scale * SS;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
    }

    /* shallow turquoise water around the coast */
    const halo = [
      [1.10, 'rgba(64,188,202,0.14)'], [1.075, 'rgba(72,200,208,0.16)'],
      [1.05, 'rgba(82,208,210,0.22)'], [1.03, 'rgba(98,220,216,0.30)']
    ];
    for (let i = 0; i < halo.length; i++) { path(halo[i][0]); g.fillStyle = halo[i][1]; g.fill(); }

    /* wet sand, beach, then vegetation rings */
    path(1.012); g.fillStyle = '#c9a463'; g.fill();
    path(1.0); g.fillStyle = '#f0dda6'; g.fill();
    path(0.95); g.fillStyle = '#5aa64e'; g.fill();
    path(0.88); g.fillStyle = '#448f40'; g.fill();
    path(0.72); g.fillStyle = '#347c39'; g.fill();

    /* jungle interior on the big mainland coast */
    if (isl.mainland) {
      path(0.9); g.fillStyle = 'rgba(46,110,52,0.55)'; g.fill();
      path(0.8); g.fillStyle = 'rgba(40,98,48,0.5)'; g.fill();
    }

    /* trees: spread them inside the coast, density tied to the real area */
    const area = Math.abs(polyArea(pts));
    const treeCount = Math.round(W.clamp(area / 210, 10, isl.mainland ? 1500 : 1250));
    let made = 0;
    for (let tries = 0; made < treeCount && tries < treeCount * 4; tries++) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * isl.r;
      const qx = cx + Math.cos(a) * rr, qy = cy + Math.sin(a) * rr;
      if (!inPoly(pts, qx, qy)) continue;
      const x = c + (qx - cx) * 0.9 * SS, y = c + (qy - cy) * 0.9 * SS;
      const rad = (2.2 + rng() * 3.3) * SS;
      g.fillStyle = 'rgba(18,48,20,0.36)';
      g.beginPath(); g.arc(x + rad * 0.3, y + rad * 0.36, rad, 0, Math.PI * 2); g.fill();
      g.fillStyle = rng() < 0.5 ? '#2a6b2c' : '#378134';
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(150,208,116,0.42)';
      g.beginPath(); g.arc(x - rad * 0.3, y - rad * 0.3, rad * 0.45, 0, Math.PI * 2); g.fill();
      made++;
    }

    /* hills */
    const hr = Math.min(isl.r, 420);
    const hillCount = isl.mainland ? 2 : Math.max(1, Math.floor(isl.r / 90));
    for (let i = 0; i < hillCount; i++) {
      const a = rng() * Math.PI * 2;
      const rr = Math.sqrt(rng()) * hr * 0.5;
      const qx = cx + Math.cos(a) * rr, qy = cy + Math.sin(a) * rr;
      if (!inPoly(pts, qx, qy)) continue;
      const x = c + (qx - cx) * SS, y = c + (qy - cy) * SS;
      const rad = (hr * 0.1 + rng() * hr * 0.055) * SS;
      g.fillStyle = 'rgba(36,76,38,0.6)';
      g.beginPath(); g.ellipse(x + rad * 0.26, y + rad * 0.38, rad, rad * 0.7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5d9a4a';
      g.beginPath(); g.ellipse(x, y, rad, rad * 0.68, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#80b862';
      g.beginPath(); g.ellipse(x - rad * 0.2, y - rad * 0.18, rad * 0.55, rad * 0.36, 0, 0, Math.PI * 2); g.fill();
    }

    /* coast outline */
    path(1.0);
    g.strokeStyle = 'rgba(110,80,40,0.5)';
    g.lineWidth = 1.8 * SS;
    g.stroke();
    return cv;
  }

  /* ---------- build one island from its real outline ---------- */
  function buildIsland(def, k) {
    let pts = def.pts.map(function (p) {
      const w = W.geoToWorld(p[0], p[1]);
      return { x: w.x, y: w.y };
    });

    /* small islands are drawn a little larger so ships and ports fit near them */
    if (def.min) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        x0 = Math.min(x0, pts[i].x); x1 = Math.max(x1, pts[i].x);
        y0 = Math.min(y0, pts[i].y); y1 = Math.max(y1, pts[i].y);
      }
      const dim = Math.max(x1 - x0, y1 - y0);
      if (dim < def.min) {
        const f = def.min / dim;
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        pts = pts.map(function (p) { return { x: cx + (p.x - cx) * f, y: cy + (p.y - cy) * f }; });
      }
    }

    const c = polyCentroid(pts);
    /* the area centroid of a deeply curved coast can fall in the water: use the mean of the points then */
    let inside = inPoly(pts, c.x, c.y);
    if (!inside) {
      let sx = 0, sy = 0;
      for (let i = 0; i < pts.length; i++) { sx += pts[i].x; sy += pts[i].y; }
      c.x = sx / pts.length; c.y = sy / pts.length;
    }

    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, r = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d > r) r = d;
    }

    const isl = {
      id: def.id, name: def.name, mainland: !!def.mainland,
      pts: pts, x: c.x, y: c.y, r: r, pad: r * 1.11,
      bbox: { x0: x0, y0: y0, x1: x1, y1: y1 },
      seed: 300 + k * 17, port: null, ports: []
    };
    const rad = new Float32Array(LUT);
    for (let i = 0; i < LUT; i++) rad[i] = rayDist(pts, c.x, c.y, i / LUT * Math.PI * 2);
    isl.rad = rad;
    isl.sprite = makeIslandSprite(isl);
    return isl;
  }

  /* nearest point on the coast to (x, y), with the outward direction there */
  function coastNear(pts, x, y) {
    let best = null, bd = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x, dy = b.y - a.y;
      const l = dx * dx + dy * dy || 1;
      const t = W.clamp(((x - a.x) * dx + (y - a.y) * dy) / l, 0, 1);
      const px = a.x + dx * t, py = a.y + dy * t;
      const d = Math.hypot(x - px, y - py);
      if (d < bd) {
        bd = d;
        let nx = dy, ny = -dx;
        const nl = Math.hypot(nx, ny) || 1;
        nx /= nl; ny /= nl;
        best = { x: px, y: py, nx: nx, ny: ny };
      }
    }
    return best;
  }

  World.build = function () {
    World.islands = [];
    for (let i = 0; i < W.GEO.islands.length; i++) World.islands.push(buildIsland(W.GEO.islands[i], i));

    W.PORTS.forEach(function (p) {
      const isl = World.islands.filter(function (q) { return q.id === p.island; })[0];
      if (!isl) return;
      const cc = W.geoToWorld(W.GEO.cities[p.id][0], W.GEO.cities[p.id][1]);
      let cityPoint = cc;
      if (!inPoly(isl.pts, cc.x, cc.y)) {
        /* keep the city on its island even if the outline is very thin there */
        const near = coastNear(isl.pts, cc.x, cc.y);
        cityPoint = { x: near.x + (isl.x - near.x) * 0.12, y: near.y + (isl.y - near.y) * 0.12 };
      }
      const shore = coastNear(isl.pts, cityPoint.x, cityPoint.y);
      /* the normal must point out to sea */
      if (inPoly(isl.pts, shore.x + shore.nx * 6, shore.y + shore.ny * 6)) { shore.nx = -shore.nx; shore.ny = -shore.ny; }
      const ang = Math.atan2(shore.ny, shore.nx);

      /* pier a little off the beach, pushed further out if another shore is in the way */
      let off = 38, dock = { x: shore.x + shore.nx * off, y: shore.y + shore.ny * off };
      while (off < 160 && World.islandAt(dock.x, dock.y, 6)) {
        off += 12;
        dock = { x: shore.x + shore.nx * off, y: shore.y + shore.ny * off };
      }

      /* depth of land behind the shore, for the town */
      let depth = 0;
      for (let d = 4; d <= 260; d += 4) {
        if (!inPoly(isl.pts, shore.x - shore.nx * d, shore.y - shore.ny * d)) break;
        depth = d;
      }

      /* how much land lies along the shore on each side of the town */
      const tx = -shore.ny, ty = shore.nx;
      const midD = Math.min(depth * 0.3, 30);
      const mx = shore.x - shore.nx * midD, my = shore.y - shore.ny * midD;
      let spanL = 0, spanR = 0;
      for (let d = 4; d <= 220; d += 4) { if (!inPoly(isl.pts, mx + tx * d, my + ty * d)) break; spanL = d; }
      for (let d = 4; d <= 220; d += 4) { if (!inPoly(isl.pts, mx - tx * d, my - ty * d)) break; spanR = d; }

      /* where the town name plate sits: inland just behind the town */
      const labelBase = p.size === 'major' ? 182 : p.size === 'small' ? 112 : 146;
      let label = null;
      const tries = [Math.min(depth - 6, labelBase), depth - 10, depth * 0.6, 0];
      for (let i = 0; i < tries.length && !label; i++) {
        const d = Math.max(0, tries[i]);
        const lx = shore.x - shore.nx * d, ly = shore.y - shore.ny * d;
        if (inPoly(isl.pts, lx, ly)) label = { x: lx, y: ly };
      }
      if (!label) label = { x: isl.x, y: isl.y };

      p.isle = isl;
      isl.ports.push(p);
      if (!isl.port) isl.port = p;
      p.x = isl.x; p.y = isl.y; p.r = isl.r;
      p.dockAngle = ang;
      p.shore = { x: shore.x, y: shore.y };
      p.dock = dock;
      p.city = cityPoint;
      p.cityDir = depth;
      p.cityHalf = Math.min(spanL, spanR);
      p.label = label;
    });
  };

  /* Returns the island at (x, y), grown by margin, or null */
  World.islandAt = function (x, y, margin) {
    const m = margin || 0;
    for (let i = 0; i < World.islands.length; i++) {
      const isl = World.islands[i], b = isl.bbox;
      if (x < b.x0 - m || x > b.x1 + m || y < b.y0 - m || y > b.y1 + m) continue;
      if (inPoly(isl.pts, x, y)) return isl;
      if (m > 0 && distPoly(isl.pts, x, y) < m) return isl;
    }
    return null;
  };

  World.shallowAt = function (x, y) {
    return !!World.islandAt(x, y, 30);
  };

  /* Nearest shore point and outward normal for a world position */
  World.nearestShore = function (x, y) {
    let best = null;
    for (let i = 0; i < World.islands.length; i++) {
      const isl = World.islands[i];
      const b = isl.bbox;
      if (x < b.x0 - 40 || x > b.x1 + 40 || y < b.y0 - 40 || y > b.y1 + 40) continue;
      const near = coastNear(isl.pts, x, y);
      const d = Math.hypot(x - near.x, y - near.y);
      if (!best || d < best.dist) {
        let nx = near.nx, ny = near.ny;
        const tx = near.x + nx * 4, ty = near.y + ny * 4;
        if (inPoly(isl.pts, tx, ty)) { nx = -nx; ny = -ny; }
        best = { x: near.x, y: near.y, nx: nx, ny: ny, dist: d, inside: inPoly(isl.pts, x, y) };
      }
    }
    return best;
  };

  W.World = World;
})();