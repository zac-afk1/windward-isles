/* Windward · merchant company: the player's trading company */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const CO = {};

  function portById(id) { return (W.Ports && W.Ports.byId) ? W.Ports.byId[id] : null; }
  function goodById(id) { return (W.Goods && W.Goods.byId) ? W.Goods.byId[id] : null; }

  function currentState() {
    const G = W.game; return (G && G.state && G.state.ship) ? G.state : null;
  }

  function freshLedger() { return { trade: 0, routes: 0, charters: 0, recent: [] }; }

  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }

  function defaultFlag() { return { layout: 'plain', field: '#1f3b73', stripe: '#d4a017', symbol: 'anchor', symbolColor: '#f4efe2' }; }
  function defaultColors() { return { sail: '#f7ead0', hull: '#5d3a1d', trim: '#b88549', pennant: '#b3242b' }; }

  function normalizeFlag(f) {
    const d = defaultFlag();
    if (!f || typeof f !== 'object') return clone(d);
    const layouts = ['plain', 'stripes2', 'cross', 'quartered', 'diagonal', 'chevron'];
    const layout = layouts.indexOf(f.layout) >= 0 ? f.layout : d.layout;
    const isColor = function (v) { return typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v); };
    return {
      layout: layout,
      field: isColor(f.field) ? f.field : d.field,
      stripe: isColor(f.stripe) ? f.stripe : d.stripe,
      symbol: (typeof f.symbol === 'string' && f.symbol) ? f.symbol : d.symbol,
      symbolColor: isColor(f.symbolColor) ? f.symbolColor : d.symbolColor
    };
  }
  function normalizeColors(c) {
    const d = defaultColors();
    if (!c || typeof c !== 'object') return clone(d);
    const isColor = function (v) { return typeof v === 'string' && /^#[0-9a-f]{3,8}$/i.test(v); };
    return {
      sail: isColor(c.sail) ? c.sail : d.sail,
      hull: isColor(c.hull) ? c.hull : d.hull,
      trim: isColor(c.trim) ? c.trim : d.trim,
      pennant: isColor(c.pennant) ? c.pennant : d.pennant
    };
  }

  function syncShips(st) {
    if (!st || !W.Ships) return;
    try { W.Ships.ensureState(st); } catch (e) {}
    const co = st.company;
    if (!co) return;
    const flag = normalizeFlag(co.flag);
    const colors = normalizeColors(co.colors);
    co.flag = flag; co.colors = colors;
    (st.ships || []).forEach(function (ship) {
      if (!ship) return;
      ship.colors = clone(colors);
      ship.flag = clone(flag);
      if (typeof W.Ships.applyColors === 'function') W.Ships.applyColors(ship, ship.colors);
    });
  }

  function freshState(name, homePort, flag, colors) {
    return { v: 1, name: (name && String(name).trim()) ? String(name).trim().slice(0, 40) : 'Your Company', homePort: homePort || 'port_royal', ledger: freshLedger(), flag: normalizeFlag(flag || defaultFlag()), colors: normalizeColors(colors || defaultColors()) };
  }

  function ensureState(st) {
    if (!st) return;
    if (!st.company || typeof st.company !== 'object') st.company = freshState('Your Company', st.docked || 'port_royal');
    const co = st.company;
    if (typeof co.name !== 'string' || !co.name.trim()) co.name = 'Your Company';
    co.name = co.name.trim().slice(0, 40);
    if (!portById(co.homePort)) co.homePort = st.docked || 'port_royal';
    if (!co.ledger || typeof co.ledger !== 'object') co.ledger = freshLedger();
    co.flag = normalizeFlag(co.flag);
    co.colors = normalizeColors(co.colors);
    if (W.Ships) syncShips(st);
    const L = co.ledger;
    if (!isFinite(L.trade)) L.trade = 0;
    if (!isFinite(L.routes)) L.routes = 0;
    if (!isFinite(L.charters)) L.charters = 0;
    if (!Array.isArray(L.recent)) L.recent = [];
    L.trade = Math.max(0, Math.floor(+L.trade || 0));
    L.routes = Math.max(0, Math.floor(+L.routes || 0));
    L.charters = Math.max(0, Math.floor(+L.charters || 0));
    if (L.recent.length > 10) L.recent = L.recent.slice(0, 10);
  }

  function resolveState(first, second) {
    if (first && typeof first === 'object' && first.ship) return { st: first, rest: second };
    return { st: currentState(), rest: first };
  }

  function parseHomeArgs(first, second, third) {
    if (first && typeof first === 'object' && first.ship) {
      let portId = second;
      let opts = third || {};
      if (second && typeof second === 'object' && !portById(second)) { opts = second; portId = opts.portId || opts.homePort || opts.id; }
      return { st: first, portId: portId, opts: opts || {} };
    }
    let portId = first;
    let opts = second || {};
    if (first && typeof first === 'object' && !portById(first)) { opts = first; portId = opts.portId || opts.homePort || opts.id; }
    return { st: currentState(), portId: portId, opts: opts || {} };
  }

  function companyLevel(st) {
    ensureState(st);
    const contractsDone = (st.contracts && isFinite(st.contracts.done)) ? Math.max(0, Math.floor(st.contracts.done)) : 0;
    let chartersDone = 0;
    if (st.charters && st.charters.completedCounts && typeof st.charters.completedCounts === 'object') {
      for (const k in st.charters.completedCounts) chartersDone += Math.max(0, Math.floor(+st.charters.completedCounts[k] || 0));
    }
    return 1 + Math.floor((contractsDone + chartersDone * 2) / 5);
  }

  function rankName(level) {
    const RANKS = ['Captain', 'Merchant', 'Trader', 'Magnate', 'Tycoon', 'Legend'];
    return RANKS[Math.min(RANKS.length - 1, Math.floor((Math.max(1, level) - 1) / 2))];
  }

  function shipLocation(st, ship, idx) {
    if (idx === st.activeShip) return st.docked ? ('Docked at ' + (portById(st.docked) ? portById(st.docked).name : st.docked)) : 'At sea';
    const route = (st.routes || []).filter(function (r) { return r.shipIndex === idx; })[0];
    if (route) return 'On route ' + route.name;
    return 'Idle';
  }

  function record(st, bucket, amount, text) {
    if (!st) return;
    ensureState(st);
    const L = st.company.ledger;
    const amt = Math.max(0, Math.round(+amount || 0));
    if (amt > 0 && (bucket === 'trade' || bucket === 'routes' || bucket === 'charters')) L[bucket] += amt;
    const day = isFinite(st.day) ? Math.floor(st.day) : 0;
    if (text) {
      L.recent.unshift({ day: day, text: String(text).slice(0, 200) });
      if (L.recent.length > 10) L.recent.length = 10;
    }
  }

  function saveCompany(st) {
    if (!st) return null;
    ensureState(st);
    return JSON.parse(JSON.stringify(st.company));
  }

  function loadCompany(st, raw) {
    if (!st) return;
    ensureState(st);
    if (!raw || typeof raw !== 'object') return;
    const co = st.company;
    if (typeof raw.name === 'string' && raw.name.trim()) co.name = raw.name.trim().slice(0, 40);
    if (portById(raw.homePort)) co.homePort = raw.homePort;
    if (raw.flag) co.flag = normalizeFlag(raw.flag);
    if (raw.colors) co.colors = normalizeColors(raw.colors);
    if (raw.ledger && typeof raw.ledger === 'object') {
      if (isFinite(raw.ledger.trade)) co.ledger.trade = Math.max(0, Math.floor(+raw.ledger.trade));
      if (isFinite(raw.ledger.routes)) co.ledger.routes = Math.max(0, Math.floor(+raw.ledger.routes));
      if (isFinite(raw.ledger.charters)) co.ledger.charters = Math.max(0, Math.floor(+raw.ledger.charters));
      if (Array.isArray(raw.ledger.recent)) {
        co.ledger.recent = [];
        raw.ledger.recent.forEach(function (l) {
          if (!l || typeof l !== 'object') return;
          co.ledger.recent.push({ day: Math.max(0, Math.floor(+l.day || 0)), text: String(l.text || '').slice(0, 200) });
        });
        if (co.ledger.recent.length > 10) co.ledger.recent.length = 10;
      }
    }
    // flat aliases from older saves
    if (isFinite(raw.tradeEarned)) co.ledger.trade = Math.max(co.ledger.trade, Math.floor(+raw.tradeEarned));
    if (isFinite(raw.routeEarned)) co.ledger.routes = Math.max(co.ledger.routes, Math.floor(+raw.routeEarned));
    if (isFinite(raw.charterEarned)) co.ledger.charters = Math.max(co.ledger.charters, Math.floor(+raw.charterEarned));
  }

  function data() {
    const st = currentState();
    if (!st) return null;
    ensureState(st);
    if (W.Buildings && typeof W.Buildings.ensureState === 'function') W.Buildings.ensureState(st);
    if (W.Routes && typeof W.Routes.ensureState === 'function') W.Routes.ensureState(st);
    if (W.Charters && typeof W.Charters.ensureState === 'function') W.Charters.ensureState(st);
    const co = st.company;
    const L = co.ledger;
    const lvl = companyLevel(st);

    const fleet = (st.ships || []).map(function (ship, idx) {
      const t = (W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(ship.type || ship.typeId || 'sloop') : { id: ship.type || 'sloop', name: ship.type || 'ship' };
      const route = (st.routes || []).filter(function (r) { return r.shipIndex === idx; })[0];
      const officer = route ? (route.captain || 'You') : (idx === st.activeShip ? 'You' : '—');
      return {
        index: idx,
        name: (ship && ship.name) ? ship.name : (t.name + ' ' + (idx + 1)),
        type: t.id,
        typeName: t.name,
        holdUsed: (W.Ship && typeof W.Ship.cargoUsed === 'function') ? W.Ship.cargoUsed(ship) : Object.keys(ship.cargo || {}).reduce(function (a, k) { return a + (ship.cargo[k] || 0); }, 0),
        holdCap: ship.cap,
        captain: officer,
        location: shipLocation(st, ship, idx),
        routeId: route ? route.id : null,
        active: idx === st.activeShip
      };
    });

    const routes = (st.routes || []).map(function (r) {
      const ship = st.ships && st.ships[r.shipIndex];
      const shipName = ship ? ((W.Ships && W.Ships.typeOf) ? W.Ships.typeOf(ship.type || 'sloop').name : (ship.type || 'ship')) : '—';
      const stop = r.stops && r.stops[r.currentStop];
      const port = stop ? portById(stop.portId) : null;
      return {
        id: r.id,
        name: r.name,
        shipIndex: r.shipIndex,
        shipName: shipName,
        currentPort: port ? port.name : '—',
        status: r.status,
        phase: r.phase,
        profit: r.profit
      };
    });

    const charters = (st.charters && Array.isArray(st.charters.active)) ? st.charters.active.map(function (ch) {
      const port = portById(ch.portId);
      const target = ch.goods.reduce(function (a, g) { return a + (g.target || 0); }, 0);
      const delivered = ch.goods.reduce(function (a, g) { return a + (g.delivered || 0); }, 0);
      const pct = target > 0 ? Math.round(Math.min(1, delivered / target) * 100) : 0;
      const daysLeft = (ch.deadlineDay == null) ? '' : Math.max(0, Math.ceil(ch.deadlineDay - (st.day || 0)));
      return {
        id: ch.id,
        portId: ch.portId,
        portName: port ? port.name : 'port',
        standing: !!ch.standing,
        progress: pct,
        delivered: delivered,
        target: target,
        daysLeft: daysLeft,
        rewardGold: ch.rewardGold,
        rewardRep: ch.rewardRep
      };
    }) : [];

    const property = [];
    if (st.buildings && typeof st.buildings === 'object' && W.Buildings && W.Buildings.LIST) {
      for (const pid in st.buildings) {
        if (!portById(pid)) continue;
        const bs = st.buildings[pid];
        if (!bs || typeof bs !== 'object') continue;
        W.Buildings.LIST.forEach(function (b) {
          if (bs[b.id] === true) {
            const p = portById(pid);
            property.push({ portId: pid, portName: p ? p.name : pid, buildingId: b.id, name: b.name, label: b.name + ', ' + (p ? p.name : pid) });
          }
        });
      }
    }

    return {
      name: co.name,
      homePort: co.homePort,
      homePortId: co.homePort,
      homePortName: portById(co.homePort) ? portById(co.homePort).name : co.homePort,
      level: lvl,
      rank: rankName(lvl),
      gold: (st.ship && isFinite(st.ship.gold)) ? st.ship.gold : 0,
      fleet: fleet,
      ships: fleet,
      routes: routes,
      charters: charters,
      property: property,
      buildings: property,
      ledger: { trade: L.trade, routes: L.routes, charters: L.charters, recent: L.recent.slice() },
      earnedTrade: L.trade,
      earnedRoutes: L.routes,
      earnedCharters: L.charters,
      recent: L.recent.slice()
    };
  }

  // public API
  CO.ensureState = ensureState;
  CO.freshState = freshState;
  CO.defaultFlag = defaultFlag;
  CO.defaultColors = defaultColors;
  CO.normalizeFlag = normalizeFlag;
  CO.normalizeColors = normalizeColors;

  CO.setFlag = function (first, second) {
    let st, flag;
    if (first && first.ship) { st = first; flag = second; }
    else { st = currentState(); flag = first; }
    if (!st) return { ok: false, msg: 'No voyage.' };
    ensureState(st);
    st.company.flag = normalizeFlag(flag);
    syncShips(st);
    return { ok: true, msg: 'Flag updated.' };
  };
  CO.setColors = function (first, second) {
    let st, colors;
    if (first && first.ship) { st = first; colors = second; }
    else { st = currentState(); colors = first; }
    if (!st) return { ok: false, msg: 'No voyage.' };
    ensureState(st);
    st.company.colors = normalizeColors(colors);
    syncShips(st);
    return { ok: true, msg: 'Fleet colors updated.' };
  };
  CO.applyCreation = function (st, data) {
    if (!st) st = currentState();
    if (!st) return { ok: false, msg: 'No voyage.' };
    ensureState(st);
    if (data && data.name) CO.setName(st, data.name);
    if (data && data.homePort) CO.setHomePort(st, data.homePort, { force: true });
    if (data && data.flag) CO.setFlag(st, data.flag);
    if (data && data.colors) CO.setColors(st, data.colors);
    syncShips(st);
    return { ok: true };
  };
  CO.creationData = function (st) {
    if (!st) st = currentState();
    if (!st) return null;
    ensureState(st);
    const co = st.company;
    return { name: co.name, homePort: co.homePort, flag: clone(co.flag), colors: clone(co.colors) };
  };
  CO.saveCompany = saveCompany;
  CO.loadCompany = loadCompany;
  CO.data = data;
  CO.companyLevel = companyLevel;
  CO.rank = function (st) { if (!st) st = currentState(); if (!st) return 'Captain'; ensureState(st); return rankName(companyLevel(st)); };
  CO.level = function (st) { if (!st) st = currentState(); if (!st) return 1; ensureState(st); return companyLevel(st); };

  CO.setName = function (first, second) {
    const r = resolveState(first, second);
    const st = r.st;
    if (!st) return { ok: false, msg: 'No voyage.' };
    let name = r.rest;
    if (typeof name !== 'string') name = (typeof first === 'string') ? first : '';
    name = String(name || '').trim().slice(0, 40);
    if (!name) name = 'Your Company';
    ensureState(st);
    st.company.name = name;
    return { ok: true, msg: 'Company name set to ' + name + '.' };
  };

  CO.setHomePort = function (first, second, third) {
    const a = parseHomeArgs(first, second, third);
    const st = a.st;
    if (!st) return { ok: false, msg: 'No voyage.' };
    const port = portById(a.portId);
    if (!port) return { ok: false, msg: 'Unknown port.' };
    ensureState(st);
    const force = !!(a.opts && a.opts.force);
    const dockedOk = (st.docked === a.portId);
    if (!force && !dockedOk) return { ok: false, msg: 'You can only change your home port while docked there.' };
    st.company.homePort = a.portId;
    return { ok: true, msg: 'Home port set to ' + port.name + '.' };
  };

  CO.recordTrade = function (st, amount, text) { record(st, 'trade', amount, text); };
  CO.recordRoute = function (st, amount, text) { record(st, 'routes', amount, text); };
  CO.recordCharter = function (st, amount, text) { record(st, 'charters', amount, text); };

  W.Company = CO;
})();
