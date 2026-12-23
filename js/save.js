/* Windward · save and load with browser localStorage (multi-slot) */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const Save = {};

  const SLOTS = (W.SAVE_SLOTS && W.SAVE_SLOTS > 0) ? W.SAVE_SLOTS : 3;
  Save.SLOTS = SLOTS;
  Save.currentSlot = 1;

  function clampSlot(slot) {
    slot = (slot == null) ? Save.currentSlot : +slot;
    if (!isFinite(slot)) slot = Save.currentSlot;
    slot = Math.floor(slot);
    if (slot < 1) slot = 1;
    if (slot > SLOTS) slot = SLOTS;
    return slot;
  }

  Save.setCurrentSlot = function (slot) {
    Save.currentSlot = clampSlot(slot);
    return Save.currentSlot;
  };

  Save.slotKey = function (slot) {
    slot = clampSlot(slot);
    // Slot 1 keeps the legacy key so old single-save data is treated as slot 1.
    if (slot === 1) return W.SAVE_KEY;
    return W.SAVE_KEY + '.slot' + slot;
  };

  Save.has = function (slot) {
    try { return !!localStorage.getItem(Save.slotKey(slot)); } catch (e) { return false; }
  };

  Save.save = function (st, slot) {
    slot = clampSlot(slot);
    Save.currentSlot = slot;
    try {
      const s = st.ship;
      const data = {
        v: 1,
        slot: slot,
        world: { w: W.WORLD.w, h: W.WORLD.h },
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
        characters: (W.Characters && W.Characters.saveCharacters) ? W.Characters.saveCharacters(st) : (st.characters || null),
        story: (W.Story && W.Story.saveStory) ? W.Story.saveStory(st) : (st.story || null),
        day: st.day,
        clock: st.clock,
        markets: st.markets,
        news: (st.news || []).slice(0, 6),
        known: st.known || {},
        fog: W.Fog.save(st),
        mark: st.mark ? { x: Math.round(st.mark.x), y: Math.round(st.mark.y) } : null,
        loot: (st.loot || []).filter(function (it) { return it && isFinite(it.x) && isFinite(it.y) && it.cargo; }).map(function (it) {
          const c = {};
          Object.keys(it.cargo || {}).forEach(function (g) { const n = Math.floor(+it.cargo[g] || 0); if (n > 0) c[g] = n; });
          return { id: it.id, x: it.x, y: it.y, cargo: c, t: it.t || 0, life: it.life || 240 };
        }).filter(function (it) { return Object.keys(it.cargo).length > 0; }),
        lootSeq: st._lootSeq || 0,
        contracts: st.contracts ? {
          nextId: st.contracts.nextId, done: st.contracts.done, homePaid: st.contracts.homePaid || 0, easyTaken: !!st.contracts.easyTaken,
          active: st.contracts.active, offers: st.contracts.offers
        } : null,
        pirates: st.pirates ? {
          grace: st.pirates.grace, spawnT: st.pirates.spawnT, coopT: st.pirates.coopT, spawned: st.pirates.spawned,
          list: (st.pirates.list || []).filter(function (p) { return !p.dead && p.state !== 'battle' && p.state !== 'sunk'; }).map(function (p) {
            return { name: p.name, x: p.x, y: p.y, heading: p.heading, power: p.power, state: p.state, cooldown: p.cooldown };
          })
        } : null
      };
      localStorage.setItem(Save.slotKey(slot), JSON.stringify(data));
      return true;
    } catch (e) {
      return false;
    }
  };

  Save.load = function (slot) {
    slot = clampSlot(slot);
    Save.currentSlot = slot;
    try {
      const raw = localStorage.getItem(Save.slotKey(slot));
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || d.v !== 1 || !d.ship) return null;
      /* the chart grew: move an old save's positions onto the new chart */
      const ow = (d.world && +d.world.w) || 5200, oh = (d.world && +d.world.h) || 3600;
      if (ow !== W.WORLD.w || oh !== W.WORLD.h) {
        const fx = W.WORLD.w / ow, fy = W.WORLD.h / oh;
        const sc = function (o) { if (o && isFinite(o.x) && isFinite(o.y)) { o.x *= fx; o.y *= fy; } };
        sc(d.ship);
        if (Array.isArray(d.ships)) d.ships.forEach(sc);
        if (d.pirates && Array.isArray(d.pirates.list)) d.pirates.list.forEach(sc);
        if (d.mark) sc(d.mark);
        if (Array.isArray(d.loot)) d.loot.forEach(sc);
        d.world = { w: W.WORLD.w, h: W.WORLD.h };
      }
      return d;
    } catch (e) {
      return null;
    }
  };

  Save.clear = function (slot) {
    slot = clampSlot(slot);
    try { localStorage.removeItem(Save.slotKey(slot)); } catch (e) {}
  };

  Save.listSlots = function () {
    const out = [];
    for (let i = 1; i <= SLOTS; i++) {
      let data = null;
      try {
        const raw = localStorage.getItem(Save.slotKey(i));
        if (raw) { const d = JSON.parse(raw); if (d && d.v === 1 && d.ship) data = d; }
      } catch (e) { data = null; }
      out.push({ slot: i, hasSave: !!data, data: data });
    }
    return out;
  };

  W.Save = Save;
})();
