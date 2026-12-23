/* Windward · floating salvage from sunken ships.
   Works beside battle.js, pirates.js and render.js:
   - gives each pirate ship a cargo hold the first time she appears
   - picks up floating salvage when the player sails over it
   - draws the crates and barrels bobbing on the water */
(function () {
  'use strict';
  const W = (window.W = window.W || {});

  /* ---------- pirates carry cargo ---------- */

  /* One or two goods taken from prizes, so a sunken pirate leaves something worth picking up. */
  function pirateCargo(rand, power) {
    const goods = (W.GOODS && W.GOODS.length) ? W.GOODS : [];
    const out = {};
    if (!goods.length) return out;
    const kinds = rand() < 0.45 ? 2 : 1;
    for (let i = 0; i < kinds; i++) {
      const g = goods[Math.floor(rand() * goods.length)];
      if (!g || out[g.id]) continue;
      const hi = 3 + Math.max(1, Math.round((power || 12) / 4));
      out[g.id] = 2 + Math.floor(rand() * hi);
    }
    return out;
  }

  if (W.Pirates && typeof W.Pirates.update === 'function') {
    const updatePirates = W.Pirates.update;
    W.Pirates.update = function (st, dt, wind) {
      const ev = updatePirates.call(W.Pirates, st, dt, wind);
      const list = (st && st.pirates && st.pirates.list) || [];
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (p && !p.dead && !p.cargo) p.cargo = pirateCargo(Math.random, p.power);
      }
      return ev;
    };
  }

  /* ---------- drawing the floating salvage ---------- */

  function drawLoot(g, it, t) {
    const bob = Math.sin(t * 2.1 + it.id * 1.7) * 2.5;
    const fade = W.clamp(((it.life || 240) - (it.t || 0)) / 12, 0, 1);
    g.save();
    g.globalAlpha = fade;
    g.translate(it.x, it.y);
    /* foam and a glowing dashed ring so salvage is easy to spot */
    g.fillStyle = 'rgba(225,245,252,0.22)';
    g.beginPath(); g.ellipse(0, 4, 38, 24, 0, 0, Math.PI * 2); g.fill();
    const pulse = 0.55 + 0.25 * Math.sin(t * 3 + it.id);
    g.strokeStyle = 'rgba(255,226,150,' + pulse.toFixed(3) + ')';
    g.lineWidth = 2.5;
    g.setLineDash([9, 8]);
    g.beginPath(); g.arc(0, 0, 50, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.translate(0, bob);
    g.rotate(Math.sin(t * 1.3 + it.id) * 0.05);
    function crate(x, y, w, h, rot) {
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = '#8f5e2c'; g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = '#b07a3f'; g.fillRect(-w / 2, -h / 2, w, h * 0.45);
      g.strokeStyle = '#4a2c12'; g.lineWidth = 2; g.strokeRect(-w / 2, -h / 2, w, h);
      g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.moveTo(w / 2, -h / 2); g.lineTo(-w / 2, h / 2); g.stroke();
      g.restore();
    }
    crate(-14, 2, 22, 20, -0.22);
    crate(10, -4, 20, 18, 0.18);
    /* a small barrel beside the crates */
    g.save(); g.translate(4, 14);
    g.fillStyle = '#7a4a22'; g.beginPath(); g.ellipse(0, 0, 11, 9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#a8642a'; g.beginPath(); g.ellipse(0, -3, 11, 8, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3d2410'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -3, 11, 8, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#d9c08a'; g.beginPath(); g.ellipse(0, -3, 7, 4.5, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.restore();
  }

  /* ---------- each frame: pick up salvage, then draw it on the sea canvas ---------- */

  if (W.Render && typeof W.Render.render === 'function') {
    const baseRender = W.Render.render;
    let lastClock = null;

    W.Render.render = function (st, t, dt, opt) {
      /* Game time comes from st.clock, which only moves while sailing, so a pause freezes the salvage too. */
      if (st && W.Battle && typeof W.Battle.updateLoot === 'function' && typeof st.clock === 'number') {
        const gdt = lastClock === null ? 0 : st.clock - lastClock;
        lastClock = st.clock;
        if (gdt > 0 && gdt <= 0.1 && opt && opt.mode === 'sailing' && !(W.game && W.game.paused)) {
          W.Battle.updateLoot(st, gdt);
        }
      }

      baseRender.call(W.Render, st, t, dt, opt);

      if (!st || !Array.isArray(st.loot) || !st.loot.length) return;
      const cv = document.getElementById('game');
      if (!cv || !cv.getContext) return;
      const g = cv.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const view = (typeof W.Render.getView === 'function') ? W.Render.getView() : { w: cv.clientWidth, h: cv.clientHeight };
      const scale = (typeof W.Render.scaleFor === 'function') ? W.Render.scaleFor() : 1;
      const cam = st.cam || { x: 0, y: 0 };
      g.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (view.w / 2 - cam.x * scale), dpr * (view.h / 2 - cam.y * scale));
      for (let i = 0; i < st.loot.length; i++) {
        const it = st.loot[i];
        if (it) drawLoot(g, it, t);
      }
    };
  }
})();
