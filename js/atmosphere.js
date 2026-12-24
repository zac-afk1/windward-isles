/* Windward · living atmosphere layer over the sea.
   Wraps W.Render.render: calls the earlier renderers, then draws soft cloud shadows,
   shore mist, sun glints, a few gulls, the odd wake dash and a light haze near the top.
   Every motion runs on st.clock (game time), so a pause freezes the layer normally.
   Only draws while sailing on the main game view, and stays extra calm in battles. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  if (!W.Render || typeof W.Render.render !== 'function') return;

  const TAU = Math.PI * 2;

  /* caps: every pool is fixed in size so the layer stays light on a phone */
  const MAX_SHADOWS = 12;
  const SHADOW_TILE = 2800;       /* shadows wrap inside this world-space square */
  const MAX_GLINTS = 22;
  const MAX_GROUPS = 3;
  const GULLS_PER_GROUP = 5;
  const MAX_DASHES = 2;
  const TOP_CLOUDS = 4;
  const SPRAY_BUDGET = 36;

  const A = {
    ready: false,
    g: null,
    shadowSpr: null, mistSpr: null, starSpr: null, cloudSpr: null,
    shadows: [], glints: [], groups: [], dashes: [], top: [],
    spray: null, sprayFor: null,
    lastGt: null, overlayT: -9999, overlayShown: false,
    gullT: 0.2, dashT: 6, warned: false
  };

  /* ---------- small deterministic random for the fixed layout ---------- */
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- pre-rendered soft sprites (no blur or shadow calls per frame) ---------- */
  function buildShadowSprite() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 96;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(48, 48, 3, 48, 48, 47);
    gr.addColorStop(0, 'rgba(4,20,32,0.95)');
    gr.addColorStop(0.55, 'rgba(4,20,32,0.55)');
    gr.addColorStop(1, 'rgba(4,20,32,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 96, 96);
    return cv;
  }

  function buildMistSprite() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(32, 32, 1, 32, 32, 31);
    gr.addColorStop(0, 'rgba(230,247,253,0.9)');
    gr.addColorStop(0.5, 'rgba(214,240,250,0.36)');
    gr.addColorStop(1, 'rgba(214,240,250,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 64, 64);
    return cv;
  }

  function buildStarSprite() {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 48;
    const c = cv.getContext('2d');
    const gr = c.createRadialGradient(24, 24, 0, 24, 24, 11);
    gr.addColorStop(0, 'rgba(255,248,226,1)');
    gr.addColorStop(0.4, 'rgba(255,234,176,0.55)');
    gr.addColorStop(1, 'rgba(255,234,176,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 48, 48);
    c.globalCompositeOperation = 'lighter';
    const h = c.createLinearGradient(0, 24, 48, 24);
    h.addColorStop(0, 'rgba(255,240,200,0)');
    h.addColorStop(0.5, 'rgba(255,244,214,0.9)');
    h.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = h;
    c.fillRect(0, 22.7, 48, 2.6);
    const v = c.createLinearGradient(24, 0, 24, 48);
    v.addColorStop(0, 'rgba(255,240,200,0)');
    v.addColorStop(0.5, 'rgba(255,244,214,0.9)');
    v.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = v;
    c.fillRect(22.7, 0, 2.6, 48);
    return cv;
  }

  function buildCloudSprite(rand) {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 108;
    const c = cv.getContext('2d');
    for (let i = 0; i < 7; i++) {
      const px = 44 + rand() * 168;
      const py = 48 + (rand() - 0.5) * 26;
      const r = 26 + rand() * 26;
      const gr = c.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, 'rgba(242,249,252,0.5)');
      gr.addColorStop(0.55, 'rgba(232,244,250,0.22)');
      gr.addColorStop(1, 'rgba(232,244,250,0)');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(px, py, r, 0, TAU);
      c.fill();
    }
    return cv;
  }

  /* ---------- init: layout and sprites (once) ---------- */
  function init() {
    if (A.ready) return;
    const rnd = makeRng(1665);
    for (let i = 0; i < MAX_SHADOWS; i++) {
      A.shadows.push({
        bx: rnd() * SHADOW_TILE, by: rnd() * SHADOW_TILE,
        rx: 140 + rnd() * 180, ry: 80 + rnd() * 100,
        sp: 9 + rnd() * 10, ph: rnd() * TAU,
        a: 0.05 + rnd() * 0.045
      });
    }
    for (let i = 0; i < MAX_GLINTS; i++) {
      A.glints.push({ on: false, x: 0, y: 0, t: 0, dur: 1, size: 12, a: 0.4, ph: 0, fq: 2.5 });
    }
    for (let i = 0; i < MAX_GROUPS; i++) {
      const gulls = [];
      for (let j = 0; j < GULLS_PER_GROUP; j++) {
        gulls.push({ ox: 0, oy: 0, ph: 0, flap: 0, fl: 2, glide: 0, sc: 1 });
      }
      A.groups.push({ on: false, cx: 0, cy: 0, rad: 60, a0: 0, omega: 0, x: 0, y: 0, dir: 0, t: 0, dur: 1, n: 0, gulls: gulls });
    }
    for (let i = 0; i < MAX_DASHES; i++) {
      A.dashes.push({ on: false, x: 0, y: 0, ang: 0, sp: 0, t: 0, dur: 1 });
    }
    for (let i = 0; i < TOP_CLOUDS; i++) {
      A.top.push({
        x: rnd(), y: -42 + rnd() * 62, w: 250 + rnd() * 230, h: 108 + rnd() * 58,
        sp: 3 + rnd() * 6, a: 0.045 + rnd() * 0.03, spr: i % 3
      });
    }
    A.shadowSpr = buildShadowSprite();
    A.mistSpr = buildMistSprite();
    A.starSpr = buildStarSprite();
    A.cloudSpr = [buildCloudSprite(makeRng(11)), buildCloudSprite(makeRng(29)), buildCloudSprite(makeRng(47))];
    A.ready = true;
  }

  /* shore spray spots for each island, rebuilt only if the island list changes */
  function buildSpray() {
    const world = W.World;
    const isl = (world && world.islands) || [];
    const out = [];
    for (let i = 0; i < isl.length; i++) {
      const rr = makeRng(900 + i * 31);
      const n = isl[i].pad > 900 ? 12 : 9;
      const pts = [];
      for (let j = 0; j < n; j++) {
        pts.push({
          ang: (j / n) * TAU + (rr() - 0.5) * 0.5,
          ph: rr(), sp: 0.05 + rr() * 0.05, size: 24 + rr() * 22
        });
      }
      out.push(pts);
    }
    A.spray = out;
    A.sprayFor = isl;
  }

  /* ---------- pools: spawn helpers ---------- */
  function spawnGlint(st, cam, halfW, halfH) {
    const ship = st.ship;
    const pirates = (st.pirates && st.pirates.list) || [];
    for (let i = 0; i < A.glints.length; i++) {
      const gl = A.glints[i];
      if (gl.on) continue;
      for (let tr = 0; tr < 4; tr++) {
        const x = cam.x + (Math.random() * 2 - 1) * halfW * 0.92;
        const y = cam.y + (Math.random() * 2 - 1) * halfH * 0.92;
        if (W.World && typeof W.World.islandAt === 'function' && W.World.islandAt(x, y, -8)) continue;
        if (ship && Math.abs(x - ship.x) < 58 && Math.abs(y - ship.y) < 58) continue;
        let bad = false;
        for (let j = 0; j < pirates.length; j++) {
          const p = pirates[j];
          if (p && Math.abs(x - p.x) < 72 && Math.abs(y - p.y) < 72) { bad = true; break; }
        }
        if (bad) continue;
        gl.on = true; gl.x = x; gl.y = y; gl.t = 0;
        gl.dur = 1.6 + Math.random() * 2.6;
        gl.size = 9 + Math.random() * 9;
        gl.a = 0.32 + Math.random() * 0.28;
        gl.ph = Math.random() * TAU;
        gl.fq = 2 + Math.random() * 2.4;
        return;
      }
      return;
    }
  }

  function spawnDash(st, cam, halfW, halfH, wind) {
    const ship = st.ship;
    if (!ship) return;
    for (let i = 0; i < A.dashes.length; i++) {
      const d = A.dashes[i];
      if (d.on) continue;
      for (let tr = 0; tr < 6; tr++) {
        const ang = Math.random() * TAU;
        const dist = 240 + Math.random() * 190;
        const x = ship.x + Math.cos(ang) * dist;
        const y = ship.y + Math.sin(ang) * dist;
        if (x < cam.x - halfW + 40 || x > cam.x + halfW - 40 || y < cam.y - halfH + 40 || y > cam.y + halfH - 40) continue;
        if (W.World && typeof W.World.islandAt === 'function' && W.World.islandAt(x, y, 10)) continue;
        const sp = 62 + Math.random() * 40;
        const dur = 1.7 + Math.random() * 0.9;
        const dir = wind + (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.8;
        const ex = x + Math.cos(dir) * sp * dur;
        const ey = y + Math.sin(dir) * sp * dur;
        if (ex < cam.x - halfW + 20 || ex > cam.x + halfW - 20 || ey < cam.y - halfH + 20 || ey > cam.y + halfH - 20) continue;
        d.on = true; d.x = x; d.y = y; d.ang = dir; d.sp = sp; d.t = 0; d.dur = dur;
        return;
      }
      return;
    }
  }

  function groupNear(x, y, skip) {
    for (let i = 0; i < A.groups.length; i++) {
      const g = A.groups[i];
      if (!g.on || g === skip) continue;
      if (Math.abs(g.cx - x) < 150 && Math.abs(g.cy - y) < 120) return true;
    }
    return false;
  }

  function spawnGroup(st, cam, vx0, vx1, vy0, vy1) {
    const world = W.World;
    if (!world || typeof world.nearestShore !== 'function') return;
    const ship = st.ship;
    for (let gi = 0; gi < A.groups.length; gi++) {
      const grp = A.groups[gi];
      if (grp.on) continue;
      let spot = null;
      for (let tr = 0; tr < 7 && !spot; tr++) {
        const px = vx0 + Math.random() * (vx1 - vx0);
        const py = vy0 + Math.random() * (vy1 - vy0);
        if (typeof world.islandAt === 'function' && world.islandAt(px, py, 0)) continue;
        const ns = world.nearestShore(px, py);
        if (!ns || ns.dist > 170 || ns.dist < 8) continue;
        const off = 40 + Math.random() * 70;
        const x = ns.x + ns.nx * off, y = ns.y + ns.ny * off;
        if (x < vx0 + 100 || x > vx1 - 100 || y < vy0 + 70 || y > vy1 - 70) continue;
        if (ship && Math.hypot(x - ship.x, y - ship.y) < 60) continue;
        if (groupNear(x, y, grp)) continue;
        spot = { x: x, y: y };
      }
      /* fallback: a visible port pier is always a good spot for gulls */
      if (!spot) {
        const ports = W.PORTS || [];
        for (let pi = 0; pi < ports.length && !spot; pi++) {
          const p = ports[pi];
          if (!p || !p.dock || !isFinite(p.dock.x) || !isFinite(p.dockAngle)) continue;
          const off = 120 + Math.random() * 80;
          const x = p.dock.x + Math.cos(p.dockAngle) * off;
          const y = p.dock.y + Math.sin(p.dockAngle) * off;
          if (x < vx0 + 100 || x > vx1 - 100 || y < vy0 + 70 || y > vy1 - 70) continue;
          if (ship && Math.hypot(x - ship.x, y - ship.y) < 55) continue;
          if (groupNear(x, y, grp)) continue;
          spot = { x: x, y: y };
        }
      }
      if (!spot) return;
      grp.on = true; grp.cx = spot.x; grp.cy = spot.y;
      grp.rad = 40 + Math.random() * 56;
      grp.a0 = Math.random() * TAU;
      grp.omega = (Math.random() < 0.5 ? 1 : -1) * (0.22 + Math.random() * 0.2);
      grp.x = spot.x; grp.y = spot.y; grp.dir = 0;
      grp.t = 0; grp.dur = 11 + Math.random() * 6;
      grp.n = 3 + Math.floor(Math.random() * 2);
      for (let j = 0; j < GULLS_PER_GROUP; j++) {
        const gl = grp.gulls[j];
        gl.ox = (Math.random() - 0.5) * 84;
        gl.oy = (Math.random() - 0.5) * 52;
        gl.ph = Math.random() * TAU;
        gl.flap = Math.random() * TAU;
        gl.fl = 1.8 + Math.random() * 0.9;
        gl.glide = Math.random() * TAU;
        gl.sc = 0.82 + Math.random() * 0.36;
      }
      return;
    }
  }

  /* ---------- world-space layer ---------- */
  function drawWorld(g, st, gt, gdt, view, cam, scale, calm, battle) {
    const halfW = view.w / 2 / scale, halfH = view.h / 2 / scale;
    const vx0 = cam.x - halfW, vx1 = cam.x + halfW, vy0 = cam.y - halfH, vy1 = cam.y + halfH;
    const wind = (st.wind && isFinite(st.wind.dir)) ? st.wind.dir : 0.3;
    const wx = Math.cos(wind), wy = Math.sin(wind);
    const ship = st.ship;
    const world = W.World;
    let i, j;

    /* 1. soft cloud shadows sliding over the water */
    const tile = SHADOW_TILE;
    for (i = 0; i < A.shadows.length; i++) {
      const s = A.shadows[i];
      let dx = s.bx + wx * s.sp * gt + Math.sin(gt * 0.07 + s.ph) * 38 - cam.x;
      let dy = s.by + wy * s.sp * gt + Math.cos(gt * 0.05 + s.ph) * 26 - cam.y;
      dx -= tile * Math.round(dx / tile);
      dy -= tile * Math.round(dy / tile);
      const x = cam.x + dx, y = cam.y + dy;
      const rx = s.rx * (1 + 0.06 * Math.sin(gt * 0.1 + s.ph));
      if (x + rx < vx0 || x - rx > vx1 || y + rx < vy0 || y - rx > vy1) continue;
      const ry = s.ry * (1 + 0.06 * Math.cos(gt * 0.08 + s.ph));
      g.globalAlpha = s.a * calm;
      g.save();
      g.translate(x, y);
      g.rotate(wind);
      g.drawImage(A.shadowSpr, -rx, -ry, rx * 2, ry * 2);
      g.restore();
    }
    g.globalAlpha = 1;

    /* 2. light spray and mist along the shorelines */
    if (world && world.islands && typeof world.coastR === 'function') {
      if (A.sprayFor !== world.islands) buildSpray();
      const isl = world.islands, spray = A.spray;
      let budget = SPRAY_BUDGET;
      for (i = 0; i < isl.length && budget > 0; i++) {
        const is = isl[i], pts = spray[i];
        if (!pts) continue;
        if (is.x + is.r < vx0 - 70 || is.x - is.r > vx1 + 70 || is.y + is.r < vy0 - 70 || is.y - is.r > vy1 + 70) continue;
        for (j = 0; j < pts.length && budget > 0; j++) {
          const p = pts[j];
          let k = (gt * p.sp + p.ph) % 1; if (k < 0) k += 1;
          const r = world.coastR(is, p.ang) + 8 + k * 44;
          const x = is.x + Math.cos(p.ang) * r, y = is.y + Math.sin(p.ang) * r;
          if (x < vx0 - 40 || x > vx1 + 40 || y < vy0 - 40 || y > vy1 + 40) continue;
          const sz = p.size * (0.35 + k * 0.85);
          g.globalAlpha = Math.sin(k * Math.PI) * 0.2 * calm;
          g.drawImage(A.mistSpr, x - sz * 0.5, y - sz * 0.36, sz, sz * 0.72);
          budget--;
        }
      }
      g.globalAlpha = 1;
    }

    /* 3. sun glints twinkling on the water */
    const wantGlints = battle ? 7 : MAX_GLINTS;
    let active = 0;
    for (i = 0; i < A.glints.length; i++) if (A.glints[i].on) active++;
    if (active < wantGlints) {
      const tries = Math.min(2, wantGlints - active);
      for (i = 0; i < tries; i++) spawnGlint(st, cam, halfW, halfH);
    }
    g.globalCompositeOperation = 'lighter';
    for (i = 0; i < A.glints.length; i++) {
      const gl = A.glints[i];
      if (!gl.on) continue;
      gl.t += gdt;
      if (gl.t >= gl.dur) { gl.on = false; continue; }
      if (gl.x < vx0 - 16 || gl.x > vx1 + 16 || gl.y < vy0 - 16 || gl.y > vy1 + 16) continue;
      const tw = 0.5 + 0.5 * Math.sin(gt * gl.fq + gl.ph);
      const a = Math.sin((gl.t / gl.dur) * Math.PI) * gl.a * tw * calm;
      if (a <= 0.01) continue;
      const s = gl.size * (0.7 + 0.45 * tw);
      g.globalAlpha = a;
      g.drawImage(A.starSpr, gl.x - s * 0.5, gl.y - s * 0.5, s, s);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    /* 4. rare fish or dolphin wake dashes far from the player */
    A.dashT -= gdt;
    if (A.dashT <= 0) {
      A.dashT = 6 + Math.random() * 8;
      if (!battle) spawnDash(st, cam, halfW, halfH, wind);
    }
    for (i = 0; i < A.dashes.length; i++) {
      const d = A.dashes[i];
      if (!d.on) continue;
      d.t += gdt;
      if (d.t >= d.dur) { d.on = false; continue; }
      const dist = d.sp * d.t;
      const hx = d.x + Math.cos(d.ang) * dist, hy = d.y + Math.sin(d.ang) * dist;
      if (hx < vx0 - 60 || hx > vx1 + 60 || hy < vy0 - 60 || hy > vy1 + 60) continue;
      const k = d.t / d.dur;
      const a = Math.sin(k * Math.PI);
      g.save();
      g.translate(hx, hy);
      g.rotate(d.ang);
      g.fillStyle = '#173f55';
      g.globalAlpha = a * 0.5 * calm;
      g.beginPath(); g.ellipse(0, 0, 6.2, 2.1, 0, 0, TAU); g.fill();
      g.fillStyle = '#def2fa';
      g.globalAlpha = a * 0.34 * calm;
      g.beginPath(); g.ellipse(-k * 26 - 9, 0, 13, 2.2, 0, 0, TAU); g.fill();
      g.globalAlpha = a * 0.2 * calm;
      g.beginPath(); g.ellipse(-k * 40 - 22, 0, 17, 3, 0, 0, TAU); g.fill();
      g.restore();
    }
    g.globalAlpha = 1;

    /* 5. gulls gliding in small groups near the coasts */
    A.gullT -= gdt;
    let groupsOn = 0;
    for (i = 0; i < A.groups.length; i++) if (A.groups[i].on) groupsOn++;
    const wantGroups = battle ? 1 : 2;
    if (groupsOn < wantGroups && A.gullT <= 0) {
      spawnGroup(st, cam, vx0, vx1, vy0, vy1);
      A.gullT = 1.6 + Math.random() * 3.2;
    }
    g.lineCap = 'round';
    for (i = 0; i < A.groups.length; i++) {
      const grp = A.groups[i];
      if (!grp.on) continue;
      grp.t += gdt;
      if (grp.t >= grp.dur) { grp.on = false; continue; }
      /* slow circling glide around the coastal spot, so the group stays near the shore */
      const ang0 = grp.a0 + grp.omega * grp.t;
      grp.x = grp.cx + Math.cos(ang0) * grp.rad;
      grp.y = grp.cy + Math.sin(ang0) * grp.rad * 0.7;
      grp.dir = Math.atan2(Math.cos(ang0) * 0.7 * grp.omega, -Math.sin(ang0) * grp.omega);
      if (grp.x < vx0 - 200 || grp.x > vx1 + 200 || grp.y < vy0 - 200 || grp.y > vy1 + 200) { grp.on = false; continue; }
      const ga = Math.min(1, grp.t / 1.4, (grp.dur - grp.t) / 2) * 0.62 * calm;
      if (ga <= 0.01) continue;
      const c = Math.cos(grp.dir), s = Math.sin(grp.dir);
      for (j = 0; j < grp.n; j++) {
        const gl = grp.gulls[j];
        const gx = grp.x + gl.ox * c - gl.oy * s + Math.sin(gt * 0.55 + gl.ph) * 7;
        const gy = grp.y + gl.ox * s + gl.oy * c + Math.cos(gt * 0.45 + gl.ph) * 6;
        if (gx < vx0 - 24 || gx > vx1 + 24 || gy < vy0 - 24 || gy > vy1 + 24) continue;
        const flap = Math.sin(gt * gl.fl + gl.flap);
        const amp = 0.5 + 0.5 * Math.sin(gt * 0.33 + gl.glide);
        const wyTip = 1.6 + flap * 3.4 * amp;
        const wxTip = 10.5 - Math.abs(flap) * 1.8 * amp;
        g.save();
        g.translate(gx, gy);
        g.rotate(grp.dir + Math.PI * 0.5 + Math.sin(gt * 0.4 + gl.ph) * 0.14);
        g.scale(gl.sc, gl.sc);
        g.globalAlpha = ga;
        g.strokeStyle = '#16394c';
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(0, 0.9);
        g.quadraticCurveTo(-wxTip * 0.55, -2.4 + wyTip * 0.3, -wxTip, wyTip);
        g.moveTo(0, 0.9);
        g.quadraticCurveTo(wxTip * 0.55, -2.4 + wyTip * 0.3, wxTip, wyTip);
        g.stroke();
        g.fillStyle = '#16394c';
        g.beginPath();
        g.ellipse(0, 0.2, 1.9, 3.4, 0, 0, TAU);
        g.fill();
        g.restore();
      }
    }
    g.globalAlpha = 1;
  }

  /* ---------- screen-space layer: a few soft cloud wisps near the top ---------- */
  function drawTop(g, gt, view, calm) {
    const w = view.w;
    for (let i = 0; i < A.top.length; i++) {
      const c = A.top[i];
      const span = w + c.w;
      let x = (c.x * span + c.sp * gt) % span;
      if (x < 0) x += span;
      x -= c.w;
      g.globalAlpha = c.a * calm;
      g.drawImage(A.cloudSpr[c.spr], x, c.y, c.w, c.h);
    }
    g.globalAlpha = 1;
  }

  /* ---------- is a menu, chart, help or story panel open? (checked a few times a second) ---------- */
  function overlayOpen() {
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (now - A.overlayT < 180) return A.overlayShown;
    A.overlayT = now;
    let open = false;
    try {
      open = !!document.querySelector('.overlay:not(.hidden), .overlay.open, #story-screen.open');
    } catch (e) { open = false; }
    A.overlayShown = open;
    return open;
  }

  /* ---------- each frame, after the earlier renderers ---------- */
  function drawAtmosphere(st, opt) {
    if (!st || !opt || opt.mode !== 'sailing' || !st.cam) { A.lastGt = null; return; }
    const G = W.game;
    if (G && (G.paused || G.encounter)) { A.lastGt = null; return; }
    if (overlayOpen()) { A.lastGt = null; return; }
    if (typeof st.clock !== 'number') return;

    const cv = document.getElementById('game');
    if (!cv || !cv.getContext) return;
    const view = (typeof W.Render.getView === 'function') ? W.Render.getView() : { w: cv.clientWidth, h: cv.clientHeight };
    const scale = (typeof W.Render.scaleFor === 'function') ? W.Render.scaleFor() : 1;
    if (!view || !(view.w > 0) || !(view.h > 0) || !(scale > 0)) return;

    init();
    if (!A.g) A.g = cv.getContext('2d');
    const g = A.g;
    if (!g) return;

    /* Game time: st.clock only moves while sailing, so a pause freezes every motion here. */
    const gt = st.clock;
    let gdt = 0;
    if (A.lastGt !== null) gdt = gt - A.lastGt;
    A.lastGt = gt;
    if (!(gdt > 0)) gdt = 0;
    if (gdt > 0.1) gdt = 0.1;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cam = st.cam;
    const battle = !!(opt.battle || (G && G.battle));
    const calm = battle ? 0.42 : 1;

    g.save();
    g.setTransform(
      dpr * scale, 0, 0, dpr * scale,
      dpr * (view.w / 2 - cam.x * scale),
      dpr * (view.h / 2 - cam.y * scale)
    );
    g.lineJoin = 'round';
    drawWorld(g, st, gt, gdt, view, cam, scale, calm, battle);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTop(g, gt, view, calm);
    g.restore();
  }

  const baseRender = W.Render.render;
  W.Render.render = function (st, t, dt, opt) {
    baseRender.call(W.Render, st, t, dt, opt);
    try {
      drawAtmosphere(st, opt);
    } catch (e) {
      if (!A.warned) { A.warned = true; if (window.console && console.warn) console.warn('atmosphere layer:', e); }
    }
  };

  W.Atmosphere = A;
})();
