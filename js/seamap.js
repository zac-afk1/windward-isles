/* Windward · full sea chart: look around, zoom, clouds over uncharted water, set a mark */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const S = {};
  const WW = W.WORLD.w, WH = W.WORLD.h;
  const HINT = 'Clouds cover water you have not sailed yet. Tap clear water to set a mark. A green ring marks a contract port.';
  const ZMIN = 1, ZMAX = 8;
  let open = false, dpr = 1, cw = 0, ch = 0, els = null, fit = 1;
  const view = { cx: WW / 2, cy: WH / 2, z: 1 };
  const ptrs = new Map();
  let drag = null, pinch = null, msgTimer = null;

  S.init = function () {
    if (els) return;
    els = {
      btn: document.getElementById('btn-map'),
      screen: document.getElementById('map-screen'),
      canvas: document.getElementById('map-canvas'),
      msg: document.getElementById('map-msg'),
      close: document.getElementById('map-close'),
      done: document.getElementById('map-done'),
      zin: document.getElementById('map-zoomin'),
      zout: document.getElementById('map-zoomout'),
      centre: document.getElementById('map-centre'),
      clear: document.getElementById('map-clear')
    };
    if (!els.screen || !els.canvas) return;
    if (els.btn) els.btn.addEventListener('click', function () { S.open(); });
    [els.close, els.done].forEach(function (b) { if (b) b.addEventListener('click', function () { S.close(); }); });
    els.zin.addEventListener('click', function () { W.Audio.play('click'); zoomAt(cw / 2, ch / 2, 1.45); });
    els.zout.addEventListener('click', function () { W.Audio.play('click'); zoomAt(cw / 2, ch / 2, 1 / 1.45); });
    els.centre.addEventListener('click', function () {
      const ship = W.game.state.ship;
      W.Audio.play('click');
      view.z = Math.max(view.z, 2.2);
      view.cx = ship.x; view.cy = ship.y;
      clampView(); draw();
    });
    els.clear.addEventListener('click', function () { S.clearMark(); });
    els.canvas.addEventListener('pointerdown', onDown);
    els.canvas.addEventListener('pointermove', onMove);
    els.canvas.addEventListener('pointerup', onUp);
    els.canvas.addEventListener('pointercancel', onUp);
    els.canvas.addEventListener('wheel', function (e) {
      if (!open) return;
      e.preventDefault();
      const p = local(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0016));
    }, { passive: false });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        S.close();
        return;
      }
      if ((e.key === 'c' || e.key === 'C') && !open) {
        const G = W.game;
        if (G && G.mode === 'sailing' && !G.paused && !G.encounter && !G.battle) S.open();
      }
    }, true);
    window.addEventListener('resize', function () {
      if (!open) return;
      sizeCanvas(); clampView(); draw();
    });
  };

  /* Small read-only view for checks */
  S.state = function () { return { open: open, cx: view.cx, cy: view.cy, z: view.z, s: fit * view.z, cw: cw, ch: ch }; };

  function local(e) {
    const r = els.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function sizeCanvas() {
    const cv = els.canvas;
    cw = Math.max(1, cv.clientWidth);
    ch = Math.max(1, cv.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    fit = Math.min(cw / WW, ch / WH);
  }

  function worldAt(lx, ly) {
    const s = fit * view.z;
    return { x: (lx - cw / 2) / s + view.cx, y: (ly - ch / 2) / s + view.cy };
  }

  function clampView() {
    const s = fit * view.z;
    const hw = cw / 2 / s, hh = ch / 2 / s;
    view.cx = hw * 2 >= WW ? WW / 2 : W.clamp(view.cx, hw, WW - hw);
    view.cy = hh * 2 >= WH ? WH / 2 : W.clamp(view.cy, hh, WH - hh);
  }

  function zoomAt(lx, ly, factor) {
    const w = worldAt(lx, ly);
    view.z = W.clamp(view.z * factor, ZMIN, ZMAX);
    const s = fit * view.z;
    view.cx = w.x - (lx - cw / 2) / s;
    view.cy = w.y - (ly - ch / 2) / s;
    clampView();
    draw();
  }

  function msg(text, kind) {
    if (!els || !els.msg) return;
    els.msg.textContent = text;
    els.msg.className = 'map-msg' + (kind ? ' ' + kind : '');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () {
      if (els && els.msg) { els.msg.textContent = HINT; els.msg.className = 'map-msg'; }
    }, 3200);
  }

  function syncButtons() {
    if (!els || !els.clear) return;
    els.clear.classList.toggle('hidden', !(W.game && W.game.state && W.game.state.mark));
  }

  /* ---------- open and close ---------- */
  S.open = function () {
    const G = W.game;
    if (!els || !els.screen || open || !G || !G.state) return;
    if (G.mode !== 'sailing' || G.encounter || G.battle || G.paused) return;
    open = true;
    G.paused = true;
    els.screen.classList.remove('hidden');
    W.Audio.play('click');
    clearTimeout(msgTimer);
    els.msg.textContent = HINT;
    els.msg.className = 'map-msg';
    sizeCanvas();
    /* whole chart on wide screens, a closer look around the ship on phones */
    view.z = W.clamp(ch / (fit * WH), 1, 3);
    view.cx = G.state.ship.x;
    view.cy = G.state.ship.y;
    clampView();
    syncButtons();
    draw();
  };

  S.close = function (silent) {
    if (!open) return;
    open = false;
    els.screen.classList.add('hidden');
    ptrs.clear(); drag = null; pinch = null;
    clearTimeout(msgTimer);
    if (W.game) W.game.paused = false;
    if (!silent) W.Audio.play('click');
  };

  /* ---------- mark ---------- */
  S.clearMark = function () {
    const st = W.game && W.game.state;
    if (!st || !st.mark) return;
    const ship = st.ship;
    const end = ship.route && ship.route.length ? ship.route[ship.route.length - 1] : ship.target;
    if (end && Math.hypot(end.x - st.mark.x, end.y - st.mark.y) < 6) {
      ship.target = null; ship.route = [];
    }
    st.mark = null;
    syncButtons();
    draw();
    msg('Mark cleared.', 'ok');
    W.Audio.play('click');
    W.Save.save(st);
  };

  S.loadState = function (st, d) {
    W.Fog.load(st, d.fog);
    st.mark = null;
    const m = d.mark;
    if (m && isFinite(m.x) && isFinite(m.y) && m.x > 50 && m.y > 50 && m.x < WW - 50 && m.y < WH - 50
      && !W.World.islandAt(+m.x, +m.y, 4)) {
      st.mark = { x: +m.x, y: +m.y };
    }
  };

  function onTap(lx, ly) {
    const G = W.game;
    if (!G || !G.state) return;
    const st = G.state, ship = st.ship;
    const wp = worldAt(lx, ly);
    if (wp.x < 60 || wp.y < 60 || wp.x > WW - 60 || wp.y > WH - 60) {
      msg('That is the edge of the chart, Captain.', 'warn');
      W.Audio.play('deny');
      return;
    }
    if (!W.Fog.isKnown(st, wp.x, wp.y)) {
      msg('That water is still under cloud. Sail nearer to chart it.', 'warn');
      W.Audio.play('deny');
      return;
    }
    const port = W.Chart.portAt(wp);
    let c, m;
    if (port) {
      c = W.Chart.courseTo(port, ship);
      m = { x: c.approach.x, y: c.approach.y };
    } else {
      if (W.World.islandAt(wp.x, wp.y, 20)) {
        msg('Ships cannot sail on land. Tap open water.', 'warn');
        W.Audio.play('deny');
        return;
      }
      c = W.Chart.courseToPoint({ x: wp.x, y: wp.y }, ship);
      m = { x: Math.round(wp.x), y: Math.round(wp.y) };
    }
    st.mark = m;
    ship.target = c.target;
    ship.route = c.route;
    W.game.replanT = 0;
    W.Save.save(st);
    W.Render.pingAt(m.x, m.y);
    W.UI.hideHint();
    S.close(true);
    W.UI.toast(port ? 'Mark set on ' + port.name + '. The ship will sail to its pier.' : 'Mark set. Follow the line and the flag.', 'ok', 2800);
    W.Audio.play('click');
  }

  /* ---------- pan and pinch on the chart ---------- */
  function onDown(e) {
    if (!open) return;
    e.preventDefault();
    try { els.canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const p = local(e);
    ptrs.set(e.pointerId, { x: p.x, y: p.y });
    if (ptrs.size === 1) {
      drag = { x: p.x, y: p.y, cx: view.cx, cy: view.cy, moved: false, t: Date.now() };
      pinch = null;
    } else if (ptrs.size === 2) {
      drag = null;
      const pd = twoPointers();
      pinch = { d: pd.d, z: view.z, w: worldAt(pd.mx, pd.my) };
    }
  }

  function twoPointers() {
    const a = [];
    ptrs.forEach(function (v) { a.push(v); });
    const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
    return { d: d, mx: (a[0].x + a[1].x) / 2, my: (a[0].y + a[1].y) / 2 };
  }

  function onMove(e) {
    if (!open || !ptrs.has(e.pointerId)) return;
    e.preventDefault();
    const p = local(e);
    ptrs.set(e.pointerId, { x: p.x, y: p.y });
    if (ptrs.size >= 2 && pinch) {
      const pd = twoPointers();
      view.z = W.clamp(pinch.z * (pd.d / pinch.d), ZMIN, ZMAX);
      const s = fit * view.z;
      view.cx = pinch.w.x - (pd.mx - cw / 2) / s;
      view.cy = pinch.w.y - (pd.my - ch / 2) / s;
      clampView(); draw();
      return;
    }
    if (drag) {
      const dx = p.x - drag.x, dy = p.y - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 7) drag.moved = true;
      if (drag.moved) {
        const s = fit * view.z;
        view.cx = drag.cx - dx / s;
        view.cy = drag.cy - dy / s;
        clampView(); draw();
      }
    }
  }

  function onUp(e) {
    if (!ptrs.has(e.pointerId)) return;
    const p = local(e);
    ptrs.delete(e.pointerId);
    if (drag && ptrs.size === 0) {
      const wasTap = !drag.moved && Date.now() - drag.t < 700;
      drag = null; pinch = null;
      if (wasTap && e.type === 'pointerup') onTap(p.x, p.y);
      return;
    }
    if (ptrs.size < 2) pinch = null;
    if (ptrs.size === 1 && !drag) {
      const rest = [];
      ptrs.forEach(function (v) { rest.push(v); });
      drag = { x: rest[0].x, y: rest[0].y, cx: view.cx, cy: view.cy, moved: true, t: Date.now() };
    }
  }

  /* ---------- drawing ---------- */
  function drawPin(g, x, y) {
    g.save();
    g.translate(x, y);
    g.beginPath(); g.arc(0, 0, 11, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255,122,82,0.22)'; g.fill();
    g.strokeStyle = '#ff7a52'; g.lineWidth = 2.6; g.stroke();
    g.beginPath(); g.arc(0, 0, 3.6, 0, Math.PI * 2);
    g.fillStyle = '#ff7a52'; g.fill();
    g.strokeStyle = '#3a1208'; g.lineWidth = 1.4; g.stroke();
    g.restore();
  }

  function draw() {
    if (!open || !els) return;
    const st = W.game.state, ship = st.ship, ctx = els.canvas.getContext('2d');
    const s = fit * view.z;
    const ox = cw / 2 - view.cx * s, oy = ch / 2 - view.cy * s;
    const vx0 = view.cx - cw / 2 / s, vx1 = view.cx + cw / 2 / s, vy0 = view.cy - ch / 2 / s, vy1 = view.cy + ch / 2 / s;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#08283a';
    ctx.fillRect(0, 0, cw, ch);

    ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);

    /* sea */
    const sea = ctx.createLinearGradient(0, 0, WW * 0.3, WH);
    sea.addColorStop(0, '#19688a'); sea.addColorStop(0.55, '#145c7c'); sea.addColorStop(1, '#0f4f6d');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, WW, WH);

    /* old chart lines */
    ctx.strokeStyle = 'rgba(255,236,190,0.05)';
    ctx.lineWidth = 1 / s;
    ctx.beginPath();
    for (let x = 400; x < WW; x += 400) { ctx.moveTo(x, 0); ctx.lineTo(x, WH); }
    for (let y = 400; y < WH; y += 400) { ctx.moveTo(0, y); ctx.lineTo(WW, y); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,236,190,0.075)';
    ctx.beginPath();
    [[1300, 700], [3900, 2700]].forEach(function (c) {
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        ctx.moveTo(c[0], c[1]);
        ctx.lineTo(c[0] + Math.cos(a) * 3400, c[1] + Math.sin(a) * 3400);
      }
    });
    ctx.stroke();

    /* islands */
    for (let i = 0; i < W.World.islands.length; i++) {
      const isl = W.World.islands[i];
      const pad = isl.pad;
      if (isl.x + pad < vx0 || isl.x - pad > vx1 || isl.y + pad < vy0 || isl.y - pad > vy1) continue;
      ctx.drawImage(isl.sprite, isl.x - pad, isl.y - pad, pad * 2, pad * 2);
    }

    /* chart border */
    ctx.strokeStyle = 'rgba(226,178,74,0.55)';
    ctx.lineWidth = 3 / s;
    ctx.strokeRect(0, 0, WW, WH);

    /* clouds over water not yet charted */
    const fog = W.Fog.layer(st);
    if (fog) ctx.drawImage(fog, 0, 0, WW, WH);

    /* known ports, contract ports, the mark and the ship, in screen pixels */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const names = view.z >= 1.75 || cw >= 640;
    const act = (st.contracts && Array.isArray(st.contracts.active)) ? st.contracts.active : [];
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      let ctN = 0;
      for (let j = 0; j < act.length; j++) if (act[j].to === p.id) ctN++;
      const knownPort = W.Fog.isKnown(st, p.dock.x, p.dock.y);
      if (!knownPort && !ctN) continue;
      const x = (p.dock.x - view.cx) * s + cw / 2, y = (p.dock.y - view.cy) * s + ch / 2;
      if (x < -120 || y < -40 || x > cw + 120 || y > ch + 40) continue;
      ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe08a'; ctx.fill();
      ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1.8; ctx.stroke();
      if (names || ctN) {
        const right = x < cw - 120;
        ctx.font = '700 13px Georgia, "Times New Roman", serif';
        ctx.textAlign = right ? 'left' : 'right'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(10,26,38,0.85)';
        ctx.strokeText(p.name, x + (right ? 8 : -8), y);
        ctx.fillStyle = '#ffe9b8';
        ctx.fillText(p.name, x + (right ? 8 : -8), y);
      }
      if (ctN) {
        /* a green ring and a short label: a contract is waiting at this port */
        ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.strokeStyle = '#8bffbf'; ctx.lineWidth = 2.6; ctx.stroke();
        const right = x < cw - 120;
        ctx.font = '700 10px Georgia, "Times New Roman", serif';
        ctx.textAlign = right ? 'left' : 'right'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,26,38,0.85)';
        const lbl = 'Contract' + (ctN > 1 ? ' ×' + ctN : '');
        ctx.strokeText(lbl, x + (right ? 8 : -8), y + 15);
        ctx.fillStyle = '#8bffbf';
        ctx.fillText(lbl, x + (right ? 8 : -8), y + 15);
      }
    }

    if (st.mark) {
      const mx = (st.mark.x - view.cx) * s + cw / 2, my = (st.mark.y - view.cy) * s + ch / 2;
      if (mx > -20 && my > -20 && mx < cw + 20 && my < ch + 20) drawPin(ctx, mx, my);
    }

    /* the ship */
    const px = (ship.x - view.cx) * s + cw / 2, py = (ship.y - view.cy) * s + ch / 2;
    ctx.save();
    ctx.translate(px, py);
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,236,180,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.rotate(ship.heading);
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-3.5, 0); ctx.lineTo(-7, 7); ctx.closePath();
    ctx.fillStyle = '#fff6d8'; ctx.fill();
    ctx.strokeStyle = '#1a1108'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }

  S.init();
  W.SeaMap = S;
})();
