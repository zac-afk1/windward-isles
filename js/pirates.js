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
        /* the player reached port waters, got too far, or the pirate gave up */
        p.state = 'patrol'; p.chaseT = 0; p.wp = null; p.hot = false;
        p.cooldown = Math.max(p.cooldown, CFG.GIVEUP_CD);
      } else if (dP < CFG.CATCH) {
        p.hot = true;
        ev.caught = p;
        return;
      }
    } else if (p.cooldown <= 0 && !safe && st.pirates.coopT <= 0 && dP < CFG.SIGHT) {
      p.state = 'chase'; p.chaseT = 0; p.stuckT = 0;
      ev.sighted.push(p);
    }
    p.hot = p.state === 'chase';

    /* where to steer */
    let tx, ty, sailMul;
    if (p.state === 'chase') {
      const lead = Math.min(1.1, dP / CFG.SPEED);
      tx = ship.x + Math.cos(ship.heading) * ship.speed * lead;
      ty = ship.y + Math.sin(ship.heading) * ship.speed * lead;
      sailMul = 1;
    } else if (p.cooldown > 0) {
      if (!p.wp) p.wp = waypoint(p, rand, ship.x, ship.y);
      tx = p.wp.x; ty = p.wp.y;
      sailMul = 0.92;
    } else {
      if (!p.wp || W.dist(p.x, p.y, p.wp.x, p.wp.y) < 70) p.wp = waypoint(p, rand);
      tx = p.wp.x; ty = p.wp.y;
      sailMul = 0.6;
    }
    tx = W.clamp(tx, 90, W.WORLD.w - 90);
    ty = W.clamp(ty, 90, W.WORLD.h - 90);

    const want = Math.atan2(ty - p.y, tx - p.x);
    const turn = CFG.TURN * (p.state === 'chase' ? 1.15 : 0.8) * dt;
    p.heading = W.normAngle(p.heading + W.clamp(W.angleDiff(p.heading, want), -turn, turn));

    /* the wind pushes pirates too */
    const target = CFG.SPEED * sailMul * W.Ship.windFactor(p.heading, wind) * CFG.CREW_F;
    p.speed += (target - p.speed) * Math.min(1, dt * 1.3);
    const step = p.speed * dt;
    const nx = p.x + Math.cos(p.heading) * step;
    const ny = p.y + Math.sin(p.heading) * step;
    if (!W.World.islandAt(nx, ny, 18)) {
      p.x = nx; p.y = ny;
      if (p.stuckT > 0) p.stuckT = Math.max(0, p.stuckT - dt * 0.6);
    } else {
      const hx = W.World.islandAt(nx, p.y, 18);
      const hy = W.World.islandAt(p.x, ny, 18);
      let slid = false;
      if (!hx) { p.x = nx; slid = true; }
      if (!hy) { p.y = ny; slid = true; }
      if (slid) { p.speed *= 0.86; p.stuckT += dt * 0.5; }
      else { p.speed *= 0.3; p.stuckT += dt; }
      if (p.state !== 'chase') p.wp = null;
      if (p.stuckT > 2.8) {
        p.stuckT = 0; p.wp = null;
        if (p.state === 'chase') {
          p.state = 'patrol'; p.chaseT = 0; p.hot = false;
          p.cooldown = Math.max(p.cooldown, CFG.GIVEUP_CD);
        }
      }
    }
    p.x = W.clamp(p.x, 70, W.WORLD.w - 70);
    p.y = W.clamp(p.y, 70, W.WORLD.h - 70);
  }

  /* ---------- per-frame update (sailing only) ---------- */

  P.update = function (st, dt, wind) {
    const ev = { sighted: [], caught: null };
    const ps = st.pirates;
    if (!ps) return ev;
    if (ps.coopT > 0) ps.coopT = Math.max(0, ps.coopT - dt);
    if (ps.grace > 0) { ps.grace = Math.max(0, ps.grace - dt); return ev; }

    const rand = Math.random;

    /* sunken ships fade out, then leave the chart */
    for (let i = ps.list.length - 1; i >= 0; i--) {
      const q = ps.list[i];
      if (!q.dead) continue;
      q.sinkT = (q.sinkT || 0) - dt;
      if (q.sinkT <= 0) ps.list.splice(i, 1);
    }

    ps.spawnT -= dt;
    if (ps.spawnT <= 0 && ps.list.length < CFG.MAX) {
      ps.spawnT = CFG.SPAWN_EVERY;
      const p = spawn(st, rand, ps.spawned === 0);
      if (p) { ps.list.push(p); ps.spawned++; }
    }

    for (let i = 0; i < ps.list.length; i++) {
      const q = ps.list[i];
      if (q.dead || q.state === 'battle') continue;
      updateOne(q, st, dt, wind, rand, ev);
      if (ev.caught) break;
    }
    return ev;
  };

  /* ---------- encounter results ---------- */

  /* Gold a pirate asks for. Always affordable. */
  P.demand = function (ship) {
    if (ship.gold <= 0) return 0;
    return Math.min(ship.gold, Math.max(25, Math.min(140, Math.round(ship.gold * 0.12))));
  };

  P.fight = function (ship, p, rand) {
    const guns = (ship.up && ship.up.guns) || 0;
    const df = Math.max(0.55, 1 - 0.08 * guns);   /* guns cut the damage you take */
    const mine = ship.crew + ship.hull / 20 + guns * 4;
    const win = rand() < mine / (mine + p.power);
    const before = ship.hull;
    if (win) {
      const loot = Math.round(60 + p.power * 9 + rand() * 45);
      const dmg = Math.round((4 + p.power * 0.35 + rand() * 4) * df);
      const crewLost = rand() < 0.4 ? 1 : 0;
      ship.gold += loot;
      ship.hull = Math.max(8, ship.hull - dmg);
      ship.crew = Math.max(6, ship.crew - crewLost);
      const lost = Math.round(before - ship.hull);
      return {
        win: true, loot: loot, dmg: lost, crewLost: crewLost,
        msg: 'You beat off the ' + p.name + '! Loot: +' + W.fmt(loot) + ' gold. Hull -' + lost + (crewLost ? ', crew -1' : '') + '.'
      };
    }
    const loss = Math.min(ship.gold, Math.round(40 + p.power * 5 + rand() * 30));
    const dmg = Math.round((9 + p.power * 0.45 + rand() * 5) * df);
    const crewLost = Math.min(Math.max(0, ship.crew - 6), 1 + (rand() < 0.5 ? 1 : 0));
    ship.gold -= loss;
    ship.hull = Math.max(8, ship.hull - dmg);
    ship.crew -= crewLost;
    const lost = Math.round(before - ship.hull);
    return {
      win: false, loss: loss, dmg: lost, crewLost: crewLost,
      msg: 'The ' + p.name + ' takes the fight. You lose ' + W.fmt(loss) + ' gold, ' + lost + ' hull'
        + (crewLost ? ' and ' + crewLost + ' sailor' + (crewLost > 1 ? 's' : '') : '') + '.'
    };
  };

  P.flee = function (ship, p, rand) {
    const before = ship.hull;
    ship.hull = Math.max(5, ship.hull - Math.round(4 + rand() * 6));
    const lost = Math.round(before - ship.hull);
    return { dmg: lost, msg: 'You break away from the ' + p.name + '. Her parting volley costs you ' + lost + ' hull.' };
  };

  P.pay = function (ship, p) {
    const d = P.demand(ship);
    ship.gold -= d;
    return {
      paid: d,
      msg: d > 0
        ? 'You pay ' + W.fmt(d) + ' gold. The ' + p.name + ' lets you pass.'
        : 'You have no gold. The ' + p.name + ' lets you go with a warning.'
    };
  };

  /* After any result: the pirate leaves for a while and no new encounter starts at once */
  P.letGo = function (st, p) {
    p.state = 'patrol'; p.hot = false; p.chaseT = 0; p.stuckT = 0; p.wp = null;
    p.cooldown = CFG.COOLDOWN;
    p.speed *= 0.4;
    st.pirates.coopT = CFG.INTERCEPT_CD;
  };

  W.Pirates = P;
})();
