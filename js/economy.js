/* Windward · economy: supply, demand, prices, daily market drift and news */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const E = {};

  const ELASTICITY = 0.75;   /* how strongly price reacts to stock */
  const REVERT = 0.25;       /* daily pull of stock back to its target */
  const NOISE = 0.03;        /* daily random wobble */

  const ROLES = {
    produce: { target: 190, mult: 0.78 },
    demand: { target: 48, mult: 1.18 },
    neutral: { target: 105, mult: 1.0 }
  };
  const SIZE_FACTOR = { small: 0.6, mid: 1.0, major: 1.5 };
  const HISTORY_LIMIT = 56;

  E.roleOf = function (port, goodId) {
    if (port.produces.indexOf(goodId) >= 0) return 'produce';
    if (port.demands.indexOf(goodId) >= 0) return 'demand';
    return 'neutral';
  };

  E.sizeFactor = function (port) {
    return (SIZE_FACTOR && SIZE_FACTOR[port && port.size]) ? SIZE_FACTOR[port.size] : 1.0;
  };

  E.dailyNeed = function (port, goodId) {
    const role = E.roleOf(port, goodId);
    const f = E.sizeFactor(port);
    if (role === 'produce') return -Math.max(1, Math.round(4 * f));
    if (role === 'demand') return Math.max(1, Math.round(2 * f));
    return Math.max(0, Math.round(1 * f));
  };

  E.create = function () {
    const markets = {};
    W.PORTS.forEach(function (p, i) {
      markets[p.id] = {};
      W.GOODS.forEach(function (g, j) {
        const role = E.roleOf(p, g.id);
        const r = ROLES[role];
        const rng = W.rng(7919 + i * 131 + j * 977 + 13);
        let stock;
        if (role === 'demand') stock = r.target * (0.86 + rng() * 0.24);
        else if (role === 'produce') stock = r.target * (0.96 + rng() * 0.14);
        else stock = r.target * (0.94 + rng() * 0.14);
        const need = E.dailyNeed(p, g.id);
        const price = Math.max(1, Math.round(g.base * r.mult * Math.pow(r.target / Math.max(4, stock), ELASTICITY)));
        markets[p.id][g.id] = { role: role, target: r.target, mult: r.mult, stock: stock, need: need, trend: 'same', lastPrice: price, history: [price] };
      });
    });
    return markets;
  };

  /* Price of one unit at a given stock level */
  E.priceAt = function (ps, good, stock) {
    return Math.max(1, Math.round(good.base * ps.mult * Math.pow(ps.target / Math.max(4, stock), ELASTICITY)));
  };
  E.priceOf = function (ps, good) {
    return E.priceAt(ps, good, ps.stock);
  };

  E.ensureState = function (st) {
    if (!st || !st.markets) return;
    if (W && W.PORTS && W.GOODS) {
      W.PORTS.forEach(function (p) {
        W.GOODS.forEach(function (g) {
          if (!st.markets[p.id]) st.markets[p.id] = {};
          let ps = st.markets[p.id][g.id];
          if (!ps || typeof ps !== 'object') {
            const role = E.roleOf(p, g.id);
            const r = ROLES[role];
            ps = { role: role, target: r.target, mult: r.mult, stock: r.target, need: E.dailyNeed(p, g.id), trend: 'same', lastPrice: g.base, history: [g.base] };
            st.markets[p.id][g.id] = ps;
          }
          if (!isFinite(ps.need)) ps.need = E.dailyNeed(p, g.id);
          if (ps.role !== 'produce' && ps.role !== 'demand' && ps.role !== 'neutral') ps.role = E.roleOf(p, g.id);
          if (!isFinite(ps.target)) { const r = ROLES[ps.role || 'neutral']; ps.target = r.target; }
          /* always use the current balance numbers so older saves pick up rebalances */
          { const r = ROLES[ps.role || 'neutral']; ps.mult = r.mult; }
          if (!isFinite(ps.stock)) ps.stock = ps.target || 100;
          ps.stock = W.clamp(ps.stock, 1, (ps.target || 100) * 3.2);
          if (!Array.isArray(ps.history)) ps.history = [];
          const curPrice = E.priceOf(ps, g);
          if (!ps.history.length) ps.history.push(curPrice);
          if (ps.trend !== 'up' && ps.trend !== 'down' && ps.trend !== 'same') ps.trend = 'same';
          if (!isFinite(ps.lastPrice)) ps.lastPrice = curPrice;
        });
      });
    }
  };

  E.trend = function (ps, good) {
    if (!ps) return 'same';
    if (ps.trend === 'up' || ps.trend === 'down' || ps.trend === 'same') return ps.trend;
    return 'same';
  };

  E.history = function (st, portId, goodId) {
    if (!st && typeof portId === 'string' && W && W.game && W.game.state) { st = W.game.state; }
    if (!st || !st.markets || !st.markets[portId] || !st.markets[portId][goodId]) return [];
    const ps = st.markets[portId][goodId];
    return Array.isArray(ps.history) ? ps.history.slice() : [];
  };
  E.priceHistory = E.history;

  /* Buying qty units: unit k costs the price at stock - k */
  E.quoteBuy = function (ps, good, qty) {
    let total = 0;
    const n = Math.max(0, Math.floor(qty));
    for (let k = 0; k < n; k++) total += E.priceAt(ps, good, ps.stock - k);
    return total;
  };
  E.applyBuy = function (ps, qty) {
    ps.stock = Math.max(5, ps.stock - qty);
  };

  /* Selling: the town buys for a little less than the listed price.
     This small spread stops a same-port buy-and-sell from being free. */
  const SELL_SPREAD = 0.10;
  E.SELL_SPREAD = SELL_SPREAD;
  E.sellUnitPrice = function (ps, good, k) {
    return Math.max(1, Math.round(E.priceAt(ps, good, ps.stock + k) * (1 - SELL_SPREAD)));
  };
  E.quoteSell = function (ps, good, qty) {
    let total = 0;
    const n = Math.max(0, Math.floor(qty));
    for (let k = 1; k <= n; k++) total += E.sellUnitPrice(ps, good, k);
    return total;
  };
  E.applySell = function (ps, qty) {
    ps.stock = Math.min(ps.target * 3.2, ps.stock + qty);
  };

  /* Price label vs. the good's base value */
  E.verdict = function (price, good) {
    const r = price / good.base;
    if (r < 0.86) return 'cheap';
    if (r > 1.14) return 'dear';
    return 'fair';
  };

  /* True when the town has little stock left, so the good is scarce and dear */
  E.scarce = function (ps) {
    return ps.stock < ps.target * 0.75;
  };

  /* ---------- last known prices ---------- */

  /* Remember the prices the player has just seen at a port.
     dir = 'up' or 'down' when the price moved since the last look. */
  E.notePrices = function (st, portId) {
    const m = st.markets[portId];
    if (!m) return;
    if (!st.known) st.known = {};
    const k = st.known[portId] || (st.known[portId] = {});
    W.GOODS.forEach(function (g) {
      const price = E.priceOf(m[g.id], g);
      const prev = k[g.id];
      let dir;
      if (!prev) dir = 'new';
      else if (price > prev.price) dir = 'up';
      else if (price < prev.price) dir = 'down';
      else dir = prev.dir;
      k[g.id] = { price: price, dir: dir, day: st.day };
    });
  };

  /* The best price you know for a good in any port except this one.
     Ports with a Trade Office give a live price; others give the last known price. */
  E.bestKnown = function (st, goodId, exceptPortId) {
    const known = st.known || {};
    let best = null;
    for (let i = 0; i < W.PORTS.length; i++) {
      const pid = W.PORTS[i].id;
      if (pid === exceptPortId) continue;
      const hasOffice = !!(W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, pid, 'trade_office'));
      let price = null, dir = 'new', day = (st && isFinite(st.day)) ? st.day : 0, live = false;
      if (hasOffice && st && st.markets && st.markets[pid] && st.markets[pid][goodId]) {
        price = E.priceOf(st.markets[pid][goodId], W.Goods.byId[goodId]);
        live = true;
      } else {
        const k = known[pid] && known[pid][goodId];
        if (!k) continue;
        price = k.price; dir = k.dir; day = k.day;
      }
      if (price == null) continue;
      if (!best || price > best.price) best = { portId: pid, price: price, dir: dir, day: day, live: live };
    }
    return best;
  };

  /* Restore the price notes from a save */
  E.loadKnown = function (st, raw) {
    st.known = {};
    if (!raw || typeof raw !== 'object') return;
    W.PORTS.forEach(function (p) {
      const src = raw[p.id];
      if (!src || typeof src !== 'object') return;
      const dst = {};
      W.GOODS.forEach(function (g) {
        const k = src[g.id];
        if (!k || !isFinite(k.price)) return;
        dst[g.id] = {
          price: Math.max(1, Math.round(+k.price)),
          dir: (k.dir === 'up' || k.dir === 'down' || k.dir === 'same') ? k.dir : 'new',
          day: Math.max(0, +k.day || 0)
        };
      });
      if (Object.keys(dst).length) st.known[p.id] = dst;
    });
  };

  /* One game day passes: towns use up what they need and restock what they make,
     stocks drift back to target, then maybe news hits. */
  E.daily = function (first, second, third) {
    let st = null, markets = null, rand = Math.random;
    if (first && typeof first === 'object' && first.markets && !first.id) { st = first; markets = first.markets; }
    else { markets = first; if (second && typeof second === 'object' && second.markets) st = second; }
    if (typeof second === 'function') rand = second;
    if (typeof third === 'function') rand = third;
    if (!markets) return null;
    if (st) E.ensureState(st);

    const candidates = [];
    for (const pid in markets) {
      const port = (W.Ports && W.Ports.byId) ? W.Ports.byId[pid] : null;
      for (const gid in markets[pid]) {
        const ps = markets[pid][gid];
        const good = (W.Goods && W.Goods.byId) ? W.Goods.byId[gid] : null;
        if (!ps || !good) continue;
        if (!isFinite(ps.need)) ps.need = port ? E.dailyNeed(port, gid) : 0;
        const oldPrice = E.priceOf(ps, good);
        const oldStock = ps.stock;
        /* towns use up what they demand and restock what they produce */
        ps.stock = ps.stock - (isFinite(ps.need) ? ps.need : 0);
        /* drift back to the target stock over time */
        ps.stock = ps.stock + (ps.target - ps.stock) * REVERT;
        /* small daily wobble */
        const shock = (rand() * 2 - 1) * ps.target * NOISE;
        ps.stock = ps.stock + shock;
        ps.stock = W.clamp(ps.stock, 1, ps.target * 3.2);
        const newPrice = E.priceOf(ps, good);
        /* trend for the arrow in the trade table */
        if (newPrice > oldPrice * 1.03) ps.trend = 'up';
        else if (newPrice < oldPrice * 0.97) ps.trend = 'down';
        else ps.trend = 'same';
        ps.lastPrice = newPrice;
        /* keep a short price history for the chart */
        if (!Array.isArray(ps.history)) ps.history = [];
        ps.history.push(newPrice);
        if (ps.history.length > HISTORY_LIMIT) ps.history.splice(0, ps.history.length - HISTORY_LIMIT);

        const jump = oldPrice > 0 ? newPrice / oldPrice : 1;
        const runout = ps.stock <= 6;
        const glut = ps.stock >= ps.target * 2.4 && newPrice <= oldPrice * 0.85;
        const spike = jump >= 1.18;
        if (runout || spike || glut) {
          const sev = runout ? 3 : (spike ? jump : (oldPrice / Math.max(1, newPrice)));
          candidates.push({ port: port, good: good, ps: ps, jump: jump, runout: runout, glut: glut, spike: spike, sev: sev, oldPrice: oldPrice, newPrice: newPrice });
        }
      }
    }

    let news = null;
    /* prefer the biggest move */
    candidates.sort(function (a, b) { return (b.sev || 0) - (a.sev || 0); });
    const top = candidates[0];
    if (top) {
      const p = top.port, g = top.good;
      if (top.runout) {
        news = { text: p.name + ': ' + g.name.toLowerCase() + ' is almost gone. Prices shoot up.', portId: p.id, goodId: g.id };
      } else if (top.glut) {
        news = { text: p.name + ': a glut of ' + g.name.toLowerCase() + '. Prices fall.', portId: p.id, goodId: g.id };
      } else {
        news = { text: p.name + ': ' + g.name.toLowerCase() + ' prices jump. Traders take note.', portId: p.id, goodId: g.id };
      }
    } else if (rand() < 0.35) {
      const p = W.PORTS[Math.floor(rand() * W.PORTS.length)];
      const g = W.GOODS[Math.floor(rand() * W.GOODS.length)];
      const ps = markets[p.id][g.id];
      if (rand() < 0.5) {
        ps.stock = Math.max(1, ps.stock * 0.62);
        const np = E.priceOf(ps, g);
        ps.trend = np > ps.lastPrice * 1.03 ? 'up' : (np < ps.lastPrice * 0.97 ? 'down' : 'same');
        ps.lastPrice = np;
        if (!Array.isArray(ps.history)) ps.history = [];
        ps.history.push(np);
        if (ps.history.length > HISTORY_LIMIT) ps.history.splice(0, ps.history.length - HISTORY_LIMIT);
        news = { text: p.name + ': poor ' + g.name.toLowerCase() + ' harvest. Stock is short and prices rise.', portId: p.id, goodId: g.id };
      } else {
        ps.stock = Math.min(ps.target * 2.6, ps.stock * 1.45);
        const np = E.priceOf(ps, g);
        ps.trend = np > ps.lastPrice * 1.03 ? 'up' : (np < ps.lastPrice * 0.97 ? 'down' : 'same');
        ps.lastPrice = np;
        if (!Array.isArray(ps.history)) ps.history = [];
        ps.history.push(np);
        if (ps.history.length > HISTORY_LIMIT) ps.history.splice(0, ps.history.length - HISTORY_LIMIT);
        news = { text: p.name + ': ' + g.name.toLowerCase() + ' glut. Traders are selling cheap.', portId: p.id, goodId: g.id };
      }
    }
    return news;
  };

  W.Econ = E;
})();
