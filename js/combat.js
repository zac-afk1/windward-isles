/* Windward · combat strength and fight resolution */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = {};

  C.strength = function (ship, st) {
    if (!ship) return 0;
    const hull = Math.max(0, ship.hull || 0);
    const crew = Math.max(0, ship.crew || 0);
    const guns = (W.Upgrades && typeof W.Upgrades.guns === 'function') ? W.Upgrades.guns(ship) : ((ship.baseGuns || 0) + ((ship.up && ship.up.guns) || 0));
    const cannonUp = (W.Upgrades && typeof W.Upgrades.levelOf === 'function') ? W.Upgrades.levelOf(ship, 'cannons') : 0;
    const armorUp = (W.Upgrades && typeof W.Upgrades.levelOf === 'function') ? W.Upgrades.levelOf(ship, 'armor') : 0;
    const capLvl = (W.Captains && typeof W.Captains.level === 'function') ? W.Captains.level(ship, st) : (ship.captainLevel || 1);
    const total = hull / 10 + crew / 4 + guns * 4 + cannonUp * 3 + armorUp * 1 + (capLvl - 1) * 3;
    return Math.max(1, Math.round(total));
  };

  C.pirateStrength = function (p) {
    if (!p) return 10;
    return Math.max(1, Math.round(+p.power || 10));
  };

  // Resolve a fight between one ship and one pirate. Returns a plain result object.
  C.fightShip = function (ship, pirate, st, rand) {
    rand = rand || Math.random;
    const fs = C.strength(ship, st);
    const ps = C.pirateStrength(pirate);
    const win = rand() < fs / (fs + ps);
    const pname = (pirate && pirate.name) ? pirate.name : 'pirate';
    if (win) {
      const loot = Math.round(60 + ps * 9 + rand() * 45);
      const dmg = Math.max(2, Math.round((4 + ps * 0.35 + rand() * 4) * 0.9));
      const crewLost = rand() < 0.35 ? 1 : 0;
      ship.hull = Math.max(8, (ship.hull || 0) - dmg);
      ship.crew = Math.max(6, (ship.crew || 6) - crewLost);
      ship.gold = (ship.gold || 0) + loot;
      if (W.Captains && typeof W.Captains.addXp === 'function') W.Captains.addXp(ship, 25, st);
      return { win: true, loot: loot, dmg: dmg, crewLost: crewLost, msg: 'Beat off the ' + pname + '. Loot +' + (W.fmt ? W.fmt(loot) : loot) + ' gold. Hull -' + dmg + (crewLost ? ', crew -1' : '') + '.' };
    }
    const loss = Math.min(ship.gold || 0, Math.round(40 + ps * 5 + rand() * 30));
    const dmg = Math.max(3, Math.round(9 + ps * 0.45 + rand() * 5));
    const crewLost = Math.min(Math.max(0, (ship.crew || 0) - 6), 1 + (rand() < 0.5 ? 1 : 0));
    ship.gold = Math.max(0, (ship.gold || 0) - loss);
    ship.hull = Math.max(8, (ship.hull || 0) - dmg);
    ship.crew = Math.max(6, (ship.crew || 6) - crewLost);
    // lose a little cargo
    const keys = Object.keys(ship.cargo || {});
    let cargoLost = '';
    if (keys.length) {
      const g = keys[Math.floor(rand() * keys.length)];
      if (ship.cargo[g] > 0) { ship.cargo[g] -= 1; if (ship.cargo[g] <= 0) delete ship.cargo[g]; cargoLost = ' Lost 1 ' + ((W.Goods && W.Goods.byId && W.Goods.byId[g]) ? W.Goods.byId[g].name : g) + '.'; }
    }
    return { win: false, loss: loss, dmg: dmg, crewLost: crewLost, msg: 'Lost to the ' + pname + '. Lost ' + (W.fmt ? W.fmt(loss) : loss) + ' gold, ' + dmg + ' hull' + (crewLost ? ' and ' + crewLost + ' sailor' + (crewLost > 1 ? 's' : '') : '') + '.' + cargoLost };
  };

  // Resolve several ships (escorts) plus a pirate. Returns a summary.
  C.fightGroup = function (ships, pirate, st, rand) {
    rand = rand || Math.random;
    const alive = (ships || []).filter(function (s) { return s && (s.hull || 0) > 0; });
    const totalStrength = alive.reduce(function (a, s) { return a + C.strength(s, st); }, 0);
    const ps = C.pirateStrength(pirate);
    const win = rand() < totalStrength / (totalStrength + ps);
    const pname = (pirate && pirate.name) ? pirate.name : 'pirate';
    if (win) {
      const loot = Math.round(60 + ps * 9 + rand() * 45);
      // damage spread lightly
      alive.forEach(function (s) {
        const dmg = Math.max(1, Math.round((3 + ps * 0.2 + rand() * 3) * 0.6));
        s.hull = Math.max(8, (s.hull || 0) - dmg);
        if (W.Captains && typeof W.Captains.addXp === 'function') W.Captains.addXp(s, 15, st);
      });
      // gold to player if possible
      if (st && st.ship) st.ship.gold = (st.ship.gold || 0) + loot;
      return { win: true, loot: loot, msg: 'Escorts beat off the ' + pname + '. Loot +' + (W.fmt ? W.fmt(loot) : loot) + ' gold.' };
    }
    const loss = Math.min((st && st.ship) ? st.ship.gold || 0 : 0, Math.round(40 + ps * 5 + rand() * 30));
    if (st && st.ship) st.ship.gold = Math.max(0, (st.ship.gold || 0) - loss);
    alive.forEach(function (s) {
      const dmg = Math.max(2, Math.round(6 + ps * 0.3 + rand() * 4));
      s.hull = Math.max(8, (s.hull || 0) - dmg);
    });
    // cargo loss from first ship
    let cargoLost = '';
    if (alive.length) {
      const s = alive[0];
      const keys = Object.keys(s.cargo || {});
      if (keys.length) {
        const g = keys[Math.floor(rand() * keys.length)];
        if (s.cargo[g] > 0) { s.cargo[g] -= 1; if (s.cargo[g] <= 0) delete s.cargo[g]; cargoLost = ' Lost 1 ' + ((W.Goods && W.Goods.byId && W.Goods.byId[g]) ? W.Goods.byId[g].name : g) + '.'; }
      }
    }
    return { win: false, loss: loss, msg: 'Escorts lost to the ' + pname + '. Lost ' + (W.fmt ? W.fmt(loss) : loss) + ' gold and took hull damage.' + cargoLost };
  };

  W.Combat = C;
})();