/* Windward · ship: sailing feel, cargo, collision */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const S = {};

  S.MAX_SPEED = 155;
  S.TURN_RATE = 2.5;

  /* per-ship defaults fall back to these when no type is known */
  S.typeDefaults = function (typeId) {
    if (W.Ships && W.Ships.byId && W.Ships.byId[typeId]) return W.Ships.byId[typeId];
    return { baseCap: W.CARGO_CAP, baseMaxHull: 100, baseMaxCrew: W.MAX_CREW, baseSpeed: S.MAX_SPEED, turnRate: S.TURN_RATE, baseGuns: 0, accel: 1.5 };
  };

  S.create = function (x, y, heading, typeId) {
    typeId = typeId || 'sloop';
    const t = S.typeDefaults(typeId);
    return {
      type: typeId, typeId: typeId,
      x: x, y: y, heading: heading || 0, speed: 0, sail: 1,
      gold: W.START_GOLD, cargo: {}, cost: {}, cap: t.baseCap,
      hull: t.baseMaxHull, maxHull: t.baseMaxHull, crew: W.START_CREW, maxCrew: t.baseMaxCrew,
      baseCap: t.baseCap, baseMaxHull: t.baseMaxHull, baseMaxCrew: t.baseMaxCrew,
      baseSpeed: t.baseSpeed, maxSpeed: t.baseSpeed, turnRate: t.turnRate, baseGuns: t.baseGuns, accel: t.accel,
      up: { hold: 0, guns: 0, hull: 0, sails: 0 },
      target: null, route: [], scrapCd: 0
    };
  };

  S.cargoUsed = function (ship) {
    let n = 0;
    for (const k in ship.cargo) n += ship.cargo[k];
    return n;
  };
  S.cargoFree = function (ship) { return Math.max(0, ship.cap - S.cargoUsed(ship)); };

  /* ---------- price tracker: average price paid for the goods in the hold ---------- */

  /* Average paid per unit for a good you still hold, or null when you hold none */
  S.costOf = function (ship, goodId) {
    if (!ship.cost) return null;
    const c = ship.cost[goodId];
    return (isFinite(c) && c > 0) ? c : null;
  };

  /* Call BEFORE adding qty to cargo. More of the same good at a new price blends the average. */
  S.recordBuy = function (ship, goodId, qty, total) {
    if (!(qty > 0)) return;
    if (!ship.cost) ship.cost = {};
    const held = ship.cargo[goodId] || 0;
    const old = S.costOf(ship, goodId);
    /* cargo from an old save has no record: count those units at this trade's price */
    const base = held > 0 ? (old == null ? total / qty : old) : 0;
    ship.cost[goodId] = Math.round(((held * base + total) / (held + qty)) * 100) / 100;
  };

  /* Call AFTER taking goods out of cargo. Selling all of the stock clears the record. */
  S.recordSell = function (ship, goodId, left) {
    if (!ship.cost) return;
    if (left <= 0) delete ship.cost[goodId];
  };

  S.crewFactor = function (ship) { const mc = ship.maxCrew || W.MAX_CREW; return 0.72 + 0.28 * Math.min(1, ship.crew / mc); };

  /* Wind blows toward wind.dir. Tailwind fills the sails, headwind slows the ship. */
  S.windFactor = function (heading, wind) {
    const dot = Math.cos(heading - wind.dir);
    return dot >= 0 ? 0.86 + 0.34 * dot : 0.86 + 0.48 * dot;
  };
  S.windMood = function (heading, wind) {
    const f = S.windFactor(heading, wind);
    if (f > 1.02) return 'fair';
    if (f > 0.72) return 'steady';
    return 'against';
  };

  /* ctrl = { point: {x,y}|null (steer toward this world point), steer: -1|0|1 } */
  S.update = function (ship, dt, ctrl, wind, world) {
    const ev = { hit: false, damage: 0, reachedTarget: false };
    if (ship.scrapCd > 0) ship.scrapCd -= dt;

    let wantHeading = ship.heading;
    let turning = false;

    if (ctrl.point) {
      const dx = ctrl.point.x - ship.x, dy = ctrl.point.y - ship.y;
      if (dx * dx + dy * dy > 25) { wantHeading = Math.atan2(dy, dx); turning = true; }
    } else if (ship.target) {
      let dx = ship.target.x - ship.x, dy = ship.target.y - ship.y;
      if (dx * dx + dy * dy < 20 * 20) {
        if (ship.route && ship.route.length) {
          ship.target = ship.route.shift();
          dx = ship.target.x - ship.x; dy = ship.target.y - ship.y;
        } else {
          ship.target = null;
          ev.reachedTarget = true;
        }
      }
      if (ship.target) { wantHeading = Math.atan2(dy, dx); turning = true; }
    }

    if (turning) {
      const diff = W.angleDiff(ship.heading, wantHeading);
      const tr = ship.turnRate || S.TURN_RATE;
      const step = tr * dt;
      ship.heading += W.clamp(diff, -step, step);
    } else if (ctrl.steer) {
      const tr = ship.turnRate || S.TURN_RATE;
      ship.heading += ctrl.steer * tr * dt;
    }
    ship.heading = W.normAngle(ship.heading);

    /* speed */
    const shallow = world.shallowAt(ship.x, ship.y);
    const hullF = ship.hull < 25 ? 0.72 : 1;
    const sailUp = 1 + 0.06 * ((ship.up && ship.up.sails) || 0);
    const copperUp = 1 + 0.04 * ((ship.up && ship.up.copper) || 0);
    const baseSpeed = ship.maxSpeed || ship.baseSpeed || S.MAX_SPEED;
    const targetSpeed = baseSpeed * ship.sail * S.windFactor(ship.heading, wind) * S.crewFactor(ship) * (shallow ? 0.74 : 1) * hullF * sailUp * copperUp;
    /* the ship sails only with a course set or while the helm is held; otherwise it drifts to a stop */
    const active = turning || !!ctrl.steer;
    const wanted = active ? targetSpeed : 0;
    const accel = (isFinite(ship.accel) && ship.accel > 0) ? ship.accel : 1.5;
    const rate = (wanted < ship.speed ? 2.2 : 1.5) * accel;
    ship.speed += (wanted - ship.speed) * Math.min(1, dt * rate);
    if (ship.speed < 0.4 && !active) ship.speed = 0;

    /* move with coast sliding, shore sliding and unstuck push */
    const step = ship.speed * dt;
    const nx = ship.x + Math.cos(ship.heading) * step;
    const ny = ship.y + Math.sin(ship.heading) * step;
    const MARGIN = 20;
    const hit = world.islandAt(nx, ny, MARGIN);
    if (!hit) {
      ship.x = nx; ship.y = ny;
    } else {
      let slid = false;
      const shore = (typeof world.nearestShore === 'function') ? world.nearestShore(ship.x, ship.y) : null;
      if (shore) {
        const vx = Math.cos(ship.heading) * step;
        const vy = Math.sin(ship.heading) * step;
        const dot = vx * shore.nx + vy * shore.ny;
        let sx = vx, sy = vy;
        if (dot < 0) { sx -= dot * shore.nx; sy -= dot * shore.ny; }
        const sx2 = ship.x + sx;
        const sy2 = ship.y + sy;
        if (!world.islandAt(sx2, sy2, MARGIN)) { ship.x = sx2; ship.y = sy2; slid = true; }
      }
      if (!slid) {
        const hitX = world.islandAt(nx, ship.y, MARGIN);
        const hitY = world.islandAt(ship.x, ny, MARGIN);
        if (!hitX) { ship.x = nx; slid = true; }
        if (!hitY) { ship.y = ny; slid = true; }
      }
      if (slid) {
        /* grazed the shore and slid along it: keep the course set */
        ship.speed *= 0.88;
      } else {
        ev.hit = true;
        /* keep the course set: the ship turns and slides free instead of stopping dead */
        ship.speed *= 0.3;
        const shore2 = (typeof world.nearestShore === 'function') ? world.nearestShore(ship.x, ship.y) : null;
        if (shore2) {
          const push = 30 * dt;
          const px = ship.x + shore2.nx * push;
          const py = ship.y + shore2.ny * push;
          if (!world.islandAt(px, py, MARGIN)) { ship.x = px; ship.y = py; }
        }
      }
      if (ship.speed > 80 && ship.scrapCd <= 0) {
        ship.hull = Math.max(5, ship.hull - 3);
        ship.scrapCd = 1.8;
        ev.damage = 3;
      }
    }

    /* stuck detection and gentle push out toward open water */
    if (!ship._lastX) { ship._lastX = ship.x; ship._lastY = ship.y; ship._stuckT = 0; }
    const moved = Math.hypot(ship.x - ship._lastX, ship.y - ship._lastY);
          const expectedMove = Math.max(0.1, ship.speed * dt);
          if (ship.speed > 4 && moved < expectedMove * 0.25) ship._stuckT = (ship._stuckT || 0) + dt;
    else ship._stuckT = Math.max(0, (ship._stuckT || 0) - dt * 2);
    ship._lastX = ship.x; ship._lastY = ship.y;
    if ((ship._stuckT || 0) > 0.4) {
      const shore3 = (typeof world.nearestShore === 'function') ? world.nearestShore(ship.x, ship.y) : null;
      if (shore3) {
        const push = 30 * dt;
        const px = ship.x + shore3.nx * push;
        const py = ship.y + shore3.ny * push;
        if (!world.islandAt(px, py, MARGIN)) { ship.x = px; ship.y = py; }
        ship.speed = Math.max(ship.speed, 6);
      }
      ship._stuckT = 0;
    }

    /* keep some headway under sail */
    if (active && ship.speed < 6) ship.speed = 6;

    ship.x = W.clamp(ship.x, 70, W.WORLD.w - 70);
    ship.y = W.clamp(ship.y, 70, W.WORLD.h - 70);
    return ev;
  };

  W.Ship = S;
})();
