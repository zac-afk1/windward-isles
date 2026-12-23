/* Windward · HUD mini map: islands, clouds and the ship in real time */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const M = { cv: null, base: null };
  const BW = 520, BH = 360; /* base picture: 10 world units per pixel */

  M.init = function () {
    const cv = document.getElementById('minimap');
    if (!cv) return;
    M.cv = cv;
    cv.addEventListener('click', function () { W.SeaMap.open(); });
  };

  function blob(g, isl, sx, sy, k, fill, stroke) {
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = W.World.coastR(isl, a) * k;
      const x = (isl.x + Math.cos(a) * r) * sx, y = (isl.y + Math.sin(a) * r) * sy;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); }
  }

  function buildBase() {
    const cv = document.createElement('canvas');
    cv.width = BW; cv.height = BH;
    const g = cv.getContext('2d');
    const sx = BW / W.WORLD.w, sy = BH / W.WORLD.h;
    const grd = g.createLinearGradient(0, 0, 0, BH);
    grd.addColorStop(0, '#16607e'); grd.addColorStop(1, '#0f4b66');
    g.fillStyle = grd; g.fillRect(0, 0, BW, BH);
    W.World.islands.forEach(function (isl) {
      blob(g, isl, sx, sy, 1.12, 'rgba(110,220,214,0.35)', null);
      blob(g, isl, sx, sy, 1.0, '#e3cf90', 'rgba(30,45,35,0.55)');
      blob(g, isl, sx, sy, 0.68, '#4c9046', null);
    });
    W.PORTS.forEach(function (p) {
      g.fillStyle = '#ffe08a';
      g.strokeStyle = 'rgba(40,22,8,0.85)'; g.lineWidth = 1;
      g.beginPath(); g.arc(p.dock.x * sx, p.dock.y * sy, 2.2, 0, Math.PI * 2); g.fill(); g.stroke();
    });
    M.base = cv;
  }

  M.draw = function (st) {
    const cv = M.cv;
    if (!cv || !st || !st.ship) return;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w < 8 || h < 8) return; /* HUD hidden */
    if (!M.base) buildBase();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.drawImage(M.base, 0, 0, w, h);
    const fog = W.Fog.layer(st);
    if (fog) g.drawImage(fog, 0, 0, w, h);
    const sx = w / W.WORLD.w, sy = h / W.WORLD.h;

    /* the part of the sea the main screen shows */
    const v = W.Render.getView(), sc = W.Render.scaleFor(), cam = st.cam;
    const hw = v.w / 2 / sc * sx, hh = v.h / 2 / sc * sy;
    g.strokeStyle = 'rgba(255,244,214,0.6)'; g.lineWidth = 1;
    g.strokeRect(cam.x * sx - hw, cam.y * sy - hh, hw * 2, hh * 2);

    /* a green ring on every port that a contract is waiting at */
    const act = (st.contracts && Array.isArray(st.contracts.active)) ? st.contracts.active : [];
    for (let i = 0; i < act.length; i++) {
      const p = W.Ports.byId[act[i].to];
      if (!p) continue;
      g.beginPath(); g.arc(p.dock.x * sx, p.dock.y * sy, 4.4, 0, Math.PI * 2);
      g.strokeStyle = '#8bffbf'; g.lineWidth = 1.6; g.stroke();
    }

    /* floating salvage: a small gold crate on the chart */
    if (Array.isArray(st.loot)) {
      const now = Date.now() / 220;
      for (let i = 0; i < st.loot.length; i++) {
        const it = st.loot[i];
        if (!it) continue;
        const lx = it.x * sx, ly = it.y * sy;
        g.globalAlpha = 0.72 + 0.28 * Math.sin(now + i * 1.3);
        g.beginPath(); g.arc(lx, ly, 3.6, 0, Math.PI * 2);
        g.fillStyle = '#c98a3c'; g.fill();
        g.strokeStyle = '#ffe08a'; g.lineWidth = 1.4; g.stroke();
        g.globalAlpha = 1;
      }
    }

    if (st.mark) {
      const mx = st.mark.x * sx, my = st.mark.y * sy;
      g.beginPath(); g.arc(mx, my, 3.4, 0, Math.PI * 2);
      g.fillStyle = '#ff7a52'; g.fill();
      g.strokeStyle = '#40150a'; g.lineWidth = 1.2; g.stroke();
    }

    g.save();
    const mc = (st.ship && st.ship.colors && st.ship.colors.sail) ? st.ship.colors.sail : '#fff6d8';
    g.translate(st.ship.x * sx, st.ship.y * sy);
    g.rotate(st.ship.heading);
    g.beginPath();
    g.moveTo(7.5, 0); g.lineTo(-4.5, -4.6); g.lineTo(-2.2, 0); g.lineTo(-4.5, 4.6); g.closePath();
    g.fillStyle = mc; g.fill();
    g.strokeStyle = '#1a1108'; g.lineWidth = 1.5; g.lineJoin = 'round'; g.stroke();
    g.restore();
  };

  M.init();
  W.MiniMap = M;
})();
