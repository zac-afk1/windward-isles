/* Windward · canvas rendering: sea, waves, islands, ports, flags, ship */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const R = { waves: null, pings: [], fx: [], shakeT: 0 };
  let canvas, ctx, dpr = 1, cssW = 0, cssH = 0;

  R.init = function (cv) {
    canvas = cv;
    ctx = canvas.getContext('2d');
    const rng = W.rng(424242);
    R.waves = [];
    for (let i = 0; i < 700; i++) {
      R.waves.push({
        x: rng() * W.WORLD.w, y: rng() * W.WORLD.h,
        len: 8 + rng() * 12, ph: rng() * 6.283, sp: 12 + rng() * 18, tilt: (rng() - 0.5) * 0.5
      });
    }
  };

  R.resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssW = canvas.clientWidth || window.innerWidth || 1;
    cssH = canvas.clientHeight || window.innerHeight || 1;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
  };

  R.scaleFor = function () {
    return W.clamp(Math.max(cssW / 1500, cssH / 1080), 0.44, 1.0);
  };
  R.getView = function () { return { w: cssW, h: cssH }; };

  R.screenToWorld = function (sx, sy, cam) {
    const scale = R.scaleFor();
    return { x: (sx - cssW / 2) / scale + cam.x, y: (sy - cssH / 2) / scale + cam.y };
  };
  R.pingAt = function (x, y) { R.pings.push({ x: x, y: y, t: 0 }); };

  /* cannon shot: a ball in flight, smoke at the gun and at the target */
  R.shot = function (x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const dur = W.clamp(d / 520, 0.22, 0.7);
    R.fx.push({ type: 'ball', x0: x0, y0: y0, x1: x1, y1: y1, t: 0, dur: dur, delay: 0 });
    R.fx.push({ type: 'puff', x: x0, y: y0, t: 0, dur: 0.5, delay: 0, r: 15 });
    R.fx.push({ type: 'puff', x: x1, y: y1, t: 0, dur: 0.65, delay: dur, r: 26 });
  };
  R.shake = function (s) { R.shakeT = Math.max(R.shakeT, s || 0.25); };

  /* ---------- flags ---------- */
  function drawFlagShape(g, x, y, w, h, nation, wave) {
    const path = function () {
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w * 0.5, y + wave, x + w, y + wave * 1.3);
      g.lineTo(x + w, y + h + wave * 1.3);
      g.quadraticCurveTo(x + w * 0.5, y + h + wave, x, y + h);
      g.closePath();
    };
    g.save();
    path(); g.clip();
    g.fillStyle = '#f4efe2'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
    if (nation === 'england') {
      g.fillStyle = '#c0282d';
      g.fillRect(x + w * 0.4, y - 1, w * 0.2, h + 2);
      g.fillRect(x - 1, y + h * 0.38, w + 2, h * 0.24);
    } else if (nation === 'spain') {
      g.fillStyle = '#f1c232'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
      g.fillStyle = '#b5222a';
      g.fillRect(x - 1, y - 1, w + 2, h * 0.28);
      g.fillRect(x - 1, y + h * 0.72, w + 2, h * 0.28);
      g.fillStyle = '#8a1c1c'; g.fillRect(x + w * 0.38, y + h * 0.36, w * 0.24, h * 0.28);
    } else if (nation === 'france') {
      g.fillStyle = '#1f4fa0'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
      g.fillStyle = '#f3efe2';
      g.fillRect(x + w * 0.42, y - 1, w * 0.16, h + 2);
      g.fillRect(x - 1, y + h * 0.42, w + 2, h * 0.16);
    } else {
      g.fillStyle = '#e8722a'; g.fillRect(x - 1, y - 2, w + 2, h / 3 + 1);
      g.fillStyle = '#f5f1e6'; g.fillRect(x - 1, y + h / 3 - 1, w + 2, h / 3 + 1);
      g.fillStyle = '#21468b'; g.fillRect(x - 1, y + 2 * h / 3 - 1, w + 2, h / 3 + 2);
    }
    g.restore();
    g.save();
    path();
    g.strokeStyle = 'rgba(20,12,6,0.72)'; g.lineWidth = 1.6; g.stroke();
    g.restore();
  }

  R.flagSVG = function (nation) {
    let inner;
    if (nation === 'england') {
      inner = '<rect width="44" height="30" fill="#f4efe2"/><rect x="17.6" width="8.8" height="30" fill="#c0282d"/><rect y="11.4" width="44" height="7.2" fill="#c0282d"/>';
    } else if (nation === 'spain') {
      inner = '<rect width="44" height="30" fill="#f1c232"/><rect width="44" height="8" fill="#b5222a"/><rect y="22" width="44" height="8" fill="#b5222a"/><rect x="16.5" y="10.5" width="11" height="9" fill="#8a1c1c"/>';
    } else if (nation === 'france') {
      inner = '<rect width="44" height="30" fill="#1f4fa0"/><rect x="18.5" width="7" height="30" fill="#f3efe2"/><rect y="11.5" width="44" height="7" fill="#f3efe2"/>';
    } else {
      inner = '<rect width="44" height="30" fill="#f5f1e6"/><rect width="44" height="10" fill="#e8722a"/><rect y="20" width="44" height="10" fill="#21468b"/>';
    }
    return '<svg viewBox="0 0 44 30" preserveAspectRatio="none" aria-hidden="true">' + inner + '</svg>';
  };

  /* ---------- port ---------- */
  function drawNamePlate(g, text, x, y, nation, near) {
    g.font = '700 23px Georgia, "Times New Roman", serif';
    const tw = g.measureText(text).width;
    const w = tw + 64, h = 40;
    const x0 = x - w / 2, y0 = y - h / 2;
    W.rr(g, x0, y0, w, h, 11);
    g.fillStyle = 'rgba(32,20,10,0.9)'; g.fill();
    g.lineWidth = near ? 2.6 : 1.7;
    g.strokeStyle = near ? '#ffd873' : 'rgba(226,178,74,0.8)';
    g.stroke();
    drawFlagShape(g, x0 + 11, y0 + 9, 28, 22, nation, 0);
    g.fillStyle = '#f8ebc8';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(text, x0 + 48, y + 1);
  }

  function drawPort(g, port, t, near) {
    const d = port.dock, sh = port.shore, ang = port.dockAngle;

    /* pier */
    g.save();
    g.translate(sh.x, sh.y); g.rotate(ang);
    const len = Math.hypot(d.x - sh.x, d.y - sh.y) + 12;
    g.fillStyle = '#6b4523'; g.fillRect(-8, -8, len, 16);
    g.fillStyle = '#8a5c30';
    for (let i = 2; i < len; i += 11) g.fillRect(i - 8, -8, 3, 16);
    g.strokeStyle = '#3a2512'; g.lineWidth = 1.6; g.strokeRect(-8, -8, len, 16);
    g.fillStyle = '#3a2512';
    g.fillRect(len - 12, -10, 5, 5); g.fillRect(len - 12, 5, 5, 5);
    g.restore();

    /* dock ring */
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + port.x * 0.013);
    g.beginPath(); g.arc(d.x, d.y, 30 + pulse * 7, 0, Math.PI * 2);
    if (near) { g.fillStyle = 'rgba(255,214,110,0.14)'; g.fill(); }
    g.strokeStyle = near ? 'rgba(255,214,110,' + (0.65 + pulse * 0.3).toFixed(3) + ')' : 'rgba(255,228,160,' + (0.22 + pulse * 0.16).toFixed(3) + ')';
    g.lineWidth = near ? 3.2 : 2; g.stroke();

    /* flag pole near pier root */
    const px = sh.x - Math.sin(ang) * 24 + Math.cos(ang) * 6;
    const py = sh.y + Math.cos(ang) * 24 + Math.sin(ang) * 6;
    g.strokeStyle = '#2a1a0c'; g.lineWidth = 3.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 54); g.stroke();
    g.fillStyle = '#e2b24a'; g.beginPath(); g.arc(px, py - 56, 4, 0, Math.PI * 2); g.fill();
    drawFlagShape(g, px + 2, py - 54, 36, 24, port.nation, Math.sin(t * 3 + port.x) * 3.5);

    /* town name plate on the island, set back from the shore */
    const cr = W.World.coastR(port.isle, ang);
    const lx = sh.x - Math.cos(ang) * cr * 0.5;
    const ly = sh.y - Math.sin(ang) * cr * 0.5;
    drawNamePlate(g, port.name, lx, ly, port.nation, near);
  }

  /* ---------- ship ---------- */
  function drawSail(g, x0, half, bulge, fill, edge) {
    g.beginPath();
    g.moveTo(x0, -half);
    g.quadraticCurveTo(x0 + bulge * 0.28, 0, x0, half);
    g.quadraticCurveTo(x0 + bulge, 0, x0, -half);
    g.closePath();
    g.fillStyle = fill; g.fill();
    g.strokeStyle = edge; g.lineWidth = 1.6; g.stroke();
    g.strokeStyle = 'rgba(150,125,80,0.4)'; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x0 + bulge * 0.42, -half * 0.55);
    g.quadraticCurveTo(x0 + bulge * 0.62, 0, x0 + bulge * 0.42, half * 0.55);
    g.stroke();
  }

  const MERCHANT = {
    hull: '#5d3a1d', hullEdge: '#241407', deck: '#b88549', deckStroke: 'rgba(60,35,15,0.55)',
    deckLine: 'rgba(70,40,18,0.25)', rail: 'rgba(255,220,150,0.3)',
    sail1: '#f7ead0', sail2: '#f1e0bd', sailEdge: '#a98f5f',
    mast: '#3a2410', pole: '#2a1a0c', pennant: '#b3242b', pennantEdge: '#ffd873'
  };
  const CORSAIR = {
    hull: '#332a27', hullEdge: '#120b09', deck: '#5f4b3d', deckStroke: 'rgba(18,11,8,0.6)',
    deckLine: 'rgba(0,0,0,0.25)', rail: 'rgba(220,190,160,0.22)',
    sail1: '#3b3431', sail2: '#2a2523', sailEdge: '#151110',
    mast: '#1b1310', pole: '#0f0b0a', pennant: '#151010', pennantEdge: '#e2463a'
  };

  function drawVessel(g, ship, t, pal) {
    g.save();
    g.translate(ship.x, ship.y);

    /* shadow */
    g.save(); g.rotate(ship.heading);
    g.fillStyle = 'rgba(0,0,0,0.24)';
    g.beginPath(); g.ellipse(0, 8, 46, 15, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    g.rotate(ship.heading + Math.sin(t * 1.6) * 0.02);
    const rock = 1 + Math.sin(t * 2.0) * 0.012;
    g.scale(rock, rock);

    /* bowsprit */
    g.strokeStyle = pal.mast; g.lineWidth = 3.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(38, 0); g.lineTo(62, 0); g.stroke();

    /* hull */
    g.beginPath();
    g.moveTo(-42, 0);
    g.bezierCurveTo(-38, -11, -18, -16, 6, -15);
    g.quadraticCurveTo(29, -12, 46, 0);
    g.quadraticCurveTo(29, 12, 6, 15);
    g.bezierCurveTo(-18, 16, -38, 11, -42, 0);
    g.closePath();
    g.fillStyle = pal.hull; g.fill();
    g.lineWidth = 2.4; g.strokeStyle = pal.hullEdge; g.stroke();

    /* deck */
    g.beginPath();
    g.moveTo(-32, 0);
    g.bezierCurveTo(-29, -7, -13, -9.5, 5, -8.5);
    g.quadraticCurveTo(23, -6.5, 35, 0);
    g.quadraticCurveTo(23, 6.5, 5, 8.5);
    g.bezierCurveTo(-13, 9.5, -29, 7, -32, 0);
    g.closePath();
    g.fillStyle = pal.deck; g.fill();
    g.strokeStyle = pal.deckStroke; g.lineWidth = 1; g.stroke();
    g.strokeStyle = pal.deckLine;
    for (let x = -24; x <= 26; x += 10) {
      g.beginPath(); g.moveTo(x, -6.5); g.lineTo(x, 6.5); g.stroke();
    }

    /* rails */
    g.strokeStyle = pal.rail; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-28, -9); g.quadraticCurveTo(4, -14, 34, -4); g.stroke();
    g.beginPath(); g.moveTo(-28, 9); g.quadraticCurveTo(4, 14, 34, 4); g.stroke();

    /* sails */
    drawSail(g, -8, 19, 17, pal.sail1, pal.sailEdge);
    drawSail(g, 17, 11.5, 12, pal.sail2, pal.sailEdge);

    /* masts */
    g.fillStyle = pal.mast;
    g.beginPath(); g.arc(-8, 0, 2.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(17, 0, 2.2, 0, Math.PI * 2); g.fill();

    /* stern pennant */
    const wv = Math.sin(t * 6) * 3;
    g.strokeStyle = pal.pole; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-42, 0); g.lineTo(-58, 0); g.stroke();
    g.beginPath();
    g.moveTo(-48, 0); g.lineTo(-72, -9 + wv); g.lineTo(-72, 8 + wv); g.closePath();
    g.fillStyle = pal.pennant; g.fill();
    g.strokeStyle = pal.pennantEdge; g.lineWidth = 1.4; g.stroke();

    g.restore();
  }

  function drawShip(g, ship, t) { drawVessel(g, ship, t, MERCHANT); }

  function drawPirate(g, p, t) {
    /* a sunken ship sinks and fades out */
    if (p.dead) {
      const k = W.clamp((p.sinkT || 0) / 1.4, 0, 1);
      g.save();
      g.globalAlpha = Math.max(0, k);
      g.translate(p.x, p.y);
      g.rotate(0.45 * (1 - k));
      g.scale(0.55 + 0.45 * k, 0.55 + 0.45 * k);
      g.translate(-p.x, -p.y);
      drawVessel(g, p, t, CORSAIR);
      g.restore();
      return;
    }
    const battle = p.state === 'battle';
    if (p.hot) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.5);
      g.save();
      g.translate(p.x, p.y);
      g.strokeStyle = 'rgba(255,96,72,' + (0.5 + pulse * 0.4).toFixed(3) + ')';
      g.lineWidth = 3.2;
      g.beginPath(); g.arc(0, 0, 62 + pulse * 9, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    drawVessel(g, p, t, CORSAIR);
    if (p.hot) {
      const label = (battle ? 'Enemy · ' : 'Pirate · ') + p.name;
      g.font = '800 19px "Avenir Next", "Segoe UI", Arial, sans-serif';
      const tw = g.measureText(label).width;
      const w = tw + 28, h = 32;
      const x0 = p.x - w / 2, y0 = p.y - (battle ? 150 : 104);
      W.rr(g, x0, y0, w, h, 9);
      g.fillStyle = 'rgba(64,12,10,0.92)'; g.fill();
      g.strokeStyle = '#ff8266'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#ffe3d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, p.x, y0 + h / 2 + 1);
      /* enemy hull bar in a sea battle */
      if (battle && p.maxHull) {
        const bw = 138, bh = 13, bx = p.x - bw / 2, by = y0 + h + 6;
        W.rr(g, bx, by, bw, bh, 6);
        g.fillStyle = 'rgba(20,10,8,0.86)'; g.fill();
        g.strokeStyle = '#ff9a78'; g.lineWidth = 2; g.stroke();
        const f = W.clamp(p.hull / p.maxHull, 0, 1);
        if (f > 0) {
          W.rr(g, bx + 2, by + 2, Math.max(4, (bw - 4) * f), bh - 4, 4);
          g.fillStyle = '#ff7a5c'; g.fill();
        }
      }
    }
  }

  /* Navigation mark set on the sea chart: a coral flag and a guide line from the ship */
  function drawMark(g, ship, mark, t) {
    g.save();
    g.setLineDash([6, 12]);
    g.lineDashOffset = -t * 24;
    g.strokeStyle = 'rgba(255,150,110,0.62)';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(ship.x, ship.y);
    g.lineTo(mark.x, mark.y);
    g.stroke();
    g.restore();

    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    g.save();
    g.translate(mark.x, mark.y);
    g.fillStyle = 'rgba(255,150,110,0.2)';
    g.beginPath(); g.arc(0, 0, 20 + pulse * 9, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,150,110,' + (0.55 + pulse * 0.4).toFixed(3) + ')';
    g.lineWidth = 3.2;
    g.beginPath(); g.arc(0, 0, 20 + pulse * 9, 0, Math.PI * 2); g.stroke();
    /* pole and coral pennant */
    g.strokeStyle = '#2a1a0c'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -44); g.stroke();
    const wv = Math.sin(t * 5) * 3;
    g.beginPath();
    g.moveTo(0, -44); g.lineTo(34, -35 + wv); g.lineTo(0, -25); g.closePath();
    g.fillStyle = '#ff7a52'; g.fill();
    g.strokeStyle = '#5a1e10'; g.lineWidth = 1.8; g.stroke();
    /* label */
    g.font = '800 17px "Avenir Next", "Segoe UI", Arial, sans-serif';
    const tw = g.measureText('Mark').width;
    const w = tw + 18, h = 24;
    W.rr(g, -w / 2, 26, w, h, 8);
    g.fillStyle = 'rgba(64,20,12,0.88)'; g.fill();
    g.strokeStyle = 'rgba(255,150,110,0.9)'; g.lineWidth = 1.6; g.stroke();
    g.fillStyle = '#ffe3d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Mark', 0, 26 + h / 2 + 1);
    g.restore();
  }

  /* ---------- main render ---------- */
  R.render = function (st, t, dt, opt) {
    const scale = R.scaleFor();
    const cam = st.cam;
    const wind = st.wind || { dir: 0 };
    opt = opt || {};

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const grad = ctx.createLinearGradient(0, 0, 0, cssH);
    grad.addColorStop(0, '#0c5072');
    grad.addColorStop(0.55, '#0f5e80');
    grad.addColorStop(1, '#0c5375');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cssW, cssH);

    R.shakeT = Math.max(0, R.shakeT - dt);
    let shx = 0, shy = 0;
    if (R.shakeT > 0) {
      const a = R.shakeT * 28;
      shx = (Math.random() - 0.5) * a; shy = (Math.random() - 0.5) * a;
    }
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (cssW / 2 - cam.x * scale + shx), dpr * (cssH / 2 - cam.y * scale + shy));
    const halfW = cssW / 2 / scale, halfH = cssH / 2 / scale;
    const vx0 = cam.x - halfW, vx1 = cam.x + halfW, vy0 = cam.y - halfH, vy1 = cam.y + halfH;

    /* waves drift with the wind */
    const wdx = Math.cos(wind.dir), wdy = Math.sin(wind.dir);
    for (let i = 0; i < R.waves.length; i++) {
      const w = R.waves[i];
      w.x += wdx * w.sp * dt; w.y += wdy * w.sp * dt;
      if (w.x < -40) w.x += W.WORLD.w + 80; else if (w.x > W.WORLD.w + 40) w.x -= W.WORLD.w + 80;
      if (w.y < -40) w.y += W.WORLD.h + 80; else if (w.y > W.WORLD.h + 40) w.y -= W.WORLD.h + 80;
      if (w.x < vx0 - 30 || w.x > vx1 + 30 || w.y < vy0 - 30 || w.y > vy1 + 30) continue;
      const alpha = 0.10 + 0.09 * Math.sin(t * 1.4 + w.ph);
      if (alpha <= 0.02) continue;
      const a = wind.dir + Math.PI / 2 + w.tilt;
      const ax = Math.cos(a), ay = Math.sin(a);
      const L = w.len;
      ctx.strokeStyle = 'rgba(214,240,250,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w.x - ax * L, w.y - ay * L);
      ctx.quadraticCurveTo(w.x - ay * 5, w.y + ax * 5, w.x + ax * L, w.y + ay * L);
      ctx.stroke();
    }

    /* islands */
    for (let i = 0; i < W.World.islands.length; i++) {
      const isl = W.World.islands[i];
      if (isl.x + isl.pad < vx0 || isl.x - isl.pad > vx1 || isl.y + isl.pad < vy0 || isl.y - isl.pad > vy1) continue;
      ctx.drawImage(isl.sprite, isl.x - isl.pad, isl.y - isl.pad, isl.pad * 2, isl.pad * 2);
    }

    /* ports */
    const nearId = opt.nearPort ? opt.nearPort.id : null;
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      if (p.x + 430 < vx0 || p.x - 430 > vx1 || p.y + 430 < vy0 || p.y - 430 > vy1) continue;
      drawPort(ctx, p, t, nearId === p.id);
    }

    /* wake */
    const wake = st.wake || [];
    for (let i = 0; i < wake.length; i++) {
      const w = wake[i];
      const life = W.clamp(w.life, 0, 1);
      const r = w.r + (1 - life) * 15;
      ctx.fillStyle = 'rgba(232,246,252,' + (life * 0.4).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, r * 1.35, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* course line and marker */
    const ship = st.ship;
    const markIsTarget = st.mark && ship.target && Math.hypot(ship.target.x - st.mark.x, ship.target.y - st.mark.y) < 2;
    if (ship.target && opt.mode === 'sailing' && !markIsTarget) {
      ctx.save();
      ctx.setLineDash([10, 16]);
      ctx.lineDashOffset = -t * 30;
      ctx.strokeStyle = 'rgba(255,224,150,0.4)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(ship.target.x, ship.target.y);
      ctx.stroke();
      ctx.restore();

      const tx = ship.target.x, ty = ship.target.y;
      ctx.save();
      ctx.translate(tx, ty); ctx.rotate(t * 1.2);
      ctx.strokeStyle = 'rgba(255,216,115,0.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(25, 0); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,216,115,0.95)';
      ctx.beginPath(); ctx.arc(tx, ty, 3.5, 0, Math.PI * 2); ctx.fill();
    }

    /* navigation mark from the sea chart */
    if (st.mark && opt.mode === 'sailing') drawMark(ctx, ship, st.mark, t);

    /* pirates */
    const pirates = (st.pirates && st.pirates.list) || [];
    for (let i = 0; i < pirates.length; i++) {
      const p = pirates[i];
      if (p.x < vx0 - 120 || p.x > vx1 + 120 || p.y < vy0 - 140 || p.y > vy1 + 140) continue;
      drawPirate(ctx, p, t);
    }

    if (ship) drawShip(ctx, ship, t);

    /* cannon shots: balls in flight and smoke puffs */
    for (let i = R.fx.length - 1; i >= 0; i--) {
      const f = R.fx[i];
      f.t += dt;
      if (f.t < f.delay) continue;
      const k = (f.t - f.delay) / f.dur;
      if (k >= 1) { R.fx.splice(i, 1); continue; }
      if (f.type === 'ball') {
        const x = f.x0 + (f.x1 - f.x0) * k, y = f.y0 + (f.y1 - f.y0) * k;
        const lift = Math.sin(k * Math.PI) * Math.min(30, Math.hypot(f.x1 - f.x0, f.y1 - f.y0) * 0.08);
        ctx.fillStyle = 'rgba(52,36,22,0.9)';
        ctx.beginPath(); ctx.arc(x, y - lift, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,224,150,0.9)';
        ctx.beginPath(); ctx.arc(x - 1, y - lift - 1, 1.5, 0, Math.PI * 2); ctx.fill();
      } else {
        const rr = f.r * (1 + k * 1.7);
        ctx.fillStyle = 'rgba(238,234,222,' + (0.55 * (1 - k)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, Math.PI * 2); ctx.fill();
      }
    }

    /* tap ripples */
    for (let i = R.pings.length - 1; i >= 0; i--) {
      const p = R.pings[i];
      p.t += dt;
      const k = p.t / 0.6;
      if (k >= 1) { R.pings.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(255,236,180,' + ((1 - k) * 0.8).toFixed(3) + ')';
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, 8 + k * 40, 0, Math.PI * 2); ctx.stroke();
    }

    /* soft vignette */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = ctx.createRadialGradient(cssW / 2, cssH / 2, Math.min(cssW, cssH) * 0.42, cssW / 2, cssH / 2, Math.max(cssW, cssH) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4,14,22,0.34)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, cssW, cssH);
  };

  W.Render = R;
})();
