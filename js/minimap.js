/* Windward · HUD mini map: an aged sea chart with islands, clouds, the ship and the mark */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const M = { cv: null, base: null };
  const SAMPLES = 64; /* coast samples per island: enough for a smooth small outline */

  M.init = function () {
    const cv = document.getElementById('minimap');
    if (!cv) return;
    M.cv = cv;
    cv.addEventListener('click', function () { W.SeaMap.open(); });
  };

  function coastPath(g, isl, sx, sy, k) {
    g.beginPath();
    for (let i = 0; i < SAMPLES; i++) {
      const a = (i / SAMPLES) * Math.PI * 2;
      const r = W.World.coastR(isl, a) * k;
      const x = (isl.x + Math.cos(a) * r) * sx, y = (isl.y + Math.sin(a) * r) * sy;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }

  /* a small two-tone compass rose, like the ones drawn on old portolan charts */
  function drawRose(g, cx, cy, R) {
    const ink = '#4a2d16', red = '#b0502c';
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = 'rgba(74,46,22,0.55)'; g.lineWidth = 0.7;
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(74,46,22,0.32)'; g.lineWidth = 0.55;
    g.beginPath(); g.arc(0, 0, R * 0.74, 0, Math.PI * 2); g.stroke();
    /* ordinals first, then the four cardinal points (north is the longest, pointing up) */
    for (let pass = 1; pass >= 0; pass--) {
      for (let k = 0; k < 8; k++) {
        const cardinal = (k % 2 === 0);
        if (cardinal !== (pass === 0)) continue;
        const a = k * Math.PI / 4 - Math.PI / 2;
        const len = cardinal ? (k === 0 ? R * 1.12 : R * 0.98) : R * 0.56;
        const hw = cardinal ? R * 0.17 : R * 0.11;
        const tipX = Math.cos(a) * len, tipY = Math.sin(a) * len;
        const px = -Math.sin(a) * hw, py = Math.cos(a) * hw;
        g.beginPath(); g.moveTo(tipX, tipY); g.lineTo(px, py); g.lineTo(0, 0); g.closePath();
        g.fillStyle = ink; g.fill();
        g.beginPath(); g.moveTo(tipX, tipY); g.lineTo(-px, -py); g.lineTo(0, 0); g.closePath();
        g.fillStyle = red; g.fill();
      }
    }
    g.beginPath(); g.arc(0, 0, R * 0.13, 0, Math.PI * 2);
    g.fillStyle = '#f2e2b8'; g.fill();
    g.strokeStyle = ink; g.lineWidth = 0.7; g.stroke();
    g.restore();
  }

  /* The static chart: aged paper, rhumb lines, compass rose and ink coasts.
     Built at the real pixel size, so it stays sharp on a phone and is rebuilt only when the size changes. */
  function buildBase(pw, ph, w, h, dpr) {
    const cv = document.createElement('canvas');
    cv.width = pw; cv.height = ph;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const u = Math.max(0.9, w / 126); /* line and mark scale: 1 on a phone, a little bolder on desktop */
    const sx = w / W.WORLD.w, sy = h / W.WORLD.h;

    /* warm paper, slightly lighter at the top left */
    const paper = g.createLinearGradient(0, 0, w, h);
    paper.addColorStop(0, '#eddbaa');
    paper.addColorStop(0.5, '#e4cd99');
    paper.addColorStop(1, '#d7bc85');
    g.fillStyle = paper; g.fillRect(0, 0, w, h);

    /* gentle aging: a few soft stains and fine fibres, kept faint so they never turn to noise */
    const rng = (typeof W.rng === 'function') ? W.rng(90210) : Math.random;
    for (let i = 0; i < 7; i++) {
      const x = rng() * w, y = rng() * h, rr = (0.18 + rng() * 0.3) * w;
      const blot = g.createRadialGradient(x, y, 0, x, y, rr);
      blot.addColorStop(0, 'rgba(122,84,42,0.06)');
      blot.addColorStop(1, 'rgba(122,84,42,0)');
      g.fillStyle = blot; g.fillRect(0, 0, w, h);
    }
    for (let i = 0; i < 90; i++) {
      g.fillStyle = 'rgba(96,64,32,' + (0.035 + rng() * 0.05).toFixed(3) + ')';
      g.beginPath();
      g.arc(rng() * w, rng() * h, 0.25 + rng() * 0.7, 0, Math.PI * 2);
      g.fill();
    }

    /* faint graticule */
    g.strokeStyle = 'rgba(92,62,30,0.07)';
    g.lineWidth = 0.5;
    g.beginPath();
    for (let i = 1; i < 6; i++) { const x = w * i / 6; g.moveTo(x, 0); g.lineTo(x, h); }
    for (let i = 1; i < 4; i++) { const y = h * i / 4; g.moveTo(0, y); g.lineTo(w, y); }
    g.stroke();

    /* rhumb lines: two faint 16-point webs, the main one centred on the compass rose */
    const roseX = w - 17 * u, roseY = 17.5 * u, roseR = 11 * u;
    const rhumbs = function (cx, cy, alpha, skip) {
      const far = Math.hypot(w, h) * 1.2;
      g.strokeStyle = 'rgba(88,58,28,' + alpha + ')';
      g.lineWidth = 0.55;
      g.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        g.moveTo(cx + Math.cos(a) * skip, cy + Math.sin(a) * skip);
        g.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far);
      }
      g.stroke();
    };
    rhumbs(roseX, roseY, 0.11, roseR * 1.16);
    rhumbs(w * 0.16, h * 0.84, 0.08, 2);
    drawRose(g, roseX, roseY, roseR);

    /* islands: shaded shallows first, then ink coastlines and muted land */
    const isls = W.World.islands || [];
    const halos = [[1.28, 'rgba(96,138,128,0.13)'], [1.13, 'rgba(84,132,124,0.24)']];
    for (let hI = 0; hI < halos.length; hI++) {
      for (let i = 0; i < isls.length; i++) {
        coastPath(g, isls[i], sx, sy, halos[hI][0]);
        g.fillStyle = halos[hI][1]; g.fill();
      }
    }
    for (let i = 0; i < isls.length; i++) {
      const isl = isls[i];
      coastPath(g, isl, sx, sy, 1.0);
      g.fillStyle = '#b3b17b'; g.fill();
      g.strokeStyle = '#3c2a15'; g.lineWidth = 1.15 * u; g.lineJoin = 'round'; g.stroke();
      coastPath(g, isl, sx, sy, 0.72);
      g.fillStyle = 'rgba(132,138,88,0.55)'; g.fill();
      coastPath(g, isl, sx, sy, 0.42);
      g.fillStyle = 'rgba(104,116,74,0.45)'; g.fill();
    }

    M.base = { cv: cv, shade: buildShade(pw, ph, w, h, dpr), pw: pw, ph: ph, u: u };
  }

  /* darker aged edges, drawn over the clouds too so the whole chart sits under one frame */
  function buildShade(pw, ph, w, h, dpr) {
    const cv = document.createElement('canvas');
    cv.width = pw; cv.height = ph;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = g.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.42, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.56);
    vg.addColorStop(0, 'rgba(84,54,24,0)');
    vg.addColorStop(1, 'rgba(70,42,16,0.4)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return cv;
  }

  function isLight(hex) {
    if (typeof hex !== 'string') return true;
    let c = hex.trim();
    if (c.charAt(0) === '#') c = c.slice(1);
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    if (c.length < 6) return true;
    const r = parseInt(c.slice(0, 2), 16), gg = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    if (!isFinite(r) || !isFinite(gg) || !isFinite(b)) return true;
    return (0.299 * r + 0.587 * gg + 0.114 * b) > 128;
  }

  M.draw = function (st) {
    const cv = M.cv;
    if (!cv || !st || !st.ship) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w < 8 || h < 8) return; /* HUD hidden */
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    if (!M.base || M.base.pw !== pw || M.base.ph !== ph) buildBase(pw, ph, w, h, dpr);
    const B = M.base, u = B.u;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.drawImage(B.cv, 0, 0, w, h);
    const sx = w / W.WORLD.w, sy = h / W.WORLD.h;
    const ship = st.ship;

    /* ports: crisp gold dots in phone pixels, with the home port marked by an ink ring */
    const homeId = (st.company && st.company.homePort) ? st.company.homePort : null;
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      if (!p.dock) continue;
      const x = p.dock.x * sx, y = p.dock.y * sy;
      const isHome = !!(homeId && p.id === homeId);
      g.beginPath(); g.arc(x, y, (isHome ? 2.8 : 2.5) * u, 0, Math.PI * 2);
      g.fillStyle = '#f7c948'; g.fill();
      g.strokeStyle = '#3a2210'; g.lineWidth = 1.1; g.stroke();
      if (isHome) {
        g.beginPath(); g.arc(x, y, 4.9 * u, 0, Math.PI * 2);
        g.strokeStyle = '#3a2210'; g.lineWidth = 1.2; g.stroke();
      }
    }

    /* clouds over water not yet charted (they cover the ports under them, as before) */
    const fog = W.Fog.layer(st);
    if (fog) { g.globalAlpha = 0.94; g.drawImage(fog, 0, 0, w, h); g.globalAlpha = 1; }
    g.drawImage(B.shade, 0, 0, w, h);

    /* the part of the sea the main screen shows */
    const v = W.Render.getView(), sc = W.Render.scaleFor(), cam = st.cam;
    const hw = v.w / 2 / sc * sx, hh = v.h / 2 / sc * sy;
    g.strokeStyle = 'rgba(255,246,220,0.55)'; g.lineWidth = 2.4;
    g.strokeRect(cam.x * sx - hw, cam.y * sy - hh, hw * 2, hh * 2);
    g.strokeStyle = 'rgba(72,38,16,0.9)'; g.lineWidth = 1.2;
    g.strokeRect(cam.x * sx - hw, cam.y * sy - hh, hw * 2, hh * 2);

    /* a green ring on every port that a contract is waiting at */
    const act = (st.contracts && Array.isArray(st.contracts.active)) ? st.contracts.active : [];
    for (let i = 0; i < act.length; i++) {
      const p = W.Ports.byId[act[i].to];
      if (!p || !p.dock) continue;
      g.beginPath(); g.arc(p.dock.x * sx, p.dock.y * sy, 5.6 * u, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(12,54,26,0.9)'; g.lineWidth = 3.2; g.stroke();
      g.strokeStyle = '#8bffbf'; g.lineWidth = 1.5; g.stroke();
    }

    /* course line: dotted sepia from the ship along the route to the target */
    const routePts = Array.isArray(ship.route) ? ship.route : null;
    if (ship.target && isFinite(ship.target.x) && isFinite(ship.target.y)) {
      g.save();
      g.strokeStyle = 'rgba(104,44,20,0.66)';
      g.lineWidth = 1.15 * u;
      g.setLineDash([2.4 * u, 2.2 * u]);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(ship.x * sx, ship.y * sy);
      if (routePts) {
        for (let i = 0; i < routePts.length; i++) {
          if (routePts[i] && isFinite(routePts[i].x) && isFinite(routePts[i].y)) g.lineTo(routePts[i].x * sx, routePts[i].y * sy);
        }
      }
      g.lineTo(ship.target.x * sx, ship.target.y * sy);
      g.stroke();
      g.restore();
    }

    /* floating salvage: a small gold crate on the chart */
    if (Array.isArray(st.loot)) {
      const now = Date.now() / 220;
      for (let i = 0; i < st.loot.length; i++) {
        const it = st.loot[i];
        if (!it || !isFinite(it.x) || !isFinite(it.y)) continue;
        const lx = it.x * sx, ly = it.y * sy, half = 2.6 * u;
        g.globalAlpha = 0.72 + 0.28 * Math.sin(now + i * 1.3);
        g.fillStyle = '#e0a03c';
        g.fillRect(lx - half, ly - half, half * 2, half * 2);
        g.strokeStyle = '#3a2210'; g.lineWidth = 1.2;
        g.strokeRect(lx - half, ly - half, half * 2, half * 2);
        g.globalAlpha = 1;
      }
    }

    /* the mark set on the sea chart */
    if (st.mark) {
      const mx = st.mark.x * sx, my = st.mark.y * sy;
      g.beginPath(); g.arc(mx, my, 5.2 * u, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(255,246,220,0.85)'; g.lineWidth = 1.2; g.stroke();
      g.beginPath(); g.arc(mx, my, 3.2 * u, 0, Math.PI * 2);
      g.fillStyle = '#e8492a'; g.fill();
      g.strokeStyle = '#3a130a'; g.lineWidth = 1.2; g.stroke();
    }

    /* tap ripples on the main screen show here too */
    const pings = (W.Render && Array.isArray(W.Render.pings)) ? W.Render.pings : null;
    if (pings) {
      for (let i = 0; i < pings.length; i++) {
        const p = pings[i];
        if (!p || !(p.t >= 0)) continue;
        const k = p.t / 0.6;
        if (k >= 1) continue;
        g.beginPath(); g.arc(p.x * sx, p.y * sy, (2 + k * 6) * u, 0, Math.PI * 2);
        g.strokeStyle = 'rgba(196,72,30,' + ((1 - k) * 0.85).toFixed(3) + ')';
        g.lineWidth = 1.6 * u;
        g.stroke();
      }
    }

    /* the ship: a bold arrow with an ink outline that flips to cream on dark sails */
    g.save();
    const mc = (ship.colors && ship.colors.sail) ? ship.colors.sail : '#fff6d8';
    g.translate(ship.x * sx, ship.y * sy);
    g.rotate(ship.heading || 0);
    g.beginPath();
    g.moveTo(8.8 * u, 0); g.lineTo(-5.2 * u, -5.2 * u); g.lineTo(-2.6 * u, 0); g.lineTo(-5.2 * u, 5.2 * u); g.closePath();
    g.strokeStyle = isLight(mc) ? '#1a1108' : '#fff3cf';
    g.lineWidth = 2.2; g.lineJoin = 'round';
    g.stroke();
    g.fillStyle = mc; g.fill();
    g.restore();
  };

  M.init();
  W.MiniMap = M;
})();
