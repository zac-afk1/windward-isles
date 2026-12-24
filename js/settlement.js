/* Windward · settlement management for the player's own port (home_isle).
   Owns: the settlement panel, the daily settlement tick, and the public W.Settlement API.
   Safe no-op when W.game or its state is missing. Loads last, after js/atmosphere.js. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const S = { _open: false, els: {}, lastSig: '', lastUiT: 0, lastSeenState: null, lastSeenDay: -1 };
  const ISLE = 'home_isle';
  const MAX_LEVEL_DEFAULT = 3;

  /* ---------- small helpers ---------- */
  function clamp(v, lo, hi) { v = +v; if (!isFinite(v)) v = lo; return Math.max(lo, Math.min(hi, v)); }
  function round2(v) { return Math.round(v * 100) / 100; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(n) { return (W.fmt ? W.fmt(Math.round(n)) : String(Math.round(n))); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function toast(msg, kind, ms) { try { if (W.UI && W.UI.toast) W.UI.toast(msg, kind || 'ok', ms || 2600); } catch (e) {} }
  function startIsle() { return (W.HomePort && W.HomePort.ID) ? W.HomePort.ID : ISLE; }

  function settlementDefs() {
    const B = W.Buildings;
    if (B && Array.isArray(B.SETTLE_LIST)) return B.SETTLE_LIST;
    return [];
  }
  function bdef(id) {
    const B = W.Buildings;
    return (B && B.settleById && B.settleById[id]) ? B.settleById[id] : null;
  }

  /* ---------- state ---------- */
  function homeIsle(st) {
    return (st && st.factions && st.factions.homeIsle && typeof st.factions.homeIsle === 'object') ? st.factions.homeIsle : null;
  }

  function freshSettlement(st) {
    const day = Math.floor((st && isFinite(st.day)) ? st.day : 0);
    const s = {
      v: 1,
      foundedDay: day,
      pop: 60,
      prosperity: 20,
      tax: 10,
      unrest: 5,
      buildings: {},
      condition: {},
      lastDay: day,
      totalIncome: 0,
      totalUpkeep: 0
    };
    settlementDefs().forEach(function (b) {
      s.buildings[b.id] = (b.id === 'housing' || b.id === 'farm') ? 1 : 0;
      s.condition[b.id] = 100;
    });
    return s;
  }

  function normalise(st, s) {
    if (!s || typeof s !== 'object') s = freshSettlement(st);
    const day = Math.floor((st && isFinite(st.day)) ? st.day : 0);
    if (!isFinite(s.v)) s.v = 1;
    if (!isFinite(s.foundedDay)) s.foundedDay = day;
    s.pop = round2(clamp(s.pop == null ? 60 : s.pop, 10, 400));
    s.prosperity = round2(clamp(s.prosperity == null ? 20 : s.prosperity, 0, 100));
    s.tax = Math.round(clamp(s.tax == null ? 10 : s.tax, 0, 30) / 5) * 5;
    s.unrest = round2(clamp(s.unrest == null ? 5 : s.unrest, 0, 100));
    if (!isFinite(s.lastDay)) s.lastDay = day;
    s.lastDay = Math.floor(s.lastDay);
    if (!isFinite(s.totalIncome)) s.totalIncome = 0;
    if (!isFinite(s.totalUpkeep)) s.totalUpkeep = 0;
    s.totalIncome = Math.max(0, Math.floor(s.totalIncome));
    s.totalUpkeep = Math.max(0, Math.floor(s.totalUpkeep));
    if (!s.buildings || typeof s.buildings !== 'object') s.buildings = {};
    if (!s.condition || typeof s.condition !== 'object') s.condition = {};
    settlementDefs().forEach(function (b) {
      const max = b.maxLevel || MAX_LEVEL_DEFAULT;
      let lvl = Math.floor(+s.buildings[b.id] || 0);
      if (!isFinite(lvl)) lvl = 0;
      s.buildings[b.id] = clamp(lvl, 0, max);
      let c = +s.condition[b.id];
      if (!isFinite(c)) c = 100;
      s.condition[b.id] = round2(clamp(c, 0, 100));
    });
    return s;
  }

  /* create or normalise the settlement. Returns null if the player has no island. */
  S.ensure = function (st) {
    if (!st) return null;
    const h = homeIsle(st);
    if (!h || h.owned !== true) return null;
    if (h.portId !== startIsle()) h.portId = startIsle();
    h.settlement = normalise(st, h.settlement);
    return h.settlement;
  };

  S.owned = function (st) {
    const h = homeIsle(st);
    return !!(h && h.owned === true);
  };

  /* ---------- numbers ---------- */
  function condEff(s, id) {
    /* a building in poor repair gives less (50% at 0 condition, 100% at full) */
    const c = s.condition[id];
    return 0.5 + 0.5 * (isFinite(c) ? c : 100) / 100;
  }
  function levelOf(s, id) {
    const b = bdef(id);
    return clamp(Math.floor(+s.buildings[id] || 0), 0, b ? (b.maxLevel || MAX_LEVEL_DEFAULT) : MAX_LEVEL_DEFAULT);
  }

  function compute(st, s) {
    const B = W.Buildings;
    const has = function (id) { return !!(B && typeof B.has === 'function' && B.has(st, startIsle(), id)); };
    const fort = has('fort');
    const tradeOffice = has('trade_office');
    const store = has('market_square');
    const church = has('church');
    const lvl = {};
    const eff = {};
    settlementDefs().forEach(function (b) {
      lvl[b.id] = levelOf(s, b.id);
      eff[b.id] = lvl[b.id] * condEff(s, b.id);
    });

    const housing = lvl.housing || 0;
    const popCap = Math.round(40 + 30 * housing);
    const foodBase = Math.round(20 + 50 * (lvl.farm || 0));
    const foodOk = s.pop <= foodBase;

    /* tax income: modest, and unrest or a full purse of grievances cuts it */
    const unrestPenalty = s.unrest > 70 ? 0.55 : (s.unrest > 50 ? 0.8 : 1);
    const taxIncome = Math.max(0, Math.round(s.pop * (s.tax / 100) * (0.9 + s.prosperity / 100) * unrestPenalty));
    /* trade duties from the customs market, the Trade Office and the Company Store */
    const tradeIncome = 4 + Math.max(0, Math.round(
      (eff.market || 0) * (10 + s.prosperity * 0.15) + (tradeOffice ? 6 : 0) + (store ? 8 : 0)
    ));
    const income = taxIncome + tradeIncome;

    let upkeep = 0;
    settlementDefs().forEach(function (b) {
      upkeep += (b.upkeep || 0) * (lvl[b.id] || 0);
    });

    /* defence: town watch, militia, battery, the Company Fort and a loyal populace */
    let def = 8;
    def += 14 * (lvl.barracks || 0) * condEff(s, 'barracks');
    def += 22 * (lvl.battery || 0) * condEff(s, 'battery');
    if (fort) def += 35;
    def += Math.min(10, Math.floor(s.pop / 20));
    def += Math.min(10, Math.floor(s.prosperity / 10));
    def = Math.max(0, Math.round(def));

    const targetPros = clamp(
      10 + 10 * (eff.market || 0) + 6 * (eff.farm || 0) + 4 * (eff.housing || 0)
      + (tradeOffice ? 6 : 0) + (store ? 6 : 0) + (church ? 3 : 0) + (fort ? 4 : 0)
      - s.tax * 0.9 - s.unrest * 0.25,
      0, 100
    );
    const targetUnrest = clamp(
      5 + Math.max(0, s.tax - 10) * 1.8 + (s.pop > popCap ? 8 : 0) + (foodOk ? 0 : 12)
      - (church ? 3 : 0) - (s.prosperity > 55 ? 3 : 0),
      0, 100
    );

    return {
      popCap: popCap, foodBase: foodBase, foodOk: foodOk,
      taxIncome: taxIncome, tradeIncome: tradeIncome, income: income, upkeep: upkeep, net: income - upkeep,
      defence: def, targetPros: targetPros, targetUnrest: targetUnrest,
      levels: lvl, fort: !!fort, tradeOffice: !!tradeOffice, store: !!store, church: !!church
    };
  }

  /* public: single number for the settlement's defence (0 when there is no settlement or another port is asked) */
  S.defence = function (st, portId) {
    if (portId && portId !== startIsle() && portId !== ISLE) return 0;
    const s = S.ensure(st);
    if (!s) return 0;
    return compute(st, s).defence;
  };

  S.info = function (st) {
    const s = S.ensure(st);
    if (!s) return null;
    const c = compute(st, s);
    return {
      name: (homeIsle(st).name || 'Gull Rock'),
      spec: homeIsle(st).spec || 'plantation',
      pop: Math.round(s.pop), popCap: c.popCap,
      prosperity: Math.round(s.prosperity), defence: c.defence,
      tax: s.tax, unrest: Math.round(s.unrest),
      income: c.income, upkeep: c.upkeep, net: c.net,
      taxIncome: c.taxIncome, tradeIncome: c.tradeIncome,
      foodBase: c.foodBase, foodOk: c.foodOk,
      buildings: JSON.parse(JSON.stringify(s.buildings)),
      condition: JSON.parse(JSON.stringify(s.condition))
    };
  };

  /* ---------- costs ---------- */
  S.costFor = function (id, level) {
    const b = bdef(id);
    if (!b) return 0;
    const lv = Math.max(1, Math.floor(+level || 1));
    return Math.round((b.baseCost || 0) * Math.pow(b.step || 1.75, lv - 1));
  };
  S.upgradeCost = function (st, id) {
    const s = S.ensure(st);
    if (!s) return 0;
    const cur = levelOf(s, id);
    return S.costFor(id, cur + 1);
  };
  S.repairCost = function (st, id) {
    const s = S.ensure(st);
    if (!s) return 0;
    const b = bdef(id);
    const lv = levelOf(s, id);
    const cond = s.condition[id];
    if (!b || lv < 1 || cond >= 99.5) return 0;
    return Math.max(1, Math.ceil(((100 - cond) / 100) * (b.baseCost || 0) * Math.pow(b.step || 1.75, lv - 1) * 0.35));
  };

  /* ---------- actions ---------- */
  function spend(st, cost) {
    const ship = st.ship;
    if (!ship) return false;
    if (!isFinite(ship.gold)) ship.gold = 0;
    if (ship.gold < cost) return false;
    ship.gold -= cost;
    return true;
  }

  S.build = function (st, id) {
    const s = S.ensure(st);
    const b = bdef(id);
    if (!s) return { ok: false, msg: 'You have no settlement.' };
    if (!b) return { ok: false, msg: 'Unknown building.' };
    if (levelOf(s, id) > 0) return S.upgrade(st, id);
    const cost = S.costFor(id, 1);
    if (!spend(st, cost)) return { ok: false, msg: 'Not enough gold. ' + b.name + ' costs ' + fmt(cost) + ' gold.' };
    s.buildings[id] = 1;
    s.condition[id] = 100;
    return { ok: true, msg: 'Built ' + b.name + ' in ' + (homeIsle(st).name || 'your settlement') + ' for ' + fmt(cost) + ' gold.', cost: cost };
  };

  S.upgrade = function (st, id) {
    const s = S.ensure(st);
    const b = bdef(id);
    if (!s) return { ok: false, msg: 'You have no settlement.' };
    if (!b) return { ok: false, msg: 'Unknown building.' };
    const cur = levelOf(s, id);
    if (cur < 1) return S.build(st, id);
    const max = b.maxLevel || MAX_LEVEL_DEFAULT;
    if (cur >= max) return { ok: false, msg: b.name + ' is already at its highest level.' };
    const cost = S.costFor(id, cur + 1);
    if (!spend(st, cost)) return { ok: false, msg: 'Not enough gold. Upgrading ' + b.name + ' costs ' + fmt(cost) + ' gold.' };
    s.buildings[id] = cur + 1;
    return { ok: true, msg: b.name + ' upgraded to level ' + (cur + 1) + ' for ' + fmt(cost) + ' gold.', cost: cost };
  };

  S.repair = function (st, id) {
    const s = S.ensure(st);
    const b = bdef(id);
    if (!s) return { ok: false, msg: 'You have no settlement.' };
    if (!b) return { ok: false, msg: 'Unknown building.' };
    const lv = levelOf(s, id);
    if (lv < 1) return { ok: false, msg: 'Build ' + b.name + ' first.' };
    if (s.condition[id] >= 99.5) return { ok: false, msg: b.name + ' is in good repair.' };
    const cost = S.repairCost(st, id);
    if (!spend(st, cost)) return { ok: false, msg: 'Not enough gold. Repairing ' + b.name + ' costs ' + fmt(cost) + ' gold.' };
    s.condition[id] = 100;
    return { ok: true, msg: b.name + ' repaired for ' + fmt(cost) + ' gold.', cost: cost };
  };

  S.setTax = function (st, rate) {
    const s = S.ensure(st);
    if (!s) return { ok: false, msg: 'You have no settlement.' };
    const before = s.tax;
    s.tax = Math.round(clamp(rate, 0, 30) / 5) * 5;
    if (s.tax === before) return { ok: false, msg: 'Tax stays at ' + s.tax + '%.' };
    return { ok: true, msg: 'Tax rate set to ' + s.tax + '%.' };
  };
  S.adjustTax = function (st, delta) {
    const s = S.ensure(st);
    if (!s) return { ok: false, msg: 'You have no settlement.' };
    return S.setTax(st, s.tax + (+delta || 0));
  };

  /* ---------- daily tick ---------- */
  function stepDay(st, s) {
    const c = compute(st, s);
    const day = Math.floor(isFinite(st.day) ? st.day : 0);

    /* population: room, food, taxes and unrest decide growth or exodus */
    let pop = s.pop;
    if (pop < c.popCap) {
      const room = c.popCap - pop;
      let grow = (0.4 + room * 0.035) * (1 - s.tax / 50) * (c.foodOk ? 1 : 0.25) * (s.unrest > 60 ? 0.4 : 1);
      if (grow < 0) grow = 0;
      pop += grow;
    } else if (pop > c.popCap) {
      pop -= (pop - c.popCap) * 0.2;
    }
    if (!c.foodOk) {
      pop -= Math.min(pop * 0.01, (pop - c.foodBase) * 0.03 + 0.3);
      s.unrest = clamp(s.unrest + 1.5, 0, 100);
    }
    s.pop = round2(clamp(pop, 10, 400));

    /* prosperity and unrest drift toward their targets */
    s.prosperity = round2(s.prosperity + (c.targetPros - s.prosperity) * 0.1);
    s.unrest = round2(s.unrest + (c.targetUnrest - s.unrest) * 0.15);

    /* weather and neglect wear the buildings down */
    settlementDefs().forEach(function (b) {
      if (levelOf(s, b.id) > 0) {
        const wear = 0.4 + (s.unrest > 50 ? 0.3 : 0) + (s.tax > 20 ? 0.2 : 0);
        s.condition[b.id] = round2(clamp(s.condition[b.id] - wear, 0, 100));
      } else {
        s.condition[b.id] = 100;
      }
    });

    /* pay the day's income and upkeep into the captain's purse */
    let paid = 0;
    const ship = st.ship;
    if (ship && isFinite(ship.gold)) {
      if (c.net >= 0) { ship.gold += c.net; paid = c.net; }
      else {
        const owed = -c.net;
        const can = Math.min(ship.gold, owed);
        ship.gold -= can;
        paid = -can;
        if (can < owed) s.unrest = clamp(s.unrest + 2, 0, 100);
      }
    }
    s.totalIncome += Math.max(0, c.income);
    s.totalUpkeep += Math.max(0, c.upkeep);
    s.lastDay = day;
    return { day: day, income: c.income, upkeep: c.upkeep, net: paid, pop: s.pop, prosperity: s.prosperity, defence: c.defence };
  }

  /* run the settlement forward to the current game day. Safe to call any time. */
  S.sync = function (st) {
    const s = S.ensure(st);
    if (!s) return null;
    const day = Math.floor(isFinite(st.day) ? st.day : 0);
    if (day < s.lastDay) { s.lastDay = day; return null; }
    if (day === s.lastDay) return null;
    let steps = day - s.lastDay;
    if (steps > 400) { steps = 400; s.lastDay = day - 400; }
    let last = null;
    while (s.lastDay < day) last = stepDay(st, s);
    return last;
  };
  S.daily = S.sync;
  S.tickDay = function (st, days) {
    const s = S.ensure(st);
    if (!s) return null;
    const n = Math.max(1, Math.floor(+days || 1));
    let last = null;
    for (let i = 0; i < n; i++) {
      if (isFinite(st.day)) st.day += 1;
      last = S.sync(st);
    }
    return last;
  };

  /* hook the game's existing daily tick (W.Econ.daily runs in main.js when the day rolls over) */
  function hookDaily() {
    if (!W.Econ || typeof W.Econ.daily !== 'function' || W.Econ.__settleWrapped) return;
    const orig = W.Econ.daily;
    W.Econ.daily = function (first, second, third) {
      const res = orig.apply(this, arguments);
      try {
        let st = null;
        if (first && typeof first === 'object' && first.ship) st = first;
        else if (second && typeof second === 'object' && second.ship) st = second;
        if (!st && W.game && W.game.state) st = W.game.state;
        if (st) S.sync(st);
      } catch (e) {}
      return res;
    };
    W.Econ.__settleWrapped = true;
  }

  /* ---------- styles (injected once) ---------- */
  function injectStyle() {
    if (typeof document === 'undefined' || document.getElementById('settlement-style')) return;
    const style = document.createElement('style');
    style.id = 'settlement-style';
    style.textContent =
      '#settlement-screen{position:fixed;inset:0;z-index:32;align-items:center;justify-content:center;padding:calc(10px + env(safe-area-inset-top,0px)) calc(10px + env(safe-area-inset-right,0px)) calc(10px + env(safe-area-inset-bottom,0px)) calc(10px + env(safe-area-inset-left,0px));overflow-y:auto;-webkit-overflow-scrolling:touch;background:radial-gradient(circle at 50% 35%,rgba(10,30,45,.2),rgba(6,18,28,.68));display:flex}'
      + '#settlement-screen.hidden{display:none!important}'
      + '.stl-panel{width:min(560px,100%);max-height:100%;margin:auto;display:flex;flex-direction:column;overflow:hidden;padding:0;border-radius:18px}'
      + '.stl-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 14px 10px;border-bottom:2px solid var(--gold);background:linear-gradient(180deg,rgba(255,220,150,.1),rgba(0,0,0,0) 70%)}'
      + '.stl-head>div{min-width:0}'
      + '.stl-head h2{margin:0;text-align:center;font-size:clamp(19px,5vw,24px);line-height:1.1}'
      + '.stl-head h2::after{display:none}'
      + '.stl-head p{margin:3px 0 0;font-size:12px;color:#d9c79c;overflow-wrap:anywhere;text-align:center}'
      + '.stl-head .icon-btn{flex:none;width:44px;height:44px;min-width:44px}'
      + '.stl-head .icon-btn svg{width:21px;height:21px}'
      + '.stl-body{overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px 12px 14px;scrollbar-width:thin;scrollbar-color:#a87a34 rgba(0,0,0,.22)}'
      + '.stl-body::-webkit-scrollbar{width:6px}.stl-body::-webkit-scrollbar-thumb{background:linear-gradient(#d9a441,#8a5a1f);border-radius:6px}'
      + '.stl-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px}'
      + '.stl-stat{background:linear-gradient(180deg,rgba(255,220,150,.1),rgba(255,240,200,.03));border:1.5px solid rgba(226,178,74,.34);border-radius:10px;padding:6px 9px;min-width:0;box-shadow:inset 0 1px 0 rgba(255,228,165,.14)}'
      + '.stl-stat span{display:block;font-size:10px;letter-spacing:.06em;text-transform:uppercase;font-weight:800;color:#e0bf82}'
      + '.stl-stat b{display:block;font-size:15px;color:#fff3d6;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;line-height:1.25}'
      + '.stl-stat b.good{color:#a6e6a6}.stl-stat b.bad{color:#ffb08a}'
      + '.stl-sec{font-family:var(--serif);color:#ffe6a6;font-size:15px;margin:13px 2px 6px;padding-bottom:4px;border-bottom:1px solid rgba(226,178,74,.28)}'
      + '.stl-tax{display:flex;align-items:center;gap:8px;background:rgba(0,0,0,.2);border:1.5px solid rgba(226,178,74,.28);border-radius:11px;padding:8px 9px;flex-wrap:wrap}'
      + '.stl-tax-txt{flex:1 1 140px;min-width:0}'
      + '.stl-tax-txt b{display:block;font-size:14px;color:#fff3d6}'
      + '.stl-tax-txt small{display:block;font-size:11px;line-height:1.3;color:#d9c79c}'
      + '.stl-tax-btns{display:flex;gap:6px;flex:none}'
      + '.stl-tax-btns .btn{min-height:44px;min-width:48px;padding:6px 12px;font-size:15px}'
      + '.stl-bld{border:1.5px solid rgba(226,178,74,.3);border-radius:12px;padding:8px 9px;margin-bottom:8px;background:linear-gradient(180deg,rgba(255,220,150,.07),rgba(255,240,200,.02));box-shadow:inset 0 1px 0 rgba(255,228,165,.1)}'
      + '.stl-bld.built{border-color:rgba(127,207,138,.5);box-shadow:inset 3px 0 0 rgba(127,207,138,.8),inset 0 1px 0 rgba(255,228,165,.1)}'
      + '.stl-bld-main{display:flex;align-items:flex-start;gap:9px}'
      + '.stl-bld-ic{font-size:21px;width:26px;text-align:center;flex:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}'
      + '.stl-bld-txt{flex:1 1 auto;min-width:0}'
      + '.stl-bld-txt h3{margin:0;font-family:var(--serif);font-size:14.5px;color:#fff3cf;display:flex;align-items:center;gap:6px;flex-wrap:wrap}'
      + '.stl-lvl{font-family:var(--sans);font-size:10.5px;font-weight:800;background:rgba(120,200,120,.22);color:#9fe39f;border:1px solid rgba(127,207,138,.45);padding:1px 6px;border-radius:6px}'
      + '.stl-bld-txt p{margin:2px 0 0;font-size:12px;line-height:1.3;color:#d9c9a0}'
      + '.stl-meta{font-size:11px;color:#cdb88c;margin-top:3px;font-weight:600}'
      + '.stl-cond{height:5px;border-radius:99px;background:rgba(0,0,0,.45);margin-top:4px;overflow:hidden}'
      + '.stl-cond i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#d99a2b,#ffd873)}'
      + '.stl-cond.low i{background:linear-gradient(90deg,#b03a2e,#ff8a6a)}'
      + '.stl-bld-btns{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}'
      + '.stl-bld-btns .btn{flex:1 1 auto;min-height:44px;padding:8px 10px;font-size:13px;border-radius:10px}'
      + '.stl-tag{flex:1 1 auto;display:flex;align-items:center;justify-content:center;font-size:12px;color:#9fe39f;min-height:34px}'
      + '.stl-note{font-size:11.5px;line-height:1.4;color:#d9c79c;margin:6px 2px 0}'
      + '.stl-works{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px}'
      + '.stl-work{font-size:11.5px;font-weight:600;color:#f0dfba;background:rgba(255,240,200,.07);border:1px solid rgba(226,178,74,.28);border-radius:9px;padding:4px 8px}'
      + '.stl-foot{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));border-top:2px solid var(--gold);background:rgba(0,0,0,.15)}'
      + '.stl-foot .btn{flex:1;min-height:44px}'
      + '.city-settle-btn{flex:none;min-height:44px;padding:6px 10px;font-size:13px}'
      + '#btn-settlement{white-space:nowrap}'
      + '@media (min-width:560px){.stl-stats{grid-template-columns:repeat(4,1fr)}}'
      + '@media (max-width:360px){.stl-stat b{font-size:14px}.stl-bld-btns .btn{font-size:12.5px;padding:7px 8px}}';
    (document.head || document.documentElement).appendChild(style);
  }

  /* ---------- panel ---------- */
  function $(id) { return document.getElementById(id); }

  function buildPanel() {
    if (typeof document === 'undefined') return;
    injectStyle();
    if ($('settlement-screen')) return;
    const app = $('app') || document.body;
    const screen = document.createElement('div');
    screen.id = 'settlement-screen';
    screen.className = 'overlay hidden';
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');
    screen.setAttribute('aria-labelledby', 'stl-title');
    screen.innerHTML =
      '<div class="stl-panel panel dark">'
      + '<div class="stl-head">'
      + '<div><h2 id="stl-title">Settlement</h2><p id="stl-sub">Your island port</p></div>'
      + '<button class="icon-btn light" id="stl-close" type="button" aria-label="Close settlement" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="stl-body" id="stl-body"></div>'
      + '<div class="stl-foot"><button class="btn primary" id="stl-done" type="button">Done</button></div>'
      + '</div>';
    app.appendChild(screen);
    S.els.screen = screen;
    S.els.body = $('stl-body');
    S.els.title = $('stl-title');
    S.els.sub = $('stl-sub');

    screen.addEventListener('click', function (e) {
      if (e.target === screen) { S.close(); return; }
      if (!e.target || !e.target.closest) return;
      if (e.target.closest('#stl-close') || e.target.closest('#stl-done')) { sfx('click'); S.close(); return; }
      const actBtn = e.target.closest('button[data-sact]');
      if (actBtn && !actBtn.disabled) {
        sfx('click');
        const st = W.game && W.game.state;
        const act = actBtn.getAttribute('data-sact');
        const id = actBtn.getAttribute('data-sid');
        let r = { ok: false, msg: 'Nothing to do.' };
        if (act === 'build') r = S.build(st, id);
        else if (act === 'upgrade') r = S.upgrade(st, id);
        else if (act === 'repair') r = S.repair(st, id);
        else if (act === 'tax-') r = S.adjustTax(st, -5);
        else if (act === 'tax+') r = S.adjustTax(st, 5);
        if (r && r.ok) { toast(r.msg, 'ok'); sfx('buy'); }
        else { toast((r && r.msg) || 'Cannot do that.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && st && st.docked) { try { W.UI.refreshMarket(st); } catch (err) {} }
        S.render(true);
        return;
      }
      const row = e.target.closest('.stl-bld');
      if (row) row.classList.toggle('open');
    });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && S._open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        S.close();
      }
    }, true);
  }

  function statCard(label, value, cls) {
    return '<div class="stl-stat"><span>' + label + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</b></div>';
  }

  function signInt(n) { n = Math.round(n); return (n > 0 ? '+' : (n < 0 ? '−' : '')) + Math.abs(n); }

  function buildingRow(st, s, b, gold) {
    const lvl = levelOf(s, b.id);
    const max = b.maxLevel || MAX_LEVEL_DEFAULT;
    const cond = Math.round(s.condition[b.id]);
    const built = lvl > 0;
    let btns = '';
    if (!built) {
      const cost = S.costFor(b.id, 1);
      btns = '<button class="btn small primary" type="button" data-sact="build" data-sid="' + b.id + '"' + (gold >= cost ? '' : ' disabled') + '>Build · ' + fmt(cost) + ' gold</button>';
    } else {
      if (lvl < max) {
        const cost = S.costFor(b.id, lvl + 1);
        btns += '<button class="btn small primary" type="button" data-sact="upgrade" data-sid="' + b.id + '"' + (gold >= cost ? '' : ' disabled') + '>Upgrade · ' + fmt(cost) + ' gold</button>';
      }
      if (cond < 100) {
        const rc = S.repairCost(st, b.id);
        btns += '<button class="btn small ghost" type="button" data-sact="repair" data-sid="' + b.id + '"' + (gold >= rc ? '' : ' disabled') + '>Repair · ' + fmt(rc) + ' gold</button>';
      }
      if (!btns) btns = '<span class="stl-tag">Fully upgraded ✓</span>';
    }
    return '<div class="stl-bld' + (built ? ' built' : '') + '">'
      + '<div class="stl-bld-main">'
      + '<span class="stl-bld-ic" aria-hidden="true">' + b.icon + '</span>'
      + '<div class="stl-bld-txt">'
      + '<h3>' + esc(b.name) + (built ? ' <span class="stl-lvl">Level ' + lvl + ' / ' + max + '</span>' : '') + '</h3>'
      + '<p>' + esc(b.perk) + '</p>'
      + '<div class="stl-meta">' + (built ? 'Upkeep ' + fmt((b.upkeep || 0) * lvl) + ' gold/day · Condition ' + cond + '%' : 'Upkeep ' + fmt(b.upkeep || 0) + ' gold/day per level') + '</div>'
      + (built ? '<div class="stl-cond' + (cond < 50 ? ' low' : '') + '"><i style="width:' + cond + '%"></i></div>' : '')
      + '</div></div>'
      + '<div class="stl-bld-btns">' + btns + '</div>'
      + '</div>';
  }

  S.render = function (keepScroll) {
    const G = W.game;
    const st = G && G.state;
    if (!st || !S.els.body) return;
    const s = S.ensure(st);
    if (!s) return;
    const h = homeIsle(st);
    const c = compute(st, s);
    const gold = (st.ship && isFinite(st.ship.gold)) ? Math.floor(st.ship.gold) : 0;
    const specNames = { plantation: 'Sugar Plantation', shipyard: "Shipwright's Cove", freeport: 'Free Trading Post' };
    const specName = specNames[h.spec] || 'Settlement';
    if (S.els.title) S.els.title.textContent = h.name || 'Gull Rock';
    if (S.els.sub) S.els.sub.textContent = 'Your settlement · ' + specName + ' · Gold ' + fmt(gold);

    const oldScroll = S.els.body.scrollTop;
    let html = '';
    html += '<div class="stl-stats">'
      + statCard('Population', Math.round(s.pop) + ' / ' + c.popCap)
      + statCard('Prosperity', Math.round(s.prosperity) + ' / 100')
      + statCard('Defence', String(c.defence), c.defence >= 60 ? 'good' : '')
      + statCard('Unrest', Math.round(s.unrest) + ' / 100', s.unrest >= 50 ? 'bad' : '')
      + statCard('Income', '+' + fmt(c.income) + ' / day', 'good')
      + statCard('Upkeep', '−' + fmt(c.upkeep) + ' / day', c.upkeep > 0 ? 'bad' : '')
      + statCard('Net', signInt(c.net) + ' / day', c.net >= 0 ? 'good' : 'bad')
      + statCard('Tax rate', s.tax + '%')
      + '</div>';

    html += '<div class="stl-sec">Town taxes</div>'
      + '<div class="stl-tax">'
      + '<div class="stl-tax-txt"><b>Tax rate: ' + s.tax + '%</b><small>Tax brings ' + fmt(c.taxIncome) + ' gold/day. Higher tax slows growth and raises unrest. Trade duties bring ' + fmt(c.tradeIncome) + ' gold/day.</small></div>'
      + '<div class="stl-tax-btns">'
      + '<button class="btn small ghost" type="button" data-sact="tax-" aria-label="Lower tax rate"' + (s.tax <= 0 ? ' disabled' : '') + '>−5%</button>'
      + '<button class="btn small ghost" type="button" data-sact="tax+" aria-label="Raise tax rate"' + (s.tax >= 30 ? ' disabled' : '') + '>+5%</button>'
      + '</div></div>'
      + '<p class="stl-note">' + (c.foodOk
        ? 'Food: the plots feed ' + c.foodBase + ' people. The town is fed and grows.'
        : 'Food shortage! The plots feed only ' + c.foodBase + ' people. Build or upgrade Provision Plots to stop unrest and hunger.')
      + '</p>';

    html += '<div class="stl-sec">Settlement buildings</div>';
    settlementDefs().forEach(function (b) { html += buildingRow(st, s, b, gold); });

    const works = [];
    const B = W.Buildings;
    if (B && typeof B.has === 'function') {
      works.push('Harbour dues: +4 gold/day');
      if (c.tradeOffice) works.push('Trade Office: +6 gold/day');
      if (c.store) works.push('Company Store: +8 gold/day, +6 prosperity');
      if (c.church) works.push('Company Chapel: −3 unrest');
      if (c.fort) works.push('Company Fort: +35 defence');
    }
    html += '<div class="stl-sec">Port works here</div>';
    if (works.length) html += '<div class="stl-works">' + works.map(function (w) { return '<span class="stl-work">' + esc(w) + '</span>'; }).join('') + '</div>';
    html += '<p class="stl-note">' + (works.length ? 'Build more port works from the City menu at this port. ' : 'Build the Company Fort, Store and Chapel from the City menu at this port. ')
      + 'Each day at sea pays income and upkeep. Buildings wear down with time and bad order: repair them to keep full output and defence.</p>';

    S.els.body.innerHTML = html;
    if (keepScroll) S.els.body.scrollTop = oldScroll;
  };

  S.open = function () {
    const G = W.game;
    const st = G && G.state;
    if (!st || !S.owned(st)) { toast('You have no settlement yet.', 'warn'); return false; }
    buildPanel();
    S.ensure(st);
    S._open = true;
    S.render();
    if (S.els.screen) S.els.screen.classList.remove('hidden');
    if (S.els.body) S.els.body.scrollTop = 0;
    return true;
  };
  S.close = function () {
    if (!S._open) return;
    S._open = false;
    if (S.els.screen) S.els.screen.classList.add('hidden');
  };
  S.isOpen = function () { return !!S._open; };

  /* ---------- entry buttons ---------- */
  function ensureMarketButton() {
    if (typeof document === 'undefined') return;
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return;
    let btn = document.getElementById('btn-settlement');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btn-settlement';
      btn.type = 'button';
      btn.className = 'btn small ghost settlement-open-btn';
      btn.setAttribute('aria-label', 'Open settlement management');
      btn.textContent = 'Settlement';
      btn.addEventListener('click', function () {
        const st = W.game && W.game.state;
        if (!st || st.docked !== startIsle()) return;
        sfx('click');
        S.open();
      });
      head.insertBefore(btn, head.firstChild);
    }
    btn.classList.add('hidden');
  }

  function syncEntryButtons() {
    const G = W.game;
    const st = G && G.state;
    const atHome = !!(st && st.docked === startIsle() && S.owned(st));
    const btn = document.getElementById('btn-settlement');
    if (btn) btn.classList.toggle('hidden', !(atHome && !S._open));
    const cityBtn = document.getElementById('btn-city-settlement');
    if (cityBtn) cityBtn.classList.toggle('hidden', !atHome);
  }

  /* light UI pump: day-rollover fallback, entry buttons, and live refresh while the panel is open */
  function pump() {
    try {
      hookDaily();
      ensureMarketButton();
      syncEntryButtons();
      const G = W.game;
      const st = G && G.state;
      if (!st) return;
      if (st !== S.lastSeenState) {
        S.lastSeenState = st;
        const s0 = S.ensure(st);
        S.lastSeenDay = s0 ? s0.lastDay : -1;
      }
      const s = S.ensure(st);
      if (!s) return;
      const day = Math.floor(isFinite(st.day) ? st.day : 0);
      if (day > s.lastDay) S.sync(st);
      if (S._open) {
        const gold = (st.ship && isFinite(st.ship.gold)) ? Math.floor(st.ship.gold) : 0;
        const sig = [Math.floor(st.day), gold, s.pop, s.prosperity, s.tax, s.unrest, s.lastDay, JSON.stringify(s.buildings), JSON.stringify(s.condition)].join('|');
        if (sig !== S.lastSig) { S.lastSig = sig; S.render(true); }
      } else {
        S.lastSig = '';
      }
    } catch (e) {}
  }

  function boot() {
    injectStyle();
    hookDaily();
    buildPanel();
    ensureMarketButton();
    pump();
    setInterval(pump, 400);
  }

  /* ---------- public ---------- */
  S.ISLE_ID = ISLE;
  S.fresh = freshSettlement;
  S.catalog = settlementDefs;
  W.Settlement = S;

  hookDaily();
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else setTimeout(boot, 0);
  }
})();
