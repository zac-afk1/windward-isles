/* Windward · economy: supply, demand, prices, daily market drift and news */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const E = {};

  const ELASTICITY = 0.75;   /* how strongly price reacts to stock */
  const REVERT = 0.06;       /* daily pull of stock back to its target */
  const NOISE = 0.03;        /* daily random wobble */

  const ROLES = {
    produce: { target: 190, mult: 0.64 },
    demand: { target: 48, mult: 1.36 },
    neutral: { target: 105, mult: 1.0 }
  };

  E.roleOf = function (port, goodId) {
    if (port.produces.indexOf(goodId) >= 0) return 'produce';
    if (port.demands.indexOf(goodId) >= 0) return 'demand';
    return 'neutral';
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
        markets[p.id][g.id] = { role: role, target: r.target, mult: r.mult, stock: stock };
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

  /* Selling qty units: unit k is sold into stock + k */
  E.quoteSell = function (ps, good, qty) {
    let total = 0;
    const n = Math.max(0, Math.floor(qty));
    for (let k = 1; k <= n; k++) total += E.priceAt(ps, good, ps.stock + k);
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

  /* One game day passes: stocks drift back to target, then maybe news hits */
  E.daily = function (markets, rand) {
    for (const pid in markets) {
      for (const gid in markets[pid]) {
        const ps = markets[pid][gid];
        const shock = (rand() * 2 - 1) * ps.target * NOISE;
        ps.stock = W.clamp(ps.stock + (ps.target - ps.stock) * REVERT + shock, 6, ps.target * 2.6);
      }
    }
    let news = null;
    if (rand() < 0.45) {
      const p = W.PORTS[Math.floor(rand() * W.PORTS.length)];
      const g = W.GOODS[Math.floor(rand() * W.GOODS.length)];
      const ps = markets[p.id][g.id];
      if (rand() < 0.5) {
        ps.stock = Math.max(6, ps.stock * 0.62);
        news = { text: p.name + ': poor ' + g.name.toLowerCase() + ' harvest. Stock is short and prices rise.', portId: p.id, goodId: g.id };
      } else {
        ps.stock = Math.min(ps.target * 2.6, ps.stock * 1.45);
        news = { text: p.name + ': ' + g.name.toLowerCase() + ' glut. Traders are selling cheap.', portId: p.id, goodId: g.id };
      }
    }
    return news;
  };

  W.Econ = E;
})();
