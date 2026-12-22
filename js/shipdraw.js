/* Windward · detailed ship drawing: per-class hulls, deck fittings, sails, flags and wake */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const R = (W.Render = W.Render || {});

  /* ---------- ship ---------- */
  function hexRgb(hex) {
    if (typeof hex !== 'string') return null;
    let h = hex.trim();
    if (h.charAt(0) !== '#') return null;
    h = h.slice(1);
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    if (h.length !== 6 || /[^0-9a-fA-F]/.test(h)) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function shadeCol(hex, f) {
    const c = hexRgb(hex);
    if (!c) return hex;
    const to = f >= 0 ? 255 : 0, k = Math.min(1, Math.abs(f));
    return 'rgb(' + Math.round(c[0] + (to - c[0]) * k) + ',' + Math.round(c[1] + (to - c[1]) * k) + ',' + Math.round(c[2] + (to - c[2]) * k) + ')';
  }
  function tintCol(hex, a) {
    const c = hexRgb(hex);
    if (!c) return hex;
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function shipGrad(g, key, x0, y0, x1, y1, stops) {
    const cache = drawVessel._grad || (drawVessel._grad = {});
    if (!cache[key]) {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
      cache[key] = gr;
    }
    return cache[key];
  }

  /* hull shapes and rigs for each ship class: local space, bow at +x */
  const SHIP_KINDS = {
    sloop: {
      scale: 0.85, stern: -40, bow: 43, beam: 12.8, sternHalf: 8, shoulder: 9, bowShoulder: 27,
      deckInset: 4.2, castle: 12, jib: 0.9,
      masts: [{ x: -2, half: 16.5, bulge: 17 }], spanker: 0
    },
    schooner: {
      scale: 0.92, stern: -45, bow: 48, beam: 13.2, sternHalf: 8.2, shoulder: 10, bowShoulder: 31,
      deckInset: 4.2, castle: 13, jib: 0.85,
      masts: [{ x: -15, half: 14.5, bulge: 14 }, { x: 11, half: 12.5, bulge: 12.5 }], spanker: 0
    },
    brig: {
      scale: 1.0, stern: -43, bow: 48, beam: 15.2, sternHalf: 10.2, shoulder: 10, bowShoulder: 31,
      deckInset: 4.4, castle: 14, jib: 0.8,
      masts: [{ x: -12, half: 17.5, bulge: 17 }, { x: 15, half: 13.5, bulge: 13 }], spanker: 1
    },
    frigate: {
      scale: 1.12, stern: -48, bow: 53, beam: 15.6, sternHalf: 10, shoulder: 9, bowShoulder: 34,
      deckInset: 4.4, castle: 15, jib: 0.72,
      masts: [{ x: -17, half: 16, bulge: 17 }, { x: 4, half: 15.5, bulge: 16 }, { x: 24, half: 11, bulge: 11.5 }], spanker: 1.15
    },
    galleon: {
      scale: 1.28, stern: -47, bow: 48, beam: 18.6, sternHalf: 14.2, shoulder: 12, bowShoulder: 32,
      deckInset: 4.8, castle: 20, jib: 0.78,
      masts: [{ x: -18, half: 18.5, bulge: 15.5 }, { x: 2, half: 18.5, bulge: 15.5 }, { x: 23, half: 12.5, bulge: 11 }], spanker: 1.35
    }
  };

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

  function hullPath(g, K, inset) {
    const k = inset || 0;
    const sx = K.stern + k * 1.6, bx = K.bow - k * 1.25;
    const bh = Math.max(2, K.beam - k), sh = Math.max(1.5, K.sternHalf - k * 0.85);
    const shx = Math.min(K.shoulder, bx - 16);
    const bs = Math.min(K.bowShoulder, bx - 6);
    g.beginPath();
    g.moveTo(sx, 0);
    g.bezierCurveTo(sx + 5, -sh, sx + 11, -bh, shx, -bh);
    g.bezierCurveTo(bs - 5, -bh, bx - 10, -bh * 0.6, bx, 0);
    g.bezierCurveTo(bx - 10, bh * 0.6, bs - 5, bh, shx, bh);
    g.bezierCurveTo(sx + 11, bh, sx + 5, sh, sx, 0);
    g.closePath();
  }

  function drawSail(g, x0, half, bulge, pal, t, seed, gradKeyBase) {
    const fill = pal.sail1, edge = pal.sailEdge;
    const accent = pal.pennant || pal.deck || '#b3242b';
    const bp = Math.max(0, bulge);
    /* shadow on the deck, drawn first */
    g.save();
    g.translate(-3, 2.6);
    g.beginPath();
    g.moveTo(x0, -half);
    g.bezierCurveTo(x0 + bp * 0.72, -half * 0.94, x0 + bp * 1.06, -half * 0.42, x0 + bp, 0);
    g.bezierCurveTo(x0 + bp * 1.06, half * 0.42, x0 + bp * 0.72, half * 0.94, x0, half);
    g.closePath();
    g.fillStyle = 'rgba(18,10,4,0.20)'; g.fill();
    g.restore();

    const b = bp * (1 + Math.sin(t * 1.8 + seed) * 0.025);
    const sailPath = function () {
      g.beginPath();
      g.moveTo(x0, -half);
      g.bezierCurveTo(x0 + b * 0.72, -half * 0.94, x0 + b * 1.06, -half * 0.42, x0 + b, 0);
      g.bezierCurveTo(x0 + b * 1.06, half * 0.42, x0 + b * 0.72, half * 0.94, x0, half);
      g.quadraticCurveTo(x0 - 1.6, 0, x0, -half);
      g.closePath();
    };
    sailPath();
    g.fillStyle = shipGrad(g, gradKeyBase + '|' + fill + '|' + x0 + '|' + half + '|' + bp, x0, 0, x0 + bp, 0,
      [[0, shadeCol(fill, -0.14)], [0.5, shadeCol(fill, 0.10)], [1, shadeCol(fill, -0.02)]]);
    g.fill();

    /* cloth seams, clipped inside the sail */
    g.save();
    sailPath(); g.clip();
    g.strokeStyle = fill === CORSAIR.sail1 ? 'rgba(0,0,0,0.35)' : 'rgba(92,70,38,0.26)';
    g.lineWidth = 1;
    for (let s = -1; s <= 1; s += 2) {
      const y = s * half * 0.5;
      g.beginPath();
      g.moveTo(x0 - 2, y);
      g.quadraticCurveTo(x0 + b * 0.45, y * 0.92, x0 + b * 1.12, y * 0.80);
      g.stroke();
    }
    /* soft highlight along the belly */
    g.strokeStyle = 'rgba(255,250,235,0.35)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x0 + b * 0.86, -half * 0.55);
    g.quadraticCurveTo(x0 + b * 0.99, 0, x0 + b * 0.86, half * 0.55);
    g.stroke();
    g.restore();

    sailPath();
    g.strokeStyle = edge; g.lineWidth = 1.7; g.stroke();

    /* company colour band near the leech */
    g.beginPath();
    g.moveTo(x0 + b * 0.80, -half * 0.60);
    g.quadraticCurveTo(x0 + b * 0.96, 0, x0 + b * 0.80, half * 0.60);
    g.strokeStyle = tintCol(accent, 0.72); g.lineWidth = 2.2; g.lineCap = 'round';
    g.stroke();

    /* yard across the mast */
    g.strokeStyle = pal.pole || pal.mast || '#2a1a0c';
    g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, -half - 3); g.lineTo(x0, half + 3); g.stroke();
    g.strokeStyle = 'rgba(255,220,150,0.25)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x0 - 0.6, -half - 2); g.lineTo(x0 - 0.6, half + 2); g.stroke();
  }

  function drawJib(g, foreX, tipX, beam, pal, gradKeyBase) {
    const wid = beam * 0.96;
    g.save();
    g.translate(-2.5, 2);
    g.beginPath();
    g.moveTo(foreX, 0); g.lineTo(tipX, 0);
    g.quadraticCurveTo(foreX + 12, -wid * 0.58, foreX + 4, -wid);
    g.closePath();
    g.fillStyle = 'rgba(18,10,4,0.16)'; g.fill();
    g.restore();

    const jibPath = function () {
      g.beginPath();
      g.moveTo(foreX + 1, 0);
      g.lineTo(tipX, 0);
      g.quadraticCurveTo(foreX + 12, -wid * 0.58, foreX + 4, -wid);
      g.closePath();
    };
    jibPath();
    const fill = pal.sail2 || pal.sail1;
    g.fillStyle = shipGrad(g, gradKeyBase + '|jib|' + fill + '|' + foreX + '|' + beam, foreX, 0, tipX, -wid * 0.5,
      [[0, shadeCol(fill, -0.10)], [0.6, shadeCol(fill, 0.12)], [1, shadeCol(fill, -0.04)]]);
    g.fill();
    jibPath();
    g.strokeStyle = pal.sailEdge; g.lineWidth = 1.5; g.lineJoin = 'round'; g.stroke();
    /* staysail seam */
    g.strokeStyle = 'rgba(92,70,38,0.24)'; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(foreX + (tipX - foreX) * 0.45, -0.5);
    g.quadraticCurveTo(foreX + 10, -wid * 0.5, foreX + 5, -wid * 0.82);
    g.stroke();
  }

  function drawSpanker(g, mastX, sternX, size, pal, gradKeyBase) {
    if (!size) return;
    const x0 = sternX + 3, x1 = mastX - 4;
    if (x1 - x0 < 8) return;
    const w = 8.5 * size;
    const spPath = function () {
      g.beginPath();
      g.moveTo(x1, 0);
      g.quadraticCurveTo((x0 + x1) / 2 + 1, -w * 0.60, x0, -w * 0.78);
      g.lineTo(x0, -0.5);
      g.quadraticCurveTo((x0 + x1) / 2, -0.6, x1, 0);
      g.closePath();
    };
    g.save();
    g.translate(-2.5, 2.2);
    spPath(); g.fillStyle = 'rgba(18,10,4,0.18)'; g.fill();
    g.restore();
    const fill = pal.sail2 || pal.sail1;
    spPath();
    g.fillStyle = shipGrad(g, gradKeyBase + '|sp|' + fill + '|' + x0 + '|' + x1, x0, 0, x1, -w,
      [[0, shadeCol(fill, -0.12)], [0.6, shadeCol(fill, 0.08)], [1, shadeCol(fill, -0.05)]]);
    g.fill();
    spPath();
    g.strokeStyle = pal.sailEdge; g.lineWidth = 1.5; g.stroke();
    /* boom and gaff */
    g.strokeStyle = pal.pole || pal.mast || '#2a1a0c'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0 - 1, 0); g.lineTo(x1 + 1, 0); g.stroke();
  }

  function drawVessel(g, ship, t, pal) {
    const _type = (ship && (ship.type || ship.typeId)) || 'sloop';
    const K = SHIP_KINDS[_type] || SHIP_KINDS.sloop;
    const _scale = K.scale;
    const seed = ((ship && ship.x) || 0) * 0.013 + ((ship && ship.y) || 0) * 0.007;
    const gradBase = 'ship|' + _type + '|' + (pal.hull || '') + '|' + (pal.deck || '');
    g.save();
    g.translate(ship.x, ship.y);

    /* shadow */
    g.save(); g.rotate(ship.heading); g.scale(_scale, _scale);
    g.fillStyle = 'rgba(0,0,0,0.24)';
    g.beginPath(); g.ellipse(-2, 8, K.bow + 6, K.beam + 2, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    g.rotate(ship.heading + Math.sin(t * 1.6 + seed) * 0.02);
    g.scale(_scale, _scale);
    const rock = 1 + Math.sin(t * 2.0 + seed) * 0.012;
    g.scale(rock, rock);

    const spd = (ship && isFinite(ship.speed)) ? ship.speed : 0;
    const mov = W.clamp((spd - 8) / 110, 0, 1);

    /* wake: churn and two spreading foam trails behind the stern */
    if (mov > 0.02) {
      const sx = K.stern + 3;
      g.save();
      g.fillStyle = 'rgba(232,246,250,' + (0.20 * mov).toFixed(3) + ')';
      g.beginPath(); g.ellipse(sx - 10, 0, 16, K.sternHalf * 0.85, 0, 0, Math.PI * 2); g.fill();
      for (let s = -1; s <= 1; s += 2) {
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(214,238,246,' + (0.13 * mov).toFixed(3) + ')';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(sx - 2, s * K.sternHalf * 0.45);
        g.quadraticCurveTo(sx - 26, s * (K.sternHalf + 1), sx - 52 - 14 * mov, s * (K.sternHalf + 10 + 7 * mov));
        g.stroke();
        g.strokeStyle = 'rgba(240,250,253,' + (0.40 * mov).toFixed(3) + ')';
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(sx - 2, s * K.sternHalf * 0.55);
        g.quadraticCurveTo(sx - 28, s * (K.sternHalf + 3), sx - 60 - 18 * mov, s * (K.sternHalf + 14 + 9 * mov));
        g.stroke();
        /* a few foam flecks riding the edge of the wake */
        for (let i = 0; i < 3; i++) {
          const k = ((t * 0.9 + i * 0.37 + seed) % 1);
          const fx = sx - 12 - k * (52 + 22 * mov);
          const fy = s * (K.sternHalf * 0.7 + k * (K.sternHalf + 8 + 6 * mov));
          g.fillStyle = 'rgba(240,250,253,' + ((0.42 * mov) * (1 - k)).toFixed(3) + ')';
          g.beginPath(); g.arc(fx, fy, 1.5 + k * 1.6, 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
    }

    /* bowsprit */
    const bowTip = K.bow + 14;
    g.strokeStyle = pal.mast || '#3a2410'; g.lineWidth = 3.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(K.bow - 4, 0); g.lineTo(bowTip, 0); g.stroke();
    g.strokeStyle = 'rgba(255,220,150,0.22)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(K.bow - 2, -0.9); g.lineTo(bowTip - 2, -0.9); g.stroke();

    /* hull */
    hullPath(g, K);
    g.fillStyle = shipGrad(g, gradBase + '|hull', 0, -K.beam, 0, K.beam,
      [[0, shadeCol(pal.hull, 0.26)], [0.45, shadeCol(pal.hull, 0.04)], [1, shadeCol(pal.hull, -0.34)]]);
    g.fill();
    g.lineWidth = 2.4; g.strokeStyle = pal.hullEdge; g.lineJoin = 'round'; g.stroke();

    /* painted wale along the gunwale */
    const accent = pal.pennant || '#b3242b';
    hullPath(g, K, 2.4);
    g.strokeStyle = tintCol(accent, 0.78); g.lineWidth = 1.7; g.stroke();
    hullPath(g, K, 1.2);
    g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1; g.stroke();

    /* bow wave */
    if (mov > 0.02) {
      g.save();
      g.lineCap = 'round';
      for (let s = -1; s <= 1; s += 2) {
        g.strokeStyle = 'rgba(240,250,253,' + (0.55 * mov).toFixed(3) + ')';
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(K.bow - 2, s * 2);
        g.quadraticCurveTo(K.bow - 9, s * (K.beam * 0.72), K.bow - 24, s * (K.beam + 2.5));
        g.stroke();
        g.fillStyle = 'rgba(240,250,253,' + (0.45 * mov).toFixed(3) + ')';
        g.beginPath(); g.arc(K.bow - 12, s * (K.beam * 0.92 + Math.sin(t * 6 + seed + s) * 1.2), 1.8, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(K.bow - 21, s * (K.beam * 0.98 + Math.cos(t * 5 + seed) * 1.4), 1.3, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }

    /* gun ports along the hull band */
    const _guns = (ship && isFinite(ship.baseGuns)) ? ship.baseGuns : 0;
    if (_guns > 0) {
      const x1 = K.stern + 18, x2 = K.bow - 21;
      for (let i = 0; i < _guns; i++) {
        const gx = x1 + (i + 0.5) * (x2 - x1) / _guns;
        for (let s = -1; s <= 1; s += 2) {
          const gy = s * (K.beam * 0.86);
          g.fillStyle = 'rgba(14,8,4,0.88)';
          g.beginPath(); g.arc(gx, gy, 2.2, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(70,56,44,0.95)';
          g.beginPath(); g.arc(gx, gy, 1.1, 0, Math.PI * 2); g.fill();
        }
      }
    }

    /* deck */
    hullPath(g, K, K.deckInset);
    const dk = pal.deck || '#b88549';
    g.fillStyle = shipGrad(g, gradBase + '|deck', 0, -K.beam, 0, K.beam,
      [[0, shadeCol(dk, 0.22)], [0.5, shadeCol(dk, 0.03)], [1, shadeCol(dk, -0.24)]]);
    g.fill();
    g.strokeStyle = pal.deckStroke; g.lineWidth = 1.2; g.stroke();

    /* deck planks and fittings, clipped to the deck */
    g.save();
    hullPath(g, K, K.deckInset + 0.4); g.clip();

    const innerBeam = K.beam - K.deckInset;
    g.strokeStyle = pal.deckLine || 'rgba(70,40,18,0.25)'; g.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      const y = i * innerBeam * 0.36;
      g.beginPath(); g.moveTo(K.stern + 2, y); g.lineTo(K.bow - 2, y); g.stroke();
    }
    /* cross seams between planks */
    for (let x = K.stern + 12; x < K.bow - 8; x += 15) {
      g.beginPath(); g.moveTo(x, -innerBeam); g.lineTo(x, innerBeam); g.stroke();
    }

    /* raised quarterdeck at the stern */
    const qx = K.stern + K.castle;
    g.fillStyle = 'rgba(255,236,196,0.13)';
    g.beginPath();
    g.moveTo(K.stern - 4, -K.beam); g.lineTo(qx, -K.beam);
    g.quadraticCurveTo(qx + 5, 0, qx, K.beam);
    g.lineTo(K.stern - 4, K.beam); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(40,24,10,0.42)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(qx, -K.beam); g.quadraticCurveTo(qx + 5, 0, qx, K.beam); g.stroke();
    g.strokeStyle = 'rgba(255,236,196,0.30)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(qx + 1.8, -K.beam); g.quadraticCurveTo(qx + 6.8, 0, qx + 1.8, K.beam); g.stroke();

    /* forecastle step near the bow */
    const fx = K.bow - 15;
    g.strokeStyle = 'rgba(40,24,10,0.34)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(fx, -K.beam); g.quadraticCurveTo(fx - 4, 0, fx, K.beam); g.stroke();

    /* helm wheel */
    const wx = K.stern + K.castle * 0.52, wy = 0;
    g.strokeStyle = '#2e1c0c'; g.lineWidth = 1.4;
    g.fillStyle = 'rgba(255,236,196,0.18)';
    g.beginPath(); g.arc(wx, wy, 3.2, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(wx - 4.4, wy); g.lineTo(wx + 4.4, wy);
    g.moveTo(wx, wy - 4.4); g.lineTo(wx, wy + 4.4);
    g.moveTo(wx - 3.1, wy - 3.1); g.lineTo(wx + 3.1, wy + 3.1);
    g.moveTo(wx - 3.1, wy + 3.1); g.lineTo(wx + 3.1, wy - 3.1);
    g.stroke();
    g.fillStyle = '#2e1c0c';
    g.beginPath(); g.arc(wx, wy, 1.1, 0, Math.PI * 2); g.fill();

    /* cargo hatch between the wheel and the aft mast */
    const hx = (K.stern + K.castle + (K.masts[0].x - 3)) / 2;
    if (K.masts[0].x - 6 - qx > 8) {
      g.fillStyle = 'rgba(38,23,11,0.42)';
      W.rr(g, hx - 5, -3.6, 10, 7.2, 1.6); g.fill();
      g.strokeStyle = 'rgba(255,226,170,0.30)'; g.lineWidth = 0.9;
      for (let i = -2; i <= 2; i++) {
        g.beginPath(); g.moveTo(hx + i * 1.8, -3.2); g.lineTo(hx + i * 1.8, 3.2); g.stroke();
      }
      g.strokeStyle = 'rgba(38,23,11,0.5)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(hx - 5, 0); g.lineTo(hx + 5, 0); g.stroke();
    }

    /* barrels lashed by the stern rail */
    const bx0 = K.stern + K.castle * 0.16;
    for (let s = -1; s <= 1; s += 2) {
      const by = s * (K.sternHalf - 4.6);
      if (K.sternHalf < 6.5) continue;
      g.fillStyle = shadeCol('#4a2c12', 0.05);
      g.beginPath(); g.arc(bx0, by, 2.3, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,222,164,0.32)'; g.lineWidth = 0.9;
      g.beginPath(); g.arc(bx0, by, 2.3, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,226,170,0.30)';
      g.beginPath(); g.arc(bx0 - 0.7, by - 0.7, 0.8, 0, Math.PI * 2); g.fill();
    }

    /* capstan on the bow deck */
    const fore = K.masts[K.masts.length - 1];
    const capX = Math.min(K.bow - 10, fore.x + fore.bulge + 9);
    g.fillStyle = 'rgba(44,27,12,0.72)';
    g.beginPath(); g.arc(capX, 0, 2.6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,226,170,0.35)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(capX - 3.4, 0); g.lineTo(capX + 3.4, 0); g.stroke();
    g.beginPath(); g.arc(capX, 0, 2.6, 0, Math.PI * 2); g.stroke();

    /* rail highlight along both gunwales */
    g.strokeStyle = pal.rail || 'rgba(255,220,150,0.3)'; g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(K.stern + 4, -K.beam + K.deckInset + 1);
    g.quadraticCurveTo(K.bow - 16, -K.beam + K.deckInset + 1, K.bow - 14, -4);
    g.stroke();
    g.beginPath();
    g.moveTo(K.stern + 4, K.beam - K.deckInset - 1);
    g.quadraticCurveTo(K.bow - 16, K.beam - K.deckInset - 1, K.bow - 14, 4);
    g.stroke();
    g.restore(); /* end deck clip */

    /* standing rigging: forestay and backstays */
    g.strokeStyle = 'rgba(26,16,8,0.45)'; g.lineWidth = 1; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(K.bow - 1, 0); g.lineTo(bowTip - 1, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(bowTip - 3, 0); g.lineTo(fore.x, 0);
    g.stroke();
    for (let i = 0; i < K.masts.length - 1; i++) {
      g.beginPath(); g.moveTo(K.masts[i].x, 0); g.lineTo(K.masts[i + 1].x, 0); g.stroke();
    }

    /* sails: spanker at the stern, then square sails aft to fore, then the jib */
    if (K.spanker) drawSpanker(g, K.masts[0].x, K.stern + K.castle * 0.9, K.spanker, pal, gradBase);
    for (let i = 0; i < K.masts.length; i++) {
      const m = K.masts[i];
      drawSail(g, m.x, m.half, m.bulge, pal, t, seed + i * 1.7 + m.x * 0.1, gradBase);
    }
    if (K.jib) {
      const jm = K.masts[K.masts.length - 1];
      drawJib(g, jm.x + 2, bowTip - 1, (K.beam - K.deckInset) * K.jib * 1.12, pal, gradBase);
    }

    /* masts */
    for (let i = 0; i < K.masts.length; i++) {
      const m = K.masts[i];
      const mr = i === 0 ? 2.7 : (i === 1 ? 2.4 : 2.1);
      g.fillStyle = pal.mast || '#3a2410';
      g.beginPath(); g.arc(m.x, 0, mr, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,220,150,0.28)';
      g.beginPath(); g.arc(m.x - 0.7, -0.7, mr * 0.45, 0, Math.PI * 2); g.fill();
    }

    /* masthead pennant on the main mast, streaming aft */
    const mn = K.masts[0];
    const pw = Math.sin(t * 5.5 + seed * 3) * 2.2;
    g.beginPath();
    g.moveTo(mn.x + 1, 0);
    g.quadraticCurveTo(mn.x - 6, -4.2 + pw * 0.4, mn.x - 15, -3.6 + pw);
    g.quadraticCurveTo(mn.x - 8, 0.4 + pw * 0.5, mn.x - 15, 4.2 + pw);
    g.closePath();
    g.fillStyle = accent;
    g.fill();
    g.strokeStyle = pal.pennantEdge || tintCol(accent, 0.9);
    g.lineWidth = 1; g.lineJoin = 'round'; g.stroke();

    /* stern company flag */
    const wv = Math.sin(t * 6) * 3;
    g.strokeStyle = pal.pole || '#2a1a0c'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(K.stern + 1, 0); g.lineTo(K.stern - 16, 0); g.stroke();
    const fx2 = K.stern - 32, fy = -9 + wv, fw = 26, fh = 17;
    const flagImg = (ship && ship.flag && typeof R.companyFlagImage === 'function') ? R.companyFlagImage(ship.flag) : null;
    g.save();
    g.translate(fx2 + fw / 2, fy + fh / 2);
    g.transform(1, 0, Math.sin(t * 5 + seed) * 0.10, 1, 0, 0);
    if (flagImg && flagImg.complete && flagImg.naturalWidth) {
      g.drawImage(flagImg, -fw / 2, -fh / 2, fw, fh);
    } else {
      g.fillStyle = pal.pennant || '#b3242b'; g.fillRect(-fw / 2, -fh / 2, fw, fh);
    }
    g.strokeStyle = 'rgba(20,12,6,0.72)'; g.lineWidth = 1.2; g.strokeRect(-fw / 2, -fh / 2, fw, fh);
    g.restore();

    g.restore();
  }


  R.vesselDrawer = drawVessel;
  R.drawVessel = function (g, ship, t, pal) {
    drawVessel(g, ship, t, pal || (ship && ship.palette) || MERCHANT);
  };
})();
