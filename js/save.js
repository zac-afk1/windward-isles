/* Windward · save and load with browser localStorage */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const Save = {};

  Save.has = function () {
    try { return !!localStorage.getItem(W.SAVE_KEY); } catch (e) { return false; }
  };

  Save.save = function (st) {
    try {
      const s = st.ship;
      const data = {
        v: 1,
        savedAt: Date.now(),
        ship: {
          x: s.x, y: s.y, heading: s.heading, sail: s.sail,
          gold: s.gold, cargo: s.cargo, cost: s.cost || {}, cap: s.cap,
          hull: s.hull, maxHull: s.maxHull, crew: s.crew, maxCrew: s.maxCrew,
          type: s.type || 'sloop',
          up: s.up ? { hold: s.up.hold || 0, guns: s.up.guns || 0, hull: s.up.hull || 0, sails: s.up.sails || 0 } : null,
          baseCap: s.baseCap, baseMaxHull: s.baseMaxHull, baseMaxCrew: s.baseMaxCrew,
          baseSpeed: s.baseSpeed, maxSpeed: s.maxSpeed, turnRate: s.turnRate, baseGuns: s.baseGuns
        },
        ships: (st.ships || [s]).map(function (sh) { return (W.Ships && W.Ships.saveShip) ? W.Ships.saveShip(sh) : sh; }),
        activeShip: st.activeShip || 0,
        visitedPorts: st.visitedPorts || [],
        unlockedShips: st.unlockedShips || {},
        buildings: (W.Buildings && W.Buildings.saveBuildings) ? W.Buildings.saveBuildings(st) : (st.buildings || {}),
        routes: (W.Routes && W.Routes.saveRoutes) ? W.Routes.saveRoutes(st) : (st.routes || []),
        charters: (W.Charters && W.Charters.saveCharters) ? W.Charters.saveCharters(st) : (st.charters || null),
        company: (W.Company && W.Company.saveCompany) ? W.Company.saveCompany(st) : (st.company || null),
        factions: (W.Factions && W.Factions.saveFactions) ? W.Factions.saveFactions(st) : (st.factions || null),
        day: st.day,
        clock: st.clock,
        markets: st.markets,
        news: (st.news || []).slice(0, 6),
        known: st.known || {},
        fog: W.Fog.save(st),
        mark: st.mark ? { x: Math.round(st.mark.x), y: Math.round(st.mark.y) } : null,
        contracts: st.contracts ? {
          nextId: st.contracts.nextId, done: st.contracts.done,
          active: st.contracts.active, offers: st.contracts.offers
        } : null,
        pirates: st.pirates ? {
          grace: st.pirates.grace, spawnT: st.pirates.spawnT, coopT: st.pirates.coopT, spawned: st.pirates.spawned,
          list: (st.pirates.list || []).filter(function (p) { return !p.dead && p.state !== 'battle' && p.state !== 'sunk'; }).map(function (p) {
            return { name: p.name, x: p.x, y: p.y, heading: p.heading, power: p.power, state: p.state, cooldown: p.cooldown };
          })
        } : null
      };
      localStorage.setItem(W.SAVE_KEY, JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  };

  Save.load = function () {
    try {
      const raw = localStorage.getItem(W.SAVE_KEY);
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== 1 || !d.ship) return null;
      return d;
    } catch (e) {
      return false;
    }
  };

  Save.clear = function () {
    try { localStorage.removeItem(W.SAVE_KEY); } catch (e) {}
  };

  W.Save = Save;
})();
