/* Windward · pirates: roaming ships, chase logic, encounter rolls */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const P = {};

  const CFG = {
    GRACE: 27,          /* seconds of sailing before the first pirate appears (3 game days) */
    MAX: 3,             /* pirates on the chart at once */
    SPAWN_EVERY: 9,     /* seconds between spawn checks */
    SPAWN_MIN: 950,     /* a new pirate appears this far from the player ... */
    SPAWN_MAX: 1900,    /* ... or this far */
    SAFE_PORT: 560,     /* pirates never chase inside this radius of a port dock */
    SIGHT: 620,         /* distance at which a pirate starts a chase */
    LOSE: 1150,         /* chase ends if the player gets this far away */
    CATCH: 78,          /* distance that starts an encounter */
    CHASE_MAX: 42,      /* a chase gives up after this many seconds */
    GIVEUP_CD: 8,       /* short rest after a chase ends without a fight */
    COOLDOWN: 34,       /* seconds a pirate keeps away after an encounter */
    SPEED: 124,         /* base pirate speed; the player's base is 155 */
    CREW_F: 0.95,       /* pirate crew factor */
    TURN: 1.9,          /* pirate turn rate, radians per second */
    INTERCEPT_CD: 10,   /* quiet seconds after an encounter before another can start */
    NAMES: ['Black Gull', 'Sea Wolf', 'Night Raven', 'Iron Shark', 'Red Tide', 'Dread Corsair', 'Salt Ghost', 'Broken Oar']
  };
  P.CFG = CFG;

  /* ---------- helpers ---------- */

  function portWater(st) {
    const s = st.ship;
    for (let i = 0; i < W.PORTS.length; i++) {
      const dk = W.PORTS[i].dock;
      if (W.dist(s.x, s.y, dk.x, dk.y) < CFG.SAFE_PORT) return true;
    }
    return false;
  }
  P.inPortWater = portWater;

  function openSea(x, y, margin) {
    if (x < 130 || y < 130 || x > W.WORLD.w - 130 || y > W.WORLD.h - 130) return false;
    if (W.World.islandAt(x, y, margin)) return false;
    const st = (W.game && W.game.state) ? W.game.state : null;
    for (let k = 0; k < W.PORTS.length; k++) {
      const dk = W.PORTS[k].dock;
      const rad = (st && W.Buildings && W.Buildings.isFortified && W.Buildings.isFortified(st, W.PORTS[k].id)) ? (CFG.SAFE_PORT * 1.6) : (CFG.SAFE_PORT * 0.9);
      if (W.dist(x, y, dk.x, dk.y) < rad) return false;
    }
    return true;
  }

  /* A patrol point, or (with fromX/fromY) a point away from the player */
  function waypoint(p, rand, fromX, fromY) {
    const away = typeof fromX === 'number';
    for (let i = 0; i < 18; i++) {
      const a = away ? Math.atan2(p.y - fromY, p.x - fromX) + (rand() - 0.5) * 1.4 : rand() * Math.PI * 2;
      const d = away ? 560 + rand() * 420 : 300 + rand() * 460;
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (openSea(x, y, 70)) return { x: x, y: y };
    }
    return {
      x: W.clamp(p.x + (rand() - 0.5) * 400, 130, W.WORLD.w - 130),
      y: W.clamp(p.y + (rand() - 0.5) * 400, 130, W.WORLD.h - 130)
    };
  }

  function spawn(st, rand, weak) {
    const ship = st.ship;
    let loc = null;
    for (let i = 0; i < 60 && !loc; i++) {
      const a = rand() * Math.PI * 2;
      const d = CFG.SPAWN_MIN + rand() * (CFG.SPAWN_MAX - CFG.SPAWN_MIN);
      const x = ship.x + Math.cos(a) * d, y = ship.y + Math.sin(a) * d;
      if (x < 160 || y < 160 || x > W.WORLD.w - 160 || y > W.WORLD.h - 160) continue;
      if (W.World.islandAt(x, y, 80)) continue;
      let clear = true;
      for (let k = 0; k < W.PORTS.length; k++) {
        const dk = W.PORTS[k].dock;
        const rad = (W.Buildings && W.Buildings.isFortified && W.Buildings.isFortified(st, W.PORTS[k].id)) ? (CFG.SAFE_PORT + 500) : (CFG.SAFE_PORT + 100);
        if (W.dist(x, y, dk.x, dk.y) < rad) { clear = false; break; }
      }
      if (clear) loc = { x: x, y: y };
    }
    if (!loc) return null;

    const p = {
      id: ++st.pirates.nextId,
      name: CFG.NAMES[Math.floor(rand() * CFG.NAMES.length)],
      x: loc.x, y: loc.y, heading: rand() * Math.PI * 2, speed: 40,
      type: (Math.random() < 0.5 ? 'sloop' : 'brig'),
      /* the first pirate a new player meets is always the weakest kind */
      power: weak ? 10 + Math.floor(rand() * 3) : 11 + Math.floor(rand() * 9),
      state: 'patrol', cooldown: 0, chaseT: 0, stuckT: 0, wp: null, hot: false
    };
    p.wp = waypoint(p, rand);
    return p;
  }

  /* ---------- one pirate ---------- */

  function updateOne(p, st, dt, wind, rand, ev) {
    const ship = st.ship;
    const dP = W.dist(p.x, p.y, ship.x, ship.y);
    const safe = portWater(st);

    if (p.cooldown > 0) {
      p.cooldown -= dt;
      if (p.cooldown <= 0) { p.cooldown = 0; p.wp = null; }
    }

    if (p.state === 'chase') {
      p.chaseT += dt;
      if (safe || dP > CFG.LOSE || p.chaseT > CFG.CHASE_MAX || p.cooldown > 0) {
        /* the player reached port water // escaped. */
        p.state = 'patrol'; p.hot = false; p.chaseT = 0; p.wp = null;
        p.cooldown = CFG.GIVEUP_CD;
        st.pirates.coopT = CFG.INTERCEPT_CD;
        return;
      }
    }
    if (p.state === 'chase') {
      const target = { x: ship.x, y: ship.y };
      const toP = Math.atan2(target.y - p.y, target.x - p.x);
      const turn = CFG.TURN * dt;
      p.heading = W.clamp(W.normAngle(p.heading + W.clamp(W.angleDiff(p.heading, toP), -turn, turn)), -3.1416, 3.1416);
      const targetSpeed = CFG.SPEED * W.Ship.windFactor(p.heading, wind);
      p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 1.5);
      const step = p.speed * dt;
      const nx = p.x + Math.cos(p.heading) * step, ny = p.y + Math.sin(p.heading) * step;
      if (!W.World.islandAt(nx, ny, 18)) {
        p.x = nx; p.y = ny;
      } else {
        p.speed *= 0.3;
        p.heading = W.clamp(W.normAngle(p.heading + 3.14), -3.1416, 3.1416);
      }
      p.x = W.clamp(p.x, 70, W.WORLD.w - 70);
      p.y = W.clamp(p.y, 70, W.WORLD.h - 70);
    }

    if (p.cooldown <= 0 && p.state === 'patrol' && dP < CFG.CATCH && !safe) {
      p.state = 'chase'; p.hot = true;
      p.chaseT = 0;
      p.wp = waypoint(p, waypoint.random ? waypoint.random : Math.random);
    }

    if (p.cooldown <= 0 && p.state === 'patrol' && dP < CFG.SIGHT && !safe) {
      p.wp = playerWaypoint(n);
    }

    if (p.wp && p.state === 'patrol') {
      const wPx = p.wp.x, wPy = p.wp.y;
      const target = { x: wPx, y: wPy };
      const toP = Math.atan2(wPy - p.y, wPx - p.x);
      const turn = CFG.TURN * dt;
      p.heading = W.clamp(W.normAngle(p.heading + W.clamp(W.angleDiff(pheading, toP), -turn, turn)), 3.1416, 3.1416);
      const targetSpeed = CFG.SPEED * 0.85 * W.Ship.windFactor(pheading, wind);
      p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 1.5);
      const step = p.speed * dt;
      const nx = p.x + Math.cos(p.heading) * step, ny = p.y + Math.sin(p.heading) * step;
      if (!W.World.islandAt(nx, ny, 18)) {
        p.x = nx; p.y = ny;
      } else {
        p.speed *= 0.3;
        p.heading = W.clamp(W.normAngle(p.heading + 3.14), -3.1416, 3.1416);
      }
      p.x = W.clamp(p.x, 70, W.WORLD.w - 70);
      p.y = W.clamp(p.y, 70, W.WORLD.h - 70);
      if (W.dist(p, wPx, wPy) < 32) p.wp = null;
    }

    if (dP < CFG.CATCH && !safe && !portWater(st)) {
      /* encounter starts */
      p.hot = true;
      p.state = 'attack';
      p.wp = null;
      playerEncounter(st, p, rand);
    }
  };

  /* ---------- group update ---------- */

  Pupdate = function (st, dt, wind, pred) {
    const context = (st && st.pirates) ? st.pirates : { list: [], nextId: 0, grace: 0, spawnT: 0, coopT: 0, spawned: 0 };
    if (!context.list) context.list = [];
    if (context.grace > 0) context.grace = Math.max(0, context.grace - dt);
    const rand = pred || Math.random;
    const player = st.ship;
    const weak = (st && st.day < 10) || (context.count === 0);
    for (let i = context.list.length - 1; i >= 0; i--) {
      const p = context.list[i];
      if (!p || p.rounded) { context.list.splice(i, 1); continue; }
      const dP = W.dist(p.x, p.y, player.x, player.y);
      if (dP > 1800) { context.list.splice(i, 1); continue; }
      if (p.hot) {
        const result = updateOne(p, st, dt, wind, rand, pred);
        if (result) {
          predict();
          return;
        }
      } else {
        updateOne(p. st, dt, wind, rand);
      }
    }
    context.coopT = Math.max(0, context.coopT - dt);
    context.spawnT = Math.max(0, context.spawnT - dt);
    if (context.grace > 0) return;
    if (context.coopT > 0) {
      if (context.spawnT - dt <= 0) context.coopT = 0;
      return;
    }
    if (context.spawnT > 0) return;
    const max = (weak ? 1 : CFG.MAX);
    if (context.list.length >= max) { context.spawnT = CFG.SPAWN_EVERY; return; }
    const playerWind = W.Wind.dir(1) * 5;
    const new = spawnst, rand, weak);
    if (new) {
      context.list.push(new);
      context.spawned = (context.spawned || 0) + 1;
      context.coopT = 0;
    }
    context.spawnT = CFG.SPAWN_EVERY;
  };

  P.update = Pupdate;
  W.pirates = P);
})();
