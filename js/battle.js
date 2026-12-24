/* Windward · sea battles in real time: no popup and no pause.
   Any hostile ship that comes within cannon range opens fire at once. Pirates attack on sight.
   With a Letter of Marque, ships of that power's enemies are lawful prizes: they hunt you and
   you may sink them for prize money and favour. Your crew fires whenever an enemy lies in the
   arc of your guns; you keep the helm the whole time and can sail clear to break off. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const B = { active: false, cb: {} };

  const CFG = {
    RANGE: 520,        /* cannons reach this far */
    ARC: 1.10,         /* a broadside covers this angle either side of abeam (radians): never dead ahead or astern */
    RELOAD: 1.9,       /* base seconds between your broadsides */
    E_RELOAD: 2.8,     /* base seconds between enemy broadsides */
    KEEP_MIN: 180,     /* the enemy tries to stay between these distances */
    KEEP_MAX: 400,
    SPEED: 96,         /* pirate speed in a fight */
    TURN: 1.75,        /* pirate turn rate, radians per second */
    ENGAGE: 430,       /* a hostile ship this close starts the fight */
    BREAK: 980,        /* get this far away and the fight ends */
    BREAK_T: 5,        /* ...after this many seconds out of reach */
    MAX_ENEMIES: 6,    /* most ships on the other side in one fight */
    ALLY_RANGE: 640,   /* player ships this close to you join the fight on your side */
    ALLY_RELOAD: 2.9   /* seconds between an escort's broadsides */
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
      q.maxHull = Math.max(40, Math.round((q.maxHull || 100) * 0.85));
      q.hull = q.maxHull;
    } else {
      if (!q._seaMax) q._seaMax = Math.round(34 + (q.power || 12) * 1.6);
      q.maxHull = q._seaMax;
      q.hull = q.maxHull;
    }
    q.dead = false;
    q.state = 'battle';
    q.hot = true;
    q.reload = 1.4 + i * 0.55;
    q.stuckT = 0; q.wp = null;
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
      t: 0, side: Math.random() < 0.5 ? 1 : -1,
      shots: 0, eShots: 0,
      lostT: 0, loot: 0, prize: 0, sunk: 0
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
    const dmg = Math.max(2, Math.round((4 + (p.power || 12) * 0.4 + Math.random() * 3) * df * rangeFactor(aim.dist) * crowd));
    const before = ship.hull;
    ship.hull = Math.max(8, ship.hull - dmg);
    W.Audio.play('thud');
    if (ship.hull <= 10) lose(st, p, Math.max(1, Math.round(before - ship.hull)));
  }

  /* Sink one enemy ship. When the last one goes down, the fight is won. */
  function sinkEnemy(st, p) {
    const G = W.game, b = G && G.battle;
    if (!b || p.dead) return;
    /* her cargo goes into the water where she sank, to be picked up after the fight */
    dropLoot(st, p.x, p.y, takeCargo(p));
    p.dead = true; p.sinkT = 1.4; p.state = 'sunk'; p.speed = 0; p.hot = false;
    let gold;
    if (isNationShip(p)) {
      gold = Math.round(90 + (p.power || 12) * 14 + Math.random() * 50);
      b.prize = (b.prize || 0) + gold;
      const enemyFid = p._nationFaction;
      if (W.Factions && enemyFid) {
        /* prize money and favour for sinking a named enemy under our letter */
        if (typeof W.Factions.addRep === 'function') W.Factions.addRep(st, enemyFid, -6, 'prize', false);
        const held = (typeof W.Factions.lettersHeld === 'function') ? W.Factions.lettersHeld(st) : [];
        held.forEach(function (fid) {
          const lf = W.Factions.byId(fid);
          if (lf && (lf.foes || []).indexOf(enemyFid) >= 0) W.Factions.addRep(st, fid, 4, 'prize', true);
        });
      }
    } else {
      gold = Math.round(60 + (p.power || 12) * 9 + Math.random() * 45);
      b.loot = (b.loot || 0) + gold;
    }
    b.sunk = (b.sunk || 0) + 1;
    const left = aliveEnemies(b).length;
    if (left > 0) {
      if (B.cb.toast) B.cb.toast('You sank the ' + p.name + '! ' + left + ' enemy ship' + (left > 1 ? 's' : '') + ' still fighting.', 'ok', 2400);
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
      const many = total > 1 ? (total + ' ships sunk') : ('You sank the ' + p.name);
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
    G.battle = null;
    B.active = false;
    if (result === 'win') {
      if (st.pirates) st.pirates.coopT = W.Pirates.CFG.INTERCEPT_CD;
    }
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e) continue;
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
    const ship = st.ship;
    const p = (target && !target.dead && target.hull > 0) ? target : pickTarget(ship, b);
    b.p = p; b.target = p;
    const aim = aimAt(ship, p);
    if (!aim.inRange || !aim.broadside || b.reload > 0) return { ok: false, why: 'not ready' };
    return doFire(st, aim, p);
  };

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
    const e = nearestAlive(aship.x, aship.y, enemies);
    if (!e) return;
    const dist = W.dist(aship.x, aship.y, e.x, e.y);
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

    const alive = aliveEnemies(b);
    if (!alive.length) { finish(st, 'win'); return; }

    const target = pickTarget(ship, b);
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

    /* each enemy circles the player, keeping her broadside ready */
    for (let i = 0; i < b.enemies.length; i++) {
      const p = b.enemies[i];
      if (!p || p.dead) continue;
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
      const turn = (isNationShip(p) ? Math.max(1.4, (p.turnRate || 1.8) * 0.85) : CFG.TURN) * dt;
      p.heading = W.normAngle(p.heading + W.clamp(W.angleDiff(p.heading, want), -turn, turn));
      const base = isNationShip(p) ? ((p.maxSpeed || 130) * 0.62) : CFG.SPEED;
      const targetSpeed = base * W.Ship.windFactor(p.heading, wind);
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
    return {
      enemy: p.name, power: p.power, hull: p.hull, maxHull: p.maxHull,
      reload: b.reload, reloadMax: b.reloadMax, enemyReload: p.reload, t: b.t,
      dist: Math.round(aim.dist), bearing: aim.bearing, inRange: aim.inRange, broadside: aim.broadside, square: squareOf(aim),
      shots: b.shots, eShots: b.eShots,
      enemies: (b.enemies || []).map(function (e) {
        return { name: e.name, hull: Math.round(e.hull), maxHull: e.maxHull, power: e.power, sunk: !!e.dead };
      }),
      enemyCount: aliveEnemies(b).length,
      allyCount: (b.allies || []).length
    };
  };

  /* fights between other ships live in js/skirmish.js: load it right after this file */
  if (!W.Skirmish && typeof document !== 'undefined' && typeof document.write === 'function') {
    document.write('<script src="js/skirmish.js"><\/script>');
  }

  W.Battle = B;
})();
