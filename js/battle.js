/* Windward · sea battles in real time: no popup and no pause.
   Any hostile ship that comes within cannon range opens fire at once. Pirates attack on sight.
   With a Letter of Marque, ships of that power's enemies are lawful prizes: they hunt you and
   you may sink them for prize money and favour. You give the gunners their orders: a broadside
   of round shot on Fire, a chain shot that cuts the enemy's rigging, or grapnels to lash her
   alongside and board her deck. You keep the helm the whole time and can sail clear to break off. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const B = { active: false, cb: {} };

  const CFG = {
    RANGE: 520,        /* cannons reach this far */
    ARC: 1.10,         /* a broadside covers this angle either side of abeam (radians): never dead ahead or astern */
    RELOAD: 2.35,      /* base seconds between your broadsides */
    E_RELOAD: 3.6,     /* base seconds between enemy broadsides */
    KEEP_MIN: 180,     /* the enemy tries to stay between these distances */
    KEEP_MAX: 400,
    SPEED: 96,         /* pirate speed in a fight */
    TURN: 1.75,        /* pirate turn rate, radians per second */
    ENGAGE: 430,       /* a hostile ship this close starts the fight */
    BREAK: 980,        /* get this far away and the fight ends */
    BREAK_T: 5,        /* ...after this many seconds out of reach */
    MAX_ENEMIES: 6,    /* most ships on the other side in one fight */
    ALLY_RANGE: 640,   /* player ships this close to you join the fight on your side */
    ALLY_RELOAD: 2.9,  /* seconds between an escort's broadsides */
    CHAIN_RELOAD: 3.2, /* base seconds between your chain shots */
    CHAIN_RIG_T: 5.5,  /* seconds an enemy's rigging stays cut after a chain shot */
    RIG_SPEED: 0.45,   /* enemy speed while her rigging is cut */
    RIG_TURN: 0.55,    /* enemy turn rate while her rigging is cut */
    GRAPPLE_RANGE: 170, /* get this close to throw grapnels */
    GRAPPLE_HOLD: 66,  /* ship-to-ship distance while lashed together */
    BOARD_EVERY: 1.15, /* seconds between boarding clashes */
    BOARD_MAX_T: 30,   /* a boarding that drags this long is called off */
    BOARD_MIN_CREW: 6  /* a crew this small cannot keep boarding */
  };
  B.CFG = CFG;

  /* cb = { toast(msg, kind, ms), save() } */
  B.init = function (cb) { B.cb = cb || {}; };

  function aimAt(ship, p) {
    const dx = p.x - ship.x, dy = p.y - ship.y;
    const dist = Math.hypot(dx, dy) || 1;
    const bearing = Math.atan2(dy, dx);
    const rel = W.angleDiff(ship.heading, bearing);
    return {
      dist: dist, bearing: bearing, rel: rel,
      inRange: dist <= CFG.RANGE,
      broadside: Math.abs(Math.sin(rel)) >= Math.cos(CFG.ARC),
      side: Math.sin(rel) >= 0 ? 1 : -1
    };
  }

  /* a full crew loads the guns faster */
  function reloadTime(ship) {
    const mc = ship.maxCrew || W.MAX_CREW;
    return CFG.RELOAD * (1.18 - 0.3 * W.clamp(ship.crew / mc, 0, 1));
  }
  B.reloadTime = reloadTime;

  /* shot damage: strong at close range, weaker near the edge of the range */
  function rangeFactor(dist) {
    return W.clamp(1.15 - 0.5 * (dist / CFG.RANGE), 0.6, 1);
  }

  /* How square the broadside is: 0 at the edge of the arc, 1 with the enemy right on the beam.
     A square shot lands more of the guns on the target. */
  function squareOf(aim) {
    const arcMin = Math.cos(CFG.ARC);
    return W.clamp((Math.abs(Math.sin(aim.rel)) - arcMin) / (1 - arcMin), 0, 1);
  }

  function aliveEnemies(b) {
    return (b && b.enemies ? b.enemies : []).filter(function (e) { return e && !e.dead && e.hull > 0; });
  }

  function nearestAlive(x, y, list) {
    let best = null, bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.dead || e.hull <= 0) continue;
      const d = W.dist(x, y, e.x, e.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function isNationShip(q) { return !!(q && q.nation); }

  /* Floating salvage: what a sunken ship carried stays on the water for a while.
     Sail close and your crew hauls aboard whatever fits in the hold. */
  const LOOT = { PICK: 85, LIFE: 240 };
  B.LOOT = LOOT;

  function goodsName(id) {
    return (W.Goods && W.Goods.byId && W.Goods.byId[id]) ? W.Goods.byId[id].name : id;
  }

  /* What a ship carried when she went down: nation traders hold _cargo, pirates hold cargo */
  function takeCargo(p) {
    const out = {};
    if (isNationShip(p)) {
      if (p._cargo && p._cargo.good && p._cargo.qty > 0) out[p._cargo.good] = p._cargo.qty;
      p._cargo = null;
    } else if (p.cargo) {
      for (const g in p.cargo) {
        const n = Math.floor(+p.cargo[g] || 0);
        if (n > 0) out[g] = n;
      }
      p.cargo = {};
    }
    return out;
  }

  B.takeCargo = takeCargo;

  function dropLoot(st, x, y, cargo) {
    if (!st || !cargo) return null;
    const ids = Object.keys(cargo);
    if (!ids.length) return null;
    if (!Array.isArray(st.loot)) st.loot = [];
    st._lootSeq = (st._lootSeq || 0) + 1;
    const item = { id: st._lootSeq, x: x, y: y, cargo: cargo, t: 0, life: LOOT.LIFE };
    st.loot.push(item);
    return item;
  }
  B.dropLoot = dropLoot;

  /* One frame of floating salvage: age it out, and pick it up when the player sails over it */
  B.updateLoot = function (st, dt) {
    const list = (st && Array.isArray(st.loot)) ? st.loot : [];
    if (!list.length) return;
    const ship = st.ship;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (!it) { list.splice(i, 1); continue; }
      it.t += dt;
      if (it.t > it.life) { list.splice(i, 1); continue; }
      if (!ship || W.dist(ship.x, ship.y, it.x, it.y) > LOOT.PICK) continue;
      const got = [];
      if (W.Ship.cargoFree(ship) > 0) {
        const ids = Object.keys(it.cargo || {});
        for (let k = 0; k < ids.length; k++) {
          const g = ids[k];
          const want = it.cargo[g] || 0;
          const free = W.Ship.cargoFree(ship);
          const take = Math.min(want, free);
          if (take <= 0) break;
          if (!ship.cargo) ship.cargo = {};
          ship.cargo[g] = (ship.cargo[g] || 0) + take;
          if (W.Ship.recordBuy) W.Ship.recordBuy(ship, g, take, 0);
          it.cargo[g] = want - take;
          if (it.cargo[g] <= 0) delete it.cargo[g];
          got.push(take + ' ' + goodsName(g));
        }
      }
      if (got.length) {
        const leftover = !!(it.cargo && Object.keys(it.cargo).length);
        const fullNow = W.Ship.cargoFree(ship) <= 0;
        if (W.Audio && W.Audio.play) W.Audio.play('buy');
        if (leftover && fullNow) {
          it._fullTold = true;
          if (B.cb.toast) B.cb.toast('Salvage from the wreck: ' + got.join(', ') + '. Your cargo hold is now full.', 'ok', 3400);
        } else if (B.cb.toast) {
          B.cb.toast('Salvage from the wreck: ' + got.join(', ') + '.', 'ok', 3200);
        }
      } else if (!it._fullTold) {
        it._fullTold = true;
        if (B.cb.toast) B.cb.toast('Your cargo hold is full. Sail away and come back for the salvage.', 'warn', 3000);
      }
      if (!it.cargo || !Object.keys(it.cargo).length) list.splice(i, 1);
    }
  };

  /* The ships that fight on the player's side: escorts sailing with you and any of your
     ships (route traders and their escorts) close enough to join the fight. */
  function gatherAllies(st) {
    const ship = st.ship;
    const out = [];
    const ships = st.ships || [];
    for (let idx = 0; idx < ships.length; idx++) {
      const s = ships[idx];
      if (!s || idx === st.activeShip) continue;
      let allied = false;
      if (s.stance === 'follow') allied = true;
      else {
        const onRoute = (W.Fleet && typeof W.Fleet.shipRoute === 'function') ? !!W.Fleet.shipRoute(st, idx) : false;
        const escort = (W.Routes && typeof W.Routes.isEscort === 'function') ? W.Routes.isEscort(st, idx) : false;
        if ((onRoute || escort) && isFinite(s.x) && W.dist(s.x, s.y, ship.x, ship.y) < CFG.ALLY_RANGE) allied = true;
      }
      if (allied) {
        out.push({
          idx: idx, ship: s,
          reload: 0.7 + out.length * 0.45,
          reloadMax: CFG.ALLY_RELOAD
        });
      }
    }
    return out;
  }

  /* Can this ship be attacked right now? Pirates always; nation ships only when our
     Letter of Marque names their power as an enemy. */
  function isFoe(st, q) {
    if (!q || q.dead) return false;
    if (isNationShip(q)) {
      return !!(W.Factions && typeof W.Factions.isLetterFoe === 'function' && W.Factions.isLetterFoe(st, q._nationFaction));
    }
    return q.state === 'chase' || q.state === 'battle';
  }

  function initFoe(q, i, count) {
    if (isNationShip(q)) {
      q.power = q._fpower || 12;
      if (!q._baseHull) q._baseHull = q.maxHull || 100;
      q.maxHull = Math.max(55, Math.round(q._baseHull * 1.15));
      q.hull = q.maxHull;
      q.crew = Math.max(10, Math.round((q.maxCrew || 36) * 0.45));
    } else {
      if (!q._seaMax) q._seaMax = Math.round(52 + (q.power || 12) * 2.2);
      q.maxHull = q._seaMax;
      q.hull = q.maxHull;
      q.crew = Math.max(10, Math.round(8 + (q.power || 12) * 1.5));
    }
    q.dead = false;
    q.state = 'battle';
    q.hot = true;
    q.reload = 1.4 + i * 0.55;
    q.stuckT = 0; q.wp = null;
    q._boardMax = q.crew;
    q._rigT = 0;
    q._sideIdx = i;
    q._sideFlip = 1;
    q._wantR = W.clamp(235 + (i - (count - 1) / 2) * 44, CFG.KEEP_MIN, CFG.KEEP_MAX);
  }

  /* Start the fight if a hostile ship is close enough. seed is the chasing pirate that
     closed in (or null: nation ships near the player are checked too). */
  B.tryEngage = function (st, seed) {
    const G = W.game;
    if (!G || G.battle || !st || !st.ship) return false;
    const ship = st.ship;
    const pirates = (st.pirates && Array.isArray(st.pirates.list)) ? st.pirates.list : [];
    const nations = (st.nations && Array.isArray(st.nations.list)) ? st.nations.list : [];

    let lead = null, leadD = Infinity;
    if (seed && !isNationShip(seed) && seed.state === 'chase' && !seed.dead) {
      lead = seed; leadD = W.dist(ship.x, ship.y, seed.x, seed.y);
    }
    if (!lead) {
      for (let i = 0; i < pirates.length; i++) {
        const q = pirates[i];
        if (!q || q.dead || q.state !== 'chase') continue;
        const d = W.dist(ship.x, ship.y, q.x, q.y);
        if (d <= CFG.ENGAGE && d < leadD) { leadD = d; lead = q; }
      }
    }
    if (!lead) {
      for (let i = 0; i < nations.length; i++) {
        const q = nations[i];
        if (!q || q.dead || q.state === 'battle' || q._sk) continue;
        if (!isFoe(st, q)) continue;
        const d = W.dist(ship.x, ship.y, q.x, q.y);
        if (d <= CFG.ENGAGE && d < leadD) { leadD = d; lead = q; }
      }
    }
    if (!lead) return false;

    /* the band or fleet the leader sails in joins in, up to six ships */
    const pool = isNationShip(lead) ? nations : pirates;
    const group = [];
    for (let i = 0; i < pool.length && group.length < CFG.MAX_ENEMIES; i++) {
      const q = pool[i];
      if (!q || q.dead) continue;
      if (q !== lead) {
        if (!lead.groupId || q.groupId !== lead.groupId) continue;
        if (W.dist(ship.x, ship.y, q.x, q.y) > 1150) continue;
      }
      if (isNationShip(q) && (q.state === 'battle' || q._sk)) continue;
      group.push(q);
    }
    if (!group.length) group.push(lead);

    const enemies = [];
    for (let i = 0; i < group.length; i++) {
      const q = group[i];
      if (q !== lead && isNationShip(q) && !isFoe(st, q)) continue;
      initFoe(q, i, group.length);
      enemies.push(q);
    }
    if (!enemies.length) return false;

    ship.scrapCd = 0;
    G.battle = {
      p: enemies[0], target: enemies[0],
      enemies: enemies,
      allies: gatherAllies(st),
      reload: 0.4, reloadMax: reloadTime(ship),
      chainReload: 0, chainReloadMax: reloadTime(ship) * 1.6,
      grapple: null, grappleSide: 0, board: null,
      t: 0, side: Math.random() < 0.5 ? 1 : -1,
      shots: 0, eShots: 0,
      lostT: 0, loot: 0, prize: 0, sunk: 0, captured: 0
    };
    B.active = true;
    W.Audio.play('alarm');
    W.Render.shake(0.35);
    if (B.cb.toast) {
      if (enemies.length > 1) B.cb.toast('Battle stations! A fleet of ' + enemies.length + ' ships opens fire!', 'warn', 3200);
      else B.cb.toast('Battle stations! The ' + lead.name + ' opens fire!', 'warn', 3200);
    }
    return true;
  };

  /* kept for older callers */
  B.start = function (st, p) { return { ok: B.tryEngage(st, p) }; };

  /* Enemy cannons hit the player */
  function enemyFire(st, p, ship, aim) {
    const G = W.game, b = G && G.battle;
    const px = p.x + Math.cos(p.heading + aim.side * Math.PI / 2) * 34;
    const py = p.y + Math.sin(p.heading + aim.side * Math.PI / 2) * 34;
    W.Audio.play('cannon');
    W.Render.shot(px, py, ship.x + (Math.random() - 0.5) * 16, ship.y + (Math.random() - 0.5) * 16);
    W.Render.shake(0.3);
    if (b) b.eShots++;
    const df = W.Upgrades.damageFactor(ship);
    /* many ships firing at once: each shot does less, so a fleet fight is hard but not instant */
    const crowd = W.clamp(2.2 / Math.max(1, aliveEnemies(b).length), 0.3, 1);
    const dmg = Math.max(2, Math.round((2.5 + (p.power || 12) * 0.28 + Math.random() * 2.2) * df * rangeFactor(aim.dist) * crowd));
    const before = ship.hull;
    ship.hull = Math.max(8, ship.hull - dmg);
    W.Audio.play('thud');
    if (ship.hull <= 10) lose(st, p, Math.max(1, Math.round(before - ship.hull)));
  }

  /* Sink or take one enemy ship. When the last one goes down, the fight is won. */
  function sinkEnemy(st, p, captured) {
    const G = W.game, b = G && G.battle;
    if (!b || p.dead) return;
    if (b.grapple === p) { b.grapple = null; b.grappleSide = 0; b.board = null; }
    /* her cargo goes into the water where she sank, to be picked up after the fight */
    dropLoot(st, p.x, p.y, takeCargo(p));
    p.dead = true; p.sinkT = 1.4; p.state = 'sunk'; p.speed = 0; p.hot = false;
    let gold;
    if (isNationShip(p)) gold = Math.round(90 + (p.power || 12) * 14 + Math.random() * 50);
    else gold = Math.round(60 + (p.power || 12) * 9 + Math.random() * 45);
    if (captured) {
      gold = Math.round(gold * 1.3);
      b.captured = (b.captured || 0) + 1;
    }
    if (isNationShip(p)) {
      b.prize = (b.prize || 0) + gold;
      const enemyFid = p._nationFaction;
      if (W.Factions && enemyFid) {
        /* prize money and favour for taking or sinking a named enemy under our letter */
        if (typeof W.Factions.addRep === 'function') W.Factions.addRep(st, enemyFid, -6, 'prize', false);
        const held = (typeof W.Factions.lettersHeld === 'function') ? W.Factions.lettersHeld(st) : [];
        held.forEach(function (fid) {
          const lf = W.Factions.byId(fid);
          if (lf && (lf.foes || []).indexOf(enemyFid) >= 0) W.Factions.addRep(st, fid, 4, 'prize', true);
        });
      }
    } else {
      b.loot = (b.loot || 0) + gold;
    }
    b.sunk = (b.sunk || 0) + 1;
    const left = aliveEnemies(b).length;
    if (left > 0) {
      if (B.cb.toast) B.cb.toast(captured
        ? 'You boarded and took the ' + p.name + '! ' + left + ' enemy ship' + (left > 1 ? 's' : '') + ' still fighting.'
        : 'You sank the ' + p.name + '! ' + left + ' enemy ship' + (left > 1 ? 's' : '') + ' still fighting.', 'ok', 2600);
      return;
    }
    win(st, p, b);
  }

  function win(st, p, b) {
    const ship = st.ship;
    const total = b.enemies.length;
    const gold = (b.loot || 0) + (b.prize || 0);
    if (gold > 0) ship.gold += gold;
    if (W.Captains && typeof W.Captains.addXp === 'function') W.Captains.addXp(ship, 40 + (total - 1) * 12, st);
    const hadPirate = b.enemies.some(function (e) { return !isNationShip(e); });
    if (hadPirate && W.Factions && typeof W.Factions.addRep === 'function') W.Factions.addRep(st, 'pirates', -5, 'battle', true);
    finish(st, 'win');
    if (B.cb.toast) {
      const kind = (b.prize && b.loot) ? 'Loot and prize money' : (b.prize ? 'Prize money' : 'Loot');
      const many = total > 1 ? (total + ' enemy ships beaten') : (b.captured ? ('You took the ' + p.name + ' as a prize') : ('You sank the ' + p.name));
      const floats = (Array.isArray(st.loot) && st.loot.length) ? ' Cargo floats on the water. Sail over it to haul it in.' : '';
      B.cb.toast('Battle won! ' + many + '. ' + kind + ': +' + W.fmt(gold) + ' gold.' + floats, 'ok', floats ? 5200 : 4200);
    }
  }

  function lose(st, p, hitDmg) {
    const ship = st.ship;
    const b = W.game && W.game.battle;
    const count = b && b.enemies ? b.enemies.length : 1;
    const loss = Math.min(ship.gold, Math.round(40 + (p.power || 12) * 5 + Math.random() * 30));
    const crewLost = Math.min(Math.max(0, ship.crew - 6), 1 + (Math.random() < 0.5 ? 1 : 0));
    ship.gold -= loss;
    ship.crew = Math.max(6, ship.crew - crewLost);
    ship.hull = Math.max(8, ship.hull);
    const dmg = hitDmg || 0;
    finish(st, 'loss');
    if (B.cb.toast) {
      const foe = count > 1 ? 'The enemy fleet' : ('The ' + p.name);
      B.cb.toast(foe + ' takes the fight. You lose ' + W.fmt(loss) + ' gold, ' + dmg + ' hull'
        + (crewLost ? ' and ' + crewLost + ' sailor' + (crewLost > 1 ? 's' : '') : '') + '.', 'warn', 4200);
    }
  }

  /* End the fight. A win leaves the sunken ships to fade; any other result lets the living
     enemies go back to their patrol or their course. */
  function finish(st, result) {
    const G = W.game;
    const b = G && G.battle;
    const enemies = (b && b.enemies) ? b.enemies : [];
    if (b) { b.grapple = null; b.grappleSide = 0; b.board = null; }
    G.battle = null;
    B.active = false;
    if (result === 'win') {
      if (st.pirates) st.pirates.coopT = W.Pirates.CFG.INTERCEPT_CD;
    }
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e) continue;
      e._rigT = 0;
      if (isNationShip(e)) {
        if (e.dead) continue;                /* the nation list fades and removes her */
        if (result !== 'win') {
          e.state = 'patrol'; e.hot = false; e.reload = 0;
          e.hull = Math.max(1, Math.min(e.maxHull, e.hull));
          e._chasing = false; e.target = null;
        }
      } else if (result !== 'win' && !e.dead) {
        if (W.Pirates && typeof W.Pirates.letGo === 'function') W.Pirates.letGo(st, e);
        e.hull = 0; e.maxHull = 0; e.reload = 0; e.hot = false; e._seaMax = 0;
      }
    }
    if (B.cb.save) B.cb.save();
  }

  /* The enemy the crew aims at: in reach on the beam if any, else the nearest */
  function pickTarget(ship, b) {
    if (b.grapple && !b.grapple.dead && b.grapple.hull > 0) return b.grapple;
    const alive = aliveEnemies(b);
    if (!alive.length) return b.p;
    let best = null, bestScore = Infinity;
    for (let i = 0; i < alive.length; i++) {
      const e = alive[i];
      const a = aimAt(ship, e);
      let score = a.dist;
      if (a.inRange && a.broadside) score -= 10000;
      if (e === b.target) score -= 150;
      if (score < bestScore) { bestScore = score; best = e; }
    }
    return best || alive[0];
  }

  /* Your broadside: the crew aims at the enemy and leads the shot */
  function doFire(st, aim, p) {
    const G = W.game, b = G && G.battle;
    if (!b) return { ok: false, why: 'none' };
    const ship = st.ship;
    if (!p) p = b.p;
    b.reloadMax = reloadTime(ship);
    b.reload = b.reloadMax;
    b.shots++;
    const guns = W.Upgrades.guns(ship);
    const px = ship.x + Math.cos(ship.heading + aim.side * Math.PI / 2) * 36;
    const py = ship.y + Math.sin(ship.heading + aim.side * Math.PI / 2) * 36;
    W.Audio.play('cannon');
    W.Render.shot(px, py, p.x + (Math.random() - 0.5) * 18, p.y + (Math.random() - 0.5) * 18);
    W.Render.shake(0.25);
    const cb = (ship.cannonBonus || 0);
    /* a square broadside puts every gun on the target; a glancing shot throws half of them wide */
    const square = squareOf(aim);
    const aimMult = 0.8 + 0.7 * square;
    const dmg = Math.max(3, Math.round((8 + guns * 3.5 + ship.crew * 0.12 + cb * 1) * (0.9 + Math.random() * 0.2) * rangeFactor(aim.dist) * aimMult));
    p.hull = Math.max(0, p.hull - dmg);
    /* tell the player how good that broadside was */
    const label = square > 0.82 ? 'Square broadside!' : (square > 0.45 ? 'Solid hit' : 'Glancing shot');
    if (B.cb.toast) B.cb.toast(label + ' -' + dmg, square > 0.82 ? 'ok' : '', 1500);
    if (p.hull <= 0) {
      sinkEnemy(st, p);
      return { ok: true, hit: true, sunk: true, dmg: dmg };
    }
    return { ok: true, hit: true, sunk: false, dmg: dmg };
  }

  /* Fire your broadside now (the Fire button or key). The crew also fires by itself as soon
     as an enemy is in the arc. */
  B.fire = function (st, target) {
    const G = W.game, b = G && G.battle;
    if (!b) return { ok: false, why: 'none' };
    if (b.board) return { ok: false, why: 'boarding' };
    const ship = st.ship;
    const p = (target && !target.dead && target.hull > 0) ? target : pickTarget(ship, b);
    b.p = p; b.target = p;
    const aim = aimAt(ship, p);
    if (!aim.inRange || !aim.broadside || b.reload > 0) return { ok: false, why: 'not ready' };
    return doFire(st, aim, p);
  };

  /* Chain shot: a separate attack at the enemy's rigging. Light hull damage, and her
     speed and turn rate drop for a few seconds. Needs the enemy in your gun arc. */
  B.chain = function (st, target) {
    const G = W.game, b = G && G.battle;
    if (!b) return { ok: false, why: 'none' };
    if (b.board) return { ok: false, why: 'boarding' };
    if (b.grapple) {
      if (B.cb.toast) B.cb.toast('Cast off the grapnels before firing a chain shot.', 'warn', 1800);
      return { ok: false, why: 'grappled' };
    }
    const ship = st.ship;
    const p = (target && !target.dead && target.hull > 0) ? target : pickTarget(ship, b);
    b.p = p; b.target = p;
    const aim = aimAt(ship, p);
    if (b.chainReload > 0) return { ok: false, why: 'reloading' };
    if (!aim.inRange || !aim.broadside) {
      if (B.cb.toast) B.cb.toast('Chain shot needs the enemy in range and on your beam.', 'warn', 1800);
      return { ok: false, why: 'not ready' };
    }
    b.chainReloadMax = reloadTime(ship) * 1.6;
    b.chainReload = b.chainReloadMax;
    const guns = W.Upgrades.guns(ship);
    const px = ship.x + Math.cos(ship.heading + aim.side * Math.PI / 2) * 36;
    const py = ship.y + Math.sin(ship.heading + aim.side * Math.PI / 2) * 36;
    W.Audio.play('cannon');
    W.Render.shot(px, py, p.x + (Math.random() - 0.5) * 26, p.y + (Math.random() - 0.5) * 26);
    W.Render.shake(0.18);
    const square = squareOf(aim);
    const dmg = Math.max(1, Math.round((2 + guns * 0.8) * rangeFactor(aim.dist) * (0.8 + Math.random() * 0.4)));
    p.hull = Math.max(0, p.hull - dmg);
    p._rigT = CFG.CHAIN_RIG_T + Math.round(square * 2);
    if (B.cb.toast) B.cb.toast('Chain shot! -' + dmg + ' hull, her rigging is cut.', 'ok', 1800);
    if (p.hull <= 0) sinkEnemy(st, p, false);
    return { ok: true, hit: true, dmg: dmg, rigged: p._rigT };
  };

  /* Grapple: when the enemy is close, throw grapnels and lash the two ships together.
     Both ships stop, the enemy's guns go quiet, and you may board her deck. */
  B.grapple = function (st, target) {
    const G = W.game, b = G && G.battle;
    if (!b) return { ok: false, why: 'none' };
    if (b.board) return { ok: false, why: 'boarding' };
    if (b.grapple) return { ok: false, why: 'already' };
    const ship = st.ship;
    let e = (target && !target.dead && target.hull > 0) ? target : null;
    if (e && W.dist(ship.x, ship.y, e.x, e.y) > CFG.GRAPPLE_RANGE) e = null;
    if (!e) {
      const alive = aliveEnemies(b);
      let bestD = CFG.GRAPPLE_RANGE;
      for (let i = 0; i < alive.length; i++) {
        const d = W.dist(ship.x, ship.y, alive[i].x, alive[i].y);
        if (d <= bestD) { bestD = d; e = alive[i]; }
      }
    }
    if (!e) {
      if (B.cb.toast) B.cb.toast('Too far to grapple! Sail closer, then throw the grapnels.', 'warn', 2000);
      return { ok: false, why: 'far' };
    }
    let side = Math.sin(W.angleDiff(ship.heading, Math.atan2(e.y - ship.y, e.x - ship.x))) >= 0 ? 1 : -1;
    const holdAt = function (sd) {
      return { x: ship.x + Math.cos(ship.heading + sd * Math.PI / 2) * CFG.GRAPPLE_HOLD,
               y: ship.y + Math.sin(ship.heading + sd * Math.PI / 2) * CFG.GRAPPLE_HOLD };
    };
    let hp = holdAt(side);
    if (W.World.islandAt(hp.x, hp.y, 20)) { side = -side; hp = holdAt(side); }
    hp.x = W.clamp(hp.x, 70, W.WORLD.w - 70);
    hp.y = W.clamp(hp.y, 70, W.WORLD.h - 70);
    e.x = hp.x; e.y = hp.y; e.heading = ship.heading; e.speed = 0;
    e.reload = Math.max(e.reload || 0, 1.2);
    ship.speed = 0; ship.target = null;
    b.pin = { x: ship.x, y: ship.y, heading: ship.heading };
    b.grapple = e; b.grappleSide = side;
    b.p = e; b.target = e;
    W.Audio.play('thud');
    if (B.cb.toast) B.cb.toast('Grapnels out! You are lashed to the ' + e.name + '. Tap Board! to storm her deck, or cast off.', 'ok', 3600);
    return { ok: true, enemy: e.name };
  };

  /* Let go of the grapnels and pick the fight back up at sea. */
  B.castOff = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b || !b.grapple) return { ok: false, why: 'none' };
    if (b.board) return { ok: false, why: 'boarding' };
    const name = b.grapple.name;
    b.grapple = null; b.grappleSide = 0; b.board = null;
    W.Audio.play('click');
    if (B.cb.toast) B.cb.toast('You cast off the grapnels. The ' + name + ' is free again.', '', 2400);
    return { ok: true };
  };

  /* Boarding: your sailors swing across and fight it out deck to deck in short clashes.
     Drive her crew to zero to take the ship; lose too many sailors and you fall back. */
  B.boardStart = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b || !b.grapple) return { ok: false, why: 'no_grapple' };
    if (b.board) return { ok: false, why: 'boarding' };
    const e = b.grapple;
    if (!e || e.dead || e.hull <= 0) return { ok: false, why: 'none' };
    if ((st.ship.crew || 0) <= CFG.BOARD_MIN_CREW) {
      if (B.cb.toast) B.cb.toast('Too few sailors left to board her. Hire more crew first.', 'warn', 2200);
      return { ok: false, why: 'crew' };
    }
    b.board = { enemy: e, t: 0, next: 0.35, rounds: 0 };
    W.Audio.play('alarm');
    W.Render.shake(0.3);
    if (B.cb.toast) B.cb.toast('Boarders away! Your sailors swing across to the ' + e.name + '.', 'warn', 3000);
    return { ok: true };
  };

  function boardTick(st, b, dt) {
    const ship = st.ship, bd = b.board, e = bd.enemy;
    if (!e || e.dead || e.hull <= 0) { b.board = null; b.grapple = null; return; }
    bd.t += dt;
    bd.next -= dt;
    if (bd.next > 0) return;
    bd.next = CFG.BOARD_EVERY;
    const pc = Math.max(0, Math.round(ship.crew || 0));
    const ec = Math.max(0, Math.round(e.crew || 0));
    const toEnemy = Math.max(1, Math.min(ec, Math.round(0.22 * pc * (0.75 + 0.5 * Math.random()))));
    const room = Math.max(0, pc - CFG.BOARD_MIN_CREW);
    const toPlayer = Math.max(1, Math.min(room, Math.round((0.035 * ec + 0.2) * (0.8 + (e.power || 12) / 60) * (0.7 + 0.6 * Math.random()))));
    e.crew = Math.max(0, ec - toEnemy);
    ship.crew = Math.max(CFG.BOARD_MIN_CREW, pc - toPlayer);
    bd.rounds++;
    W.Audio.play('thud');
    W.Render.shake(0.16);
    const mx = (ship.x + e.x) / 2, my = (ship.y + e.y) / 2;
    if (W.Render.clash) W.Render.clash(mx, my);
    else if (W.Render.shot) W.Render.shot(mx, my, mx + 1, my + 1);
    if (e.crew <= 0) {
      b.board = null; b.grapple = null; b.grappleSide = 0;
      sinkEnemy(st, e, true);
      return;
    }
    if (ship.crew <= CFG.BOARD_MIN_CREW || bd.t >= CFG.BOARD_MAX_T) {
      const name = e.name;
      b.board = null; b.grapple = null; b.grappleSide = 0;
      W.Audio.play('alarm');
      if (B.cb.toast) B.cb.toast('Boarding repelled! You cut the lines and fall back. The ' + name + ' still fights.', 'warn', 3400);
      return;
    }
    if (B.cb.toast) B.cb.toast('Cutlasses clash! You lose ' + toPlayer + ' sailor' + (toPlayer > 1 ? 's' : '') + ', they lose ' + toEnemy + '. Your crew ' + ship.crew + ', theirs ' + e.crew + '.', '', 1300);
  }

  /* The player took the helm by hand */
  B.cancelAuto = function () {};

  /* Break off from the fight: a parting volley costs some hull, more for every enemy still afloat */
  B.flee = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const ship = st.ship;
    const count = aliveEnemies(b).length || 1;
    const before = ship.hull;
    ship.hull = Math.max(5, ship.hull - Math.round(4 + (count - 1) * 2 + Math.random() * 6));
    const lost = Math.round(before - ship.hull);
    W.Audio.play('cannon');
    const who = b.enemies.length > 1 ? 'the enemy fleet' : ('the ' + b.p.name);
    finish(st, 'flee');
    if (B.cb.toast) B.cb.toast('You break away from ' + who + '. Their parting volley costs you ' + lost + ' hull.', 'warn', 4200);
  };

  /* Stop a fight without a result (back to title, new voyage, load) */
  B.abort = function (st) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const enemies = b.enemies || [b.p];
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e || e.dead) continue;
      if (isNationShip(e)) {
        e.state = 'patrol'; e.hot = false; e.reload = 0;
        e.hull = Math.max(1, e.maxHull || e.hull);
        continue;
      }
      e.state = 'patrol'; e.hot = false; e.hull = 0; e.maxHull = 0; e.reload = 0; e._seaMax = 0;
      e.cooldown = 10;
    }
    if (b) { b.grapple = null; b.grappleSide = 0; b.board = null; }
    G.battle = null;
    B.active = false;
  };

  /* Escorts fire a broadside at the nearest enemy in reach */
  function allyTick(st, ally, dt) {
    const G = W.game, b = G && G.battle;
    if (!b || !ally || !ally.ship) return;
    ally.reload -= dt;
    if (ally.reload > 0) return;
    const aship = ally.ship;
    const enemies = aliveEnemies(b);
    if (!enemies.length) return;
    /* do not shoot the ship your boarders are on */
    let e = null, bestD = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const q = enemies[i];
      if (b.board && q === b.grapple) continue;
      const d = W.dist(aship.x, aship.y, q.x, q.y);
      if (d < bestD) { bestD = d; e = q; }
    }
    if (!e) return;
    const dist = bestD;
    if (dist > CFG.RANGE * 0.96) return;
    ally.reload = ally.reloadMax + Math.random() * 0.7;
    const guns = W.Upgrades.guns(aship);
    const side = 1;
    const px = aship.x + Math.cos(aship.heading + side * Math.PI / 2) * 30;
    const py = aship.y + Math.sin(aship.heading + side * Math.PI / 2) * 30;
    W.Audio.play('cannon');
    W.Render.shot(px, py, e.x + (Math.random() - 0.5) * 18, e.y + (Math.random() - 0.5) * 18);
    const dmg = Math.max(2, Math.round((5 + guns * 2.2 + aship.crew * 0.05) * rangeFactor(dist) * (0.8 + Math.random() * 0.4)));
    e.hull = Math.max(0, e.hull - dmg);
    if (e.hull <= 0) sinkEnemy(st, e);
  }

  /* One frame of the fight (sailing only) */
  B.tick = function (st, dt, wind) {
    const G = W.game, b = G && G.battle;
    if (!b) return;
    const ship = st.ship;
    b.t += dt;
    if (b.reload > 0) b.reload = Math.max(0, b.reload - dt);
    if (b.chainReload > 0) b.chainReload = Math.max(0, b.chainReload - dt);
    if (b.grapple && b.grapple.dead) { b.grapple = null; b.board = null; b.grappleSide = 0; }
    if (b.grapple) {
      /* held fast by the grapnels: the helm has no way on her while lashed alongside */
      if (b.pin) { ship.x = b.pin.x; ship.y = b.pin.y; ship.heading = b.pin.heading; }
      ship.speed = 0; ship.target = null;
    }

    const alive = aliveEnemies(b);
    if (!alive.length) { finish(st, 'win'); return; }

    const target = b.grapple ? b.grapple : pickTarget(ship, b);
    b.p = target; b.target = target;

    /* break off at sea: sail out of reach, or reach the shelter of a port */
    let nearest = Infinity;
    for (let i = 0; i < alive.length; i++) nearest = Math.min(nearest, W.dist(ship.x, ship.y, alive[i].x, alive[i].y));
    const safe = (W.Pirates && typeof W.Pirates.inPortWater === 'function' && W.Pirates.inPortWater(st));
    if (nearest > CFG.BREAK) b.lostT = (b.lostT || 0) + dt; else b.lostT = 0;
    if (safe || b.lostT > CFG.BREAK_T) {
      finish(st, 'break');
      if (B.cb.toast) {
        B.cb.toast(safe ? 'You reach the shelter of port water and the fight breaks off.'
          : 'You slip away into open water. The fight is over.', 'ok', 3400);
      }
      return;
    }

    /* a boarding in progress: the crews clash until one side gives way */
    if (b.board) {
      boardTick(st, b, dt);
      if (!G.battle) return;
    }

    /* each enemy circles the player, keeping her broadside ready */
    for (let i = 0; i < b.enemies.length; i++) {
      const p = b.enemies[i];
      if (!p || p.dead) continue;
      if (p._rigT > 0) p._rigT = Math.max(0, p._rigT - dt);
      /* a grappled enemy stays lashed alongside, her crew busy with the lines */
      if (b.grapple === p) {
        const sd = b.grappleSide || 1;
        p.x = W.clamp(ship.x + Math.cos(ship.heading + sd * Math.PI / 2) * CFG.GRAPPLE_HOLD, 70, W.WORLD.w - 70);
        p.y = W.clamp(ship.y + Math.sin(ship.heading + sd * Math.PI / 2) * CFG.GRAPPLE_HOLD, 70, W.WORLD.h - 70);
        p.heading = ship.heading; p.speed = 0;
        continue;
      }
      const dx = ship.x - p.x, dy = ship.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const toP = Math.atan2(dy, dx);
      const wantR = p._wantR || (CFG.KEEP_MIN + CFG.KEEP_MAX) / 2;
      const radial = W.clamp((d - wantR) / 120, -1, 1);
      const sideSign = ((p._sideIdx % 2 === 0) ? b.side : -b.side) * (p._sideFlip || 1);
      const tangent = toP + sideSign * Math.PI / 2;
      let wx = Math.cos(tangent) + Math.cos(toP) * radial;
      let wy = Math.sin(tangent) + Math.sin(toP) * radial;
      /* islands: turn away and switch the side we circle on */
      const probe = 90;
      if (W.World.islandAt(p.x + Math.cos(p.heading) * probe, p.y + Math.sin(p.heading) * probe, 40) ||
          W.World.islandAt(p.x + Math.cos(Math.atan2(wy, wx)) * probe, p.y + Math.sin(Math.atan2(wy, wx)) * probe, 40)) {
        p._sideFlip = -(p._sideFlip || 1);
        wx = Math.cos(toP) * (d > wantR ? 1 : -1) + Math.cos(tangent + Math.PI) * 0.6;
        wy = Math.sin(toP) * (d > wantR ? 1 : -1) + Math.sin(tangent + Math.PI) * 0.6;
      }
      const want = Math.atan2(wy, wx);
      const rigged = p._rigT > 0;
      const turn = (isNationShip(p) ? Math.max(1.4, (p.turnRate || 1.8) * 0.85) : CFG.TURN) * (rigged ? CFG.RIG_TURN : 1) * dt;
      p.heading = W.normAngle(p.heading + W.clamp(W.angleDiff(p.heading, want), -turn, turn));
      const base = isNationShip(p) ? ((p.maxSpeed || 130) * 0.62) : CFG.SPEED;
      const targetSpeed = base * (rigged ? CFG.RIG_SPEED : 1) * W.Ship.windFactor(p.heading, wind);
      p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 1.5);
      const step = p.speed * dt;
      const nx = p.x + Math.cos(p.heading) * step, ny = p.y + Math.sin(p.heading) * step;
      if (!W.World.islandAt(nx, ny, 18)) {
        p.x = nx; p.y = ny;
      } else {
        const hx = W.World.islandAt(nx, p.y, 18), hy = W.World.islandAt(p.x, ny, 18);
        let slid = false;
        if (!hx) { p.x = nx; slid = true; }
        if (!hy) { p.y = ny; slid = true; }
        p.speed *= slid ? 0.8 : 0.3;
        p._sideFlip = -(p._sideFlip || 1);
      }
      p.x = W.clamp(p.x, 70, W.WORLD.w - 70);
      p.y = W.clamp(p.y, 70, W.WORLD.h - 70);
    }

    /* your gunners wait for your order: tap Fire when the enemy is square on your beam */

    /* your escorts fire on the nearest enemy in reach */
    for (let i = 0; i < b.allies.length; i++) {
      allyTick(st, b.allies[i], dt);
      if (!G.battle) return;
    }

    /* enemy fire: every living enemy ship shoots when her broadside bears */
    for (let i = 0; i < b.enemies.length; i++) {
      const p = b.enemies[i];
      if (!p || p.dead) continue;
      if (b.grapple === p) continue;   /* lashed alongside: her guns are silent */
      p.reload = Math.max(0, (p.reload || 0) - dt);
      if (p.reload <= 0) {
        const eAim = aimAt(p, ship);
        if (eAim.inRange && eAim.broadside) {
          p.reload = CFG.E_RELOAD + Math.random() * 0.6;
          enemyFire(st, p, ship, eAim);
          if (!G.battle) return;
        }
      }
    }
  };

  /* Read-only view for the screen and for checks */
  B.state = function () {
    const G = W.game, b = G && G.battle;
    if (!b) return null;
    const ship = G.state.ship, p = b.p;
    const aim = aimAt(ship, p);
    const g = (b.grapple && !b.grapple.dead && b.grapple.hull > 0) ? b.grapple : null;
    let nearest = Infinity, nearE = null;
    (b.enemies || []).forEach(function (e) {
      if (!e || e.dead || e.hull <= 0) return;
      const d = W.dist(ship.x, ship.y, e.x, e.y);
      if (d < nearest) { nearest = d; nearE = e; }
    });
    return {
      enemy: p.name, power: p.power, hull: p.hull, maxHull: p.maxHull,
      reload: b.reload, reloadMax: b.reloadMax, enemyReload: p.reload, t: b.t,
      dist: Math.round(aim.dist), bearing: aim.bearing, inRange: aim.inRange, broadside: aim.broadside, square: squareOf(aim),
      shots: b.shots, eShots: b.eShots,
      enemies: (b.enemies || []).map(function (e) {
        return { name: e.name, hull: Math.round(e.hull), maxHull: e.maxHull, power: e.power, sunk: !!e.dead };
      }),
      enemyCount: aliveEnemies(b).length,
      allyCount: (b.allies || []).length,
      chainReload: b.chainReload || 0, chainReloadMax: b.chainReloadMax || 0,
      chainReady: !b.board && !g && (b.chainReload || 0) <= 0,
      rigged: !!(p && p._rigT > 0),
      crew: Math.round(ship.crew || 0),
      grapple: g ? { name: g.name, crew: Math.round(g.crew || 0), side: b.grappleSide || 1 } : null,
      grappleReady: !g && !b.board && !!nearE && nearest <= CFG.GRAPPLE_RANGE,
      nearestDist: Math.round(nearest === Infinity ? 0 : nearest),
      board: b.board ? { name: b.board.enemy.name, t: b.board.t, rounds: b.board.rounds, enemyCrew: Math.round(b.board.enemy.crew || 0) } : null
    };
  };

  /* fights between other ships live in js/skirmish.js: load it right after this file */
  if (!W.Skirmish && typeof document !== 'undefined' && typeof document.write === 'function') {
    document.write('<script src="js/skirmish.js"><\/script>');
  }

  W.Battle = B;
})();
