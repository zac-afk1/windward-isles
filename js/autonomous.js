/* Windward · autonomous fighting ships */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const A = {};

  A.ensureState = function (st) {
    if (!st || !Array.isArray(st.ships)) return;
    st.ships.forEach(function (ship) {
      if (!ship) return;
      if (!Array.isArray(ship.fightLog)) ship.fightLog = [];
      if (typeof ship.stance !== 'string') ship.stance = '';
      if (!isFinite(ship.escortRouteId)) ship.escortRouteId = 0;
      if (!isFinite(ship.autonomousCd)) ship.autonomousCd = 0;
    });
  };

  A.setStance = function (ship, stance, targetId) {
    if (!ship) return { ok: false, msg: 'No ship.' };
    ship.stance = stance || '';
    ship.escortRouteId = targetId || 0;
    if (ship.stance) ship.fightLog = ship.fightLog || [];
    ship._followInit = false;
    return { ok: true, msg: 'Stance set.' };
  };

  A.clearStance = function (ship) {
    if (!ship) return;
    ship.stance = '';
    ship.escortRouteId = 0;
    ship._followInit = false;
  };

  /* A ship sailing with the player keeps station just behind and beside the player's ship.
     It follows the player everywhere, and fights on the player's side in a sea battle. */
  function followPlayer(ship, st, dt, slot) {
    const lead = st.ship;
    if (!lead || ship === lead) return;
    const side = (slot % 2 === 0) ? 1 : -1;
    const row = Math.floor(slot / 2);
    const lateral = 32 + row * 26;
    const behind = 44 + row * 22;
    const tx = lead.x - Math.cos(lead.heading) * behind + Math.cos(lead.heading + Math.PI / 2) * lateral * side;
    const ty = lead.y - Math.sin(lead.heading) * behind + Math.sin(lead.heading + Math.PI / 2) * lateral * side;

    /* first time with you (or left far behind): fall in on the formation at once */
    const far = W.dist(ship.x, ship.y, lead.x, lead.y);
    if (!ship._followInit || far > 1100) {
      ship.x = tx; ship.y = ty;
      ship.heading = lead.heading; ship.speed = lead.speed || 0;
      ship.target = null; ship.route = [];
      ship._followInit = true;
      ship._lastX = ship.x; ship._lastY = ship.y; ship._stuckT = 0;
      return;
    }

    const dx = tx - ship.x, dy = ty - ship.y;
    const d = Math.hypot(dx, dy);
    const maxSpeed = ship.maxSpeed || ship.baseSpeed || W.Ship.MAX_SPEED;
    if (d > 14) {
      const want = Math.atan2(dy, dx);
      const tr = (ship.turnRate || W.Ship.TURN_RATE) * dt;
      ship.heading = W.normAngle(ship.heading + W.clamp(W.angleDiff(ship.heading, want), -tr, tr));
    }
    const wanted = d > 16 ? Math.min(maxSpeed * 1.15, d * 1.8) : 0;
    const accel = (isFinite(ship.accel) && ship.accel > 0) ? ship.accel : 1.5;
    const rate = (wanted < ship.speed ? 2.2 : 1.5) * accel;
    ship.speed += (wanted - ship.speed) * Math.min(1, dt * rate);

    const step = ship.speed * dt;
    const nx = ship.x + Math.cos(ship.heading) * step;
    const ny = ship.y + Math.sin(ship.heading) * step;
    if (!W.World.islandAt(nx, ny, 18)) {
      ship.x = nx; ship.y = ny;
      if (ship._stuckT > 0) ship._stuckT = Math.max(0, ship._stuckT - dt * 0.6);
    } else {
      const hx = W.World.islandAt(nx, ship.y, 18), hy = W.World.islandAt(ship.x, ny, 18);
      let slid = false;
      if (!hx) { ship.x = nx; slid = true; }
      if (!hy) { ship.y = ny; slid = true; }
      ship.speed *= slid ? 0.86 : 0.3;
      ship._stuckT = (ship._stuckT || 0) + dt;
      if (ship._stuckT > 2.5) {
        /* snagged on a headland: fall back into station behind the player */
        ship.x = tx; ship.y = ty;
        ship.heading = lead.heading; ship.speed = lead.speed || 0;
        ship._stuckT = 0;
      }
    }
    ship.x = W.clamp(ship.x, 70, W.WORLD.w - 70);
    ship.y = W.clamp(ship.y, 70, W.WORLD.h - 70);
  }

  A.update = function (st, dt) {
    if (!st) return;
    A.ensureState(st);
    const activeIdx = st.activeShip;
    let followSlot = 0;
    st.ships.forEach(function (ship, idx) {
      if (!ship || idx === activeIdx) return;
      // A ship cannot be in two places at once.
      const onRoute = !!(W.Fleet && typeof W.Fleet.shipRoute === 'function' ? W.Fleet.shipRoute(st, idx) : null);
      if (onRoute) { if (ship.stance === 'follow') ship.stance = ''; ship.escortRouteId = 0; return; }
      const isEscort = !!(W.Routes && typeof W.Routes.isEscort === 'function' && W.Routes.isEscort(st, idx));
      if (isEscort) return;
      if (!ship.stance) return;
      if (ship.stance === 'follow') {
        followPlayer(ship, st, dt, followSlot);
        followSlot++;
        return;
      }
      if ((ship.autonomousCd || 0) > 0) { ship.autonomousCd -= dt; return; }
      // Trigger a fight now and then.
      const pirate = { name: 'Sea Wolf', power: 11 + Math.floor(Math.random() * 9) };
      const res = (W.Combat && typeof W.Combat.fightShip === 'function') ? W.Combat.fightShip(ship, pirate, st, Math.random) : { msg: 'No fight.' };
      const line = (ship.stance === 'patrol' ? 'Patrol' : ship.stance === 'hunt' ? 'Hunt' : 'Escort') + ': ' + res.msg;
      ship.fightLog.unshift(line);
      if (ship.fightLog.length > 6) ship.fightLog = ship.fightLog.slice(0, 6);
      ship.autonomousCd = 25 + Math.random() * 20;
    });
  };

  /* ---------- drawing the escorts that sail with the player ---------- */

  const CLASS_SCALE = { sloop: 0.82, schooner: 0.92, brig: 1.0, frigate: 1.15, galleon: 1.35 };
  const CLASS_MASTS = { sloop: 1, schooner: 2, brig: 2, frigate: 3, galleon: 3 };

  function followList(st) {
    const out = [];
    const ships = (st && st.ships) || [];
    for (let idx = 0; idx < ships.length; idx++) {
      const s = ships[idx];
      if (!s || idx === st.activeShip || s.stance !== 'follow') continue;
      const onRoute = (W.Fleet && typeof W.Fleet.shipRoute === 'function') ? !!W.Fleet.shipRoute(st, idx) : false;
      const escort = (W.Routes && typeof W.Routes.isEscort === 'function') ? W.Routes.isEscort(st, idx) : false;
      if (onRoute || escort) continue;
      out.push(s);
    }
    return out;
  }

  function drawFollowShip(g, s, t) {
    if (W.Render && typeof W.Render.drawVessel === 'function') {
      W.Render.drawVessel(g, s, t, s.palette);
      return;
    }
    const sc = CLASS_SCALE[s.type] || 1;
    const masts = CLASS_MASTS[s.type] || 1;
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.heading);
    g.scale(sc, sc);
    /* wake */
    g.fillStyle = 'rgba(232,246,252,0.28)';
    g.beginPath(); g.ellipse(-46, 0, 22, 7, 0, 0, Math.PI * 2); g.fill();
    /* hull */
    g.fillStyle = '#6b4423';
    g.strokeStyle = '#2e1c0c'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(0, 0, 46, 15, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#8a5a2d';
    g.beginPath(); g.ellipse(4, 0, 34, 9, 0, 0, Math.PI * 2); g.fill();
    /* bowsprit */
    g.strokeStyle = '#3b2410'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(40, 0); g.lineTo(62, 0); g.stroke();
    /* masts and sails */
    for (let m = 0; m < masts; m++) {
      const mx = masts === 1 ? -4 : (masts === 2 ? [-12, 14][m] : [-18, 0, 20][m]);
      g.strokeStyle = '#3b2410'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(mx, 0); g.lineTo(mx, -34); g.stroke();
      const bulge = 10 + Math.sin(t * 2.2 + mx) * 1.5;
      g.fillStyle = '#f6efd9';
      g.strokeStyle = '#caa96a'; g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(mx - 2, -32);
      g.quadraticCurveTo(mx + bulge + 8, -24, mx - 2, -12);
      g.closePath(); g.fill(); g.stroke();
    }
    /* pennant */
    g.fillStyle = '#e2b24a';
    g.beginPath(); g.moveTo(-46, -16); g.lineTo(-58, -12); g.lineTo(-46, -8); g.closePath(); g.fill();
    g.restore();
  }

  function drawFollowShips(st, t, opt) {
    if (!st || (opt && opt.mode && opt.mode !== 'sailing')) return;
    const list = followList(st);
    if (!list.length) return;
    const cv = document.getElementById('game');
    if (!cv || !W.Render || !W.Render.scaleFor) return;
    const g = cv.getContext('2d');
    const view = (typeof W.Render.getView === 'function') ? W.Render.getView() : { w: cv.clientWidth, h: cv.clientHeight };
    if (!view.w || !view.h) return;
    const dpr = cv.width / view.w || 1;
    const scale = W.Render.scaleFor();
    const cam = st.cam || { x: 0, y: 0 };
    g.save();
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const sx = view.w / 2 + (s.x - cam.x) * scale;
      const sy = view.h / 2 + (s.y - cam.y) * scale;
      if (sx < -80 || sy < -80 || sx > view.w + 80 || sy > view.h + 80) continue;
      g.save();
      g.translate(sx, sy);
      g.scale(scale, scale);
      g.translate(-s.x, -s.y);
      drawFollowShip(g, s, t);
      g.restore();
      g.fillStyle = 'rgba(200,230,255,0.95)';
      g.font = '11px sans-serif';
      g.textAlign = 'center';
      g.fillText('Escort', sx, sy - 36 * scale);
    }
    g.restore();
  }

  function patchRender() {
    const R = W.Render;
    if (!R || R._followDraw || typeof R.render !== 'function') return;
    R._followDraw = true;
    const orig = R.render;
    R.render = function (st, t, dt, opt) {
      orig.apply(R, arguments);
      try { drawFollowShips(st, t, opt); } catch (e) {}
    };
  }
  patchRender();

  /* ---------- Fleet screen: a "Sail with me" button on each warship ---------- */

  function addFollowButtons() {
    const body = document.getElementById('fleet-body');
    if (!body) return;
    const stances = body.querySelectorAll('.fleet-stance');
    for (let i = 0; i < stances.length; i++) {
      const box = stances[i];
      if (box.querySelector('[data-follow-idx]')) continue;
      const ref = box.querySelector('button[data-idx]');
      if (!ref) continue;
      const idx = ref.getAttribute('data-idx');
      const btn = document.createElement('button');
      btn.className = 'btn small ghost';
      btn.type = 'button';
      btn.setAttribute('data-follow-idx', idx);
      btn.textContent = 'Sail with me';
      box.appendChild(btn);
    }
  }

  function bootFollowUi() {
    document.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-follow-idx]') : null;
      if (!btn) return;
      const G = W.game;
      const st = G && G.state;
      const idx = +btn.getAttribute('data-follow-idx');
      const ship = st && st.ships ? st.ships[idx] : null;
      if (!ship) return;
      try { if (W.Audio && W.Audio.play) W.Audio.play('click'); } catch (err) {}
      A.setStance(ship, 'follow', 0);
      try { if (W.Save && W.Save.save && st) W.Save.save(st); } catch (err) {}
      if (W.UI && W.UI.toast) W.UI.toast(ship.name + ' will sail with you.', 'ok');
      if (W.FleetMenu && typeof W.FleetMenu.render === 'function') W.FleetMenu.render();
    });
    /* keep the button present whenever the fleet screen redraws */
    setInterval(addFollowButtons, 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootFollowUi);
  else bootFollowUi();

  W.Autonomous = A;
})();
