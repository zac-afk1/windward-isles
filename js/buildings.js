/* Windward · port buildings: city menu buildings per town */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const B = {};

  /* The Tavern and the Shipyard are always open in every port, so they are not buildings. */
  const BUILDINGS = [
    { id: 'warehouse', name: 'Company Warehouse', cost: 800, icon: '📦',
      desc: 'Store extra cargo in this port.',
      perk: '+50 cargo hold per warehouse built.',
      defaultSizes: [] },
    { id: 'inn', name: 'Company Inn', cost: 600, icon: '🛏',
      desc: 'A warm bed and a hot meal for the crew.',
      perk: 'Rest: restore morale to 100 for 200 gold.',
      defaultSizes: [] },
    { id: 'church', name: 'Company Chapel', cost: 1000, icon: '⛪',
      desc: 'A place of prayer and standing in the community.',
      perk: 'Donate 100 gold: +10 morale, +1 reputation.',
      defaultSizes: [] },
    { id: 'hospital', name: 'Company Infirmary', cost: 1200, icon: '⚕',
      desc: 'A surgeon and a clean ward for sick sailors.',
      perk: 'Repair 20% cheaper; +5 morale per day docked.',
      defaultSizes: [] },
    { id: 'blacksmith', name: 'Company Forge', cost: 1500, icon: '⚒',
      desc: 'A forge for hull plates and cannon shot.',
      perk: 'Repair -1 gold/point; +1 cannon damage.',
      defaultSizes: [] },
    { id: 'market_square', name: 'Company Store', cost: 2000, icon: '🏪',
      desc: 'A busy market with more stock and fairer prices.',
      perk: '+20% stock, -5% prices in this town.',
      defaultSizes: [] },
    { id: 'fort', name: 'Company Fort', cost: 3000, icon: '🏰',
      desc: 'Walls and guns to keep pirates off the harbour.',
      perk: "Pirates avoid this port's waters.",
      defaultSizes: [] },
    { id: 'trade_office', name: 'Trade Office', cost: 1500, icon: '📋',
      desc: 'A small office that keeps in touch with this port.',
      perk: 'See live prices here from any port; use this port as a route stop.',
      defaultSizes: [] }
  ];

  B.LIST = BUILDINGS;
  B.byId = {};
  BUILDINGS.forEach(function (b) { B.byId[b.id] = b; });

  function portSize(portId) {
    const p = W.Ports && W.Ports.byId ? W.Ports.byId[portId] : null;
    return p ? p.size : 'small';
  }

  B.ensureState = function (st) {
    if (!st) return;
    if (!st.buildings || typeof st.buildings !== 'object') st.buildings = {};
    if (!W.PORTS) return;
    W.PORTS.forEach(function (p) {
      if (!st.buildings[p.id] || typeof st.buildings[p.id] !== 'object') st.buildings[p.id] = {};
      const bs = st.buildings[p.id];
      BUILDINGS.forEach(function (b) {
        if (bs[b.id] === undefined) {
          bs[b.id] = b.defaultSizes.indexOf(p.size) >= 0;
        }
      });
    });
  };

  B.has = function (st, portId, buildingId) {
    B.ensureState(st);
    return !!(st.buildings && st.buildings[portId] && st.buildings[portId][buildingId]);
  };

  // home port discount: Trade Office costs about half in the company home port
  B.costFor = function (st, portId, buildingId) {
    const b = B.byId[buildingId];
    if (!b) return 0;
    if (buildingId !== 'trade_office') return b.cost;
    let home = null;
    if (st && st.company && st.company.homePort) home = st.company.homePort;
    if (home && home === portId) return Math.round(b.cost / 2);
    return b.cost;
  };

  B.hasTradeOffice = function (st, portId) {
    return B.has(st, portId, 'trade_office');
  };

  B.build = function (st, portId, buildingId) {
    B.ensureState(st);
    const b = B.byId[buildingId];
    if (!b) return { ok: false, msg: 'Unknown building.' };
    if (!W.Ports || !W.Ports.byId || !W.Ports.byId[portId]) return { ok: false, msg: 'Unknown port.' };
    if (B.has(st, portId, buildingId)) return { ok: false, msg: b.name + ' is already built.' };
    const ship = st.ship;
    const cost = B.costFor(st, portId, buildingId);
    if (ship.gold < cost) return { ok: false, msg: 'Not enough gold. ' + b.name + ' costs ' + W.fmt(cost) + ' gold.' };
    ship.gold -= cost;
    st.buildings[portId][buildingId] = true;
    // apply market square effect immediately
    if (buildingId === 'market_square') B.applyMarketSquare(st, portId);
    // blacksmith permanent cannon bonus
    if (buildingId === 'blacksmith') {
      if (!ship.cannonBonus) ship.cannonBonus = 0;
      ship.cannonBonus += 1;
    }
    return { ok: true, msg: 'Built ' + b.name + ' in ' + W.Ports.byId[portId].name + '.' };
  };

  B.applyMarketSquare = function (st, portId) {
    const m = st.markets && st.markets[portId];
    if (!m) return;
    W.GOODS.forEach(function (g) {
      const ps = m[g.id];
      if (!ps) return;
      if (!ps._ms) {
        ps.target = Math.round(ps.target * 1.2);
        ps.stock = Math.round(ps.stock * 1.2);
        ps.mult = Math.round(ps.mult * 0.95 * 1000) / 1000;
        ps._ms = true;
      }
    });
  };

  // re-apply market square on load for ports that have it built
  B.applyDefaults = function (st) {
    B.ensureState(st);
    if (!st.markets) return;
    W.PORTS.forEach(function (p) {
      if (B.has(st, p.id, 'market_square')) B.applyMarketSquare(st, p.id);
    });
  };

  // cargo bonus while docked
  B.cargoBonus = function (st, portId) {
    if (!portId || !B.has(st, portId, 'warehouse')) return 0;
    return 50;
  };

  // repair rate multiplier helper: returns gold per point
  B.repairRate = function (st) {
    const portId = st && st.docked;
    let rate = W.REPAIR_COST;
    if (portId && B.has(st, portId, 'hospital')) rate = rate * 0.8;
    if (portId && B.has(st, portId, 'blacksmith')) rate = Math.max(1, rate - 1);
    return rate;
  };

  // hospital morale bonus per day when docked
  B.hospitalMoraleBonus = function (st) {
    const portId = st && st.docked;
    if (!portId || !B.has(st, portId, 'hospital')) return 0;
    return 5;
  };

  // fort: is this port fortified?
  B.isFortified = function (st, portId) {
    return B.has(st, portId, 'fort');
  };

  // sync ship bonuses (cannonBonus, cargo cap) from buildings
  B.syncShip = function (st) {
    if (!st || !st.ship) return;
    let cb = 0, wh = 0;
    if (st.buildings) {
      for (const pid in st.buildings) {
        if (st.buildings[pid] && st.buildings[pid].blacksmith) cb++;
        if (st.buildings[pid] && st.buildings[pid].warehouse) wh++;
      }
    }
    st.ship.cannonBonus = cb;
    // cargo cap: base + hold upgrade + warehouse bonus
    if (W.Upgrades && typeof W.Upgrades.capFor === 'function') {
      st.ship.cap = W.Upgrades.capFor(st.ship, (st.ship.up && st.ship.up.hold) || 0) + wh * 50;
    }
  };

  B.sync = function (st) {
    if (!st) return;
    B.ensureState(st);
    B.syncShip(st);
  };

  // actions
  B.rest = function (st) {
    if (!st || !st.docked) return { ok: false, msg: 'You must be docked.' };
    if (!B.has(st, st.docked, 'inn')) return { ok: false, msg: 'No inn here. Build one first.' };
    const ship = st.ship;
    if (ship.gold < 200) return { ok: false, msg: 'Rest costs 200 gold.' };
    ship.gold -= 200;
    // morale lives in tavern state; update via W.Tavern if present
    if (W.Tavern && W.Tavern.state) {
      W.Tavern.state.morale = 100;
      if (typeof W.Tavern.save === 'function') W.Tavern.save();
    }
    return { ok: true, msg: 'The crew rests. Morale restored.' };
  };

  B.donate = function (st) {
    if (!st || !st.docked) return { ok: false, msg: 'You must be docked.' };
    if (!B.has(st, st.docked, 'church')) return { ok: false, msg: 'No church here. Build one first.' };
    const ship = st.ship;
    if (ship.gold < 100) return { ok: false, msg: 'A donation costs 100 gold.' };
    ship.gold -= 100;
    if (W.Tavern && W.Tavern.state) {
      W.Tavern.state.morale = W.clamp((W.Tavern.state.morale || 0) + 10, 0, 100);
      if (typeof W.Tavern.save === 'function') W.Tavern.save();
    }
    // reputation via bounties
    if (W.Bounties && W.Bounties.data) {
      const d = W.Bounties.data();
      d.rep = (d.rep || 0) + 1;
    }
    return { ok: true, msg: 'You donate to the church. Morale +10, reputation +1.' };
  };

  // save helper: serialize buildings state
  B.saveBuildings = function (st) {
    B.ensureState(st);
    const out = {};
    W.PORTS.forEach(function (p) {
      out[p.id] = {};
      BUILDINGS.forEach(function (b) {
        out[p.id][b.id] = !!st.buildings[p.id][b.id];
      });
    });
    return out;
  };

  B.loadBuildings = function (st, raw) {
    B.ensureState(st);
    if (!raw || typeof raw !== 'object') return;
    W.PORTS.forEach(function (p) {
      const src = raw[p.id];
      if (!src || typeof src !== 'object') return;
      BUILDINGS.forEach(function (b) {
        if (src[b.id] === true || src[b.id] === false) st.buildings[p.id][b.id] = !!src[b.id];
      });
    });
  };

  /* ---------- settlement buildings: managed from the Settlement panel at the player's own port ---------- */
  const SETTLE = [
    { id: 'housing', name: 'Cottages', icon: '🏘', baseCost: 350, step: 1.75, maxLevel: 3, upkeep: 3,
      desc: 'Neat rows of cottages behind the quay.',
      perk: '+30 population room per level.' },
    { id: 'farm', name: 'Provision Plots', icon: '🌾', baseCost: 300, step: 1.75, maxLevel: 3, upkeep: 5,
      desc: 'Maize, yams and fruit for the townsfolk.',
      perk: '+50 food per level. Well-fed towns grow faster.' },
    { id: 'market', name: 'Customs Market', icon: '⚖', baseCost: 600, step: 1.75, maxLevel: 3, upkeep: 8,
      desc: 'A customs wharf and market hall for visiting traders.',
      perk: '+trade income and prosperity per level.' },
    { id: 'barracks', name: 'Militia Barracks', icon: '🛡', baseCost: 700, step: 1.75, maxLevel: 3, upkeep: 10,
      desc: 'A drill yard and muster house for the town militia.',
      perk: '+14 defence per level.' },
    { id: 'battery', name: 'Coastal Battery', icon: '💥', baseCost: 900, step: 1.75, maxLevel: 3, upkeep: 14,
      desc: 'Heavy guns on the headland covering the harbour mouth.',
      perk: '+22 defence per level.' }
  ];
  B.SETTLE_LIST = SETTLE;
  B.settleById = {};
  SETTLE.forEach(function (b) { B.settleById[b.id] = b; });

  W.Buildings = B;
})();
