/* Windward · tavern delivery contracts */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = {};
  const CFG = {
    OFFERS: 3,        /* jobs on each tavern board */
    MAX_ACTIVE: 3,    /* jobs the captain can carry at once */
    OFFER_DAYS: 4,    /* old offers leave the board after this many days */
    MIN_VALUE: 380,   /* cargo value in base gold of a job ... */
    MAX_VALUE: 760,   /* ... between these two */
    PAY: 1.38,        /* reward = cargo base value * PAY + distance pay */
    DIST_PAY: 0.05
  };
  C.CFG = CFG;

  C.create = function () {
    return { nextId: 1, done: 0, offers: {}, active: [] };
  };

  C.genOffer = function (st, portId, rand) {
    rand = rand || Math.random;
    const c = st.contracts;
    const port = W.Ports.byId[portId];
    /* the goods are made at this port, and some other port wants them */
    let goods = port.produces.filter(function (gid) {
      return W.PORTS.some(function (p) { return p.id !== portId && p.demands.indexOf(gid) >= 0; });
    });
    if (!goods.length) goods = port.produces.slice();
    /* avoid two jobs at this port with the same goods and the same destination */
    const board = (c.offers && c.offers[portId]) || [];
    let gid = null, to = null;
    for (let tryN = 0; tryN < 10; tryN++) {
      const g = goods[Math.floor(rand() * goods.length)];
      let dests = W.PORTS.filter(function (p) { return p.id !== portId && p.demands.indexOf(g) >= 0; });
      if (!dests.length) dests = W.PORTS.filter(function (p) { return p.id !== portId; });
      const d = dests[Math.floor(rand() * dests.length)];
      gid = g; to = d;
      const dup = board.some(function (o) { return o.good === g && o.to === d.id; })
        || c.active.some(function (a) { return a.from === portId && a.good === g && a.to === d.id; });
      if (!dup) break;
    }
    const good = W.Goods.byId[gid];
    const target = CFG.MIN_VALUE + rand() * (CFG.MAX_VALUE - CFG.MIN_VALUE);
    const qty = Math.max(3, Math.round(target / good.base));
    const dist = W.dist(port.x, port.y, to.x, to.y);
    const reward = Math.round(qty * good.base * CFG.PAY + dist * CFG.DIST_PAY + 25);
    const days = 5 + Math.ceil(dist / 650);
    return {
      id: c.nextId++, from: portId, to: to.id, good: gid, qty: qty, reward: reward,
      days: days, madeDay: Math.floor(st.day), deadline: null
    };
  };

  C.ensureOffers = function (st) {
    const c = st.contracts;
    if (!c.offers) c.offers = {};
    W.PORTS.forEach(function (p) {
      if (!Array.isArray(c.offers[p.id])) c.offers[p.id] = [];
      while (c.offers[p.id].length < CFG.OFFERS) c.offers[p.id].push(C.genOffer(st, p.id));
    });
  };

  C.offersAt = function (st, portId) {
    C.ensureOffers(st);
    return st.contracts.offers[portId] || [];
  };

  C.accept = function (st, portId, id) {
    const c = st.contracts;
    if (!portId) portId = st.docked;
    if (c.active.length >= CFG.MAX_ACTIVE) {
      return { ok: false, msg: 'You already carry ' + CFG.MAX_ACTIVE + ' contracts. Finish one first.' };
    }
    const list = c.offers[portId] || [];
    id = +id;
    let idx = -1;
    for (let i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
    if (idx < 0) return { ok: false, msg: 'That contract is no longer on the tavern board.' };
    const offer = list.splice(idx, 1)[0];
    offer.deadline = Math.floor(st.day) + offer.days;
    c.active.push(offer);
    list.push(C.genOffer(st, portId));
    return { ok: true, contract: offer };
  };

  C.daysLeft = function (st, c) { return Math.max(0, Math.ceil(c.deadline - st.day)); };

  C.deliverable = function (st, c, portId) {
    if (!c || c.to !== portId) return false;
    if (st.day >= c.deadline) return false;
    if ((st.ship.cargo[c.good] || 0) < c.qty) return false;
    if (c.characterQuest) {
      const carried = Math.max(0, Math.floor(+c.carried || 0));
      if (carried < c.qty) return false;
    }
    return true;
  };

  C.readyAt = function (st, portId) {
    return st.contracts.active.filter(function (c) { return C.deliverable(st, c, portId); });
  };

  C.deliver = function (st, id) {
    const c = st.contracts;
    const portId = st.docked;
    id = +id;
    let idx = -1;
    for (let i = 0; i < c.active.length; i++) if (c.active[i].id === id) { idx = i; break; }
    if (idx < 0) return { ok: false, msg: 'That contract is not in your log.' };
    const ct = c.active[idx];
    const to = W.Ports.byId[ct.to], good = W.Goods.byId[ct.good];
    if (ct.to !== portId) return { ok: false, msg: 'Take this cargo to ' + to.name + ' first.' };
    if (st.day >= ct.deadline) return { ok: false, msg: 'That contract has run out of time.' };
    const have = st.ship.cargo[ct.good] || 0;
    if (ct.characterQuest) {
      const carried = Math.max(0, Math.floor(+ct.carried || 0));
      if (carried < ct.qty) {
        const giverName = (W.Ports.byId[ct.giverPort] ? W.Ports.byId[ct.giverPort].name : 'the giver port');
        return { ok: false, msg: 'You still need ' + (ct.qty - carried) + ' ' + good.name + ' bought at ' + giverName + ' for this errand.' };
      }
    }
    if (have < ct.qty) return { ok: false, msg: 'You still need ' + (ct.qty - have) + ' ' + good.name + ' for this contract.' };
    const left = have - ct.qty;
    if (left > 0) st.ship.cargo[ct.good] = left;
    else { delete st.ship.cargo[ct.good]; W.Ship.recordSell(st.ship, ct.good, 0); }
    st.ship.gold += ct.reward;
    c.active.splice(idx, 1);
    c.done = (c.done || 0) + 1;
    return {
      ok: true, contract: ct, reward: ct.reward,
      msg: 'Contract complete! Delivered ' + ct.qty + ' ' + good.name + ' to ' + to.name + ' and earned ' + W.fmt(ct.reward) + ' gold.'
    };
  };

  /* Called once per game day: drop expired jobs and refresh stale offers */
  C.tickDay = function (st) {
    const c = st.contracts;
    const expired = [];
    c.active = c.active.filter(function (ct) {
      if (st.day >= ct.deadline) { expired.push(ct); return false; }
      return true;
    });
    W.PORTS.forEach(function (p) {
      const list = c.offers[p.id] || [];
      for (let i = 0; i < list.length; i++) {
        if (st.day - list[i].madeDay > CFG.OFFER_DAYS) list[i] = C.genOffer(st, p.id);
      }
    });
    return expired;
  };

  /* ---------- save helpers ---------- */
  function clean(n, fromPort) {
    if (!n || typeof n !== 'object') return null;
    if (!W.Goods.byId[n.good] || !W.Ports.byId[n.to]) return null;
    if (n.to === fromPort) return null;
    const qty = Math.floor(+n.qty || 0), reward = Math.floor(+n.reward || 0);
    if (!isFinite(qty) || !isFinite(reward) || qty <= 0 || reward <= 0) return null;
    return {
      id: Math.max(1, Math.floor(+n.id || 0)) || 0,
      from: fromPort || (W.Ports.byId[n.from] ? n.from : 'port_royal'),
      to: n.to, good: n.good, qty: qty, reward: reward,
      days: Math.max(1, Math.min(30, Math.floor(+n.days || 6))),
      madeDay: Math.max(0, Math.floor(+n.madeDay || 0)), deadline: null,
      characterQuest: !!n.characterQuest,
      giverPort: (n.giverPort && W.Ports.byId[n.giverPort]) ? n.giverPort : null,
      questIndex: isFinite(n.questIndex) ? Math.max(0, Math.floor(+n.questIndex)) : 0,
      carried: Math.max(0, Math.floor(+n.carried || 0))
    };
  }

  C.load = function (st, raw) {
    const c = st.contracts;
    if (raw && typeof raw === 'object') {
      c.done = Math.max(0, Math.floor(+raw.done || 0));
      c.nextId = Math.max(1, Math.floor(+raw.nextId || 1));
      c.active = [];
      let maxId = 0;
      if (Array.isArray(raw.active)) {
        raw.active.slice(0, CFG.MAX_ACTIVE).forEach(function (n) {
          const ct = clean(n, n && W.Ports.byId[n.from] ? n.from : null);
          if (ct && isFinite(n.deadline)) {
            ct.deadline = +n.deadline;
            c.active.push(ct);
            if (ct.id > maxId) maxId = ct.id;
          }
        });
      }
      c.nextId = Math.max(c.nextId, maxId + 1);
      c.offers = {};
      W.PORTS.forEach(function (p) {
        const src = raw.offers && raw.offers[p.id];
        c.offers[p.id] = [];
        if (Array.isArray(src)) {
          src.slice(0, CFG.OFFERS).forEach(function (n) {
            const ct = clean(n, p.id);
            if (!ct) return;
            ct.id = c.nextId++;
            ct.deadline = null;
            ct.madeDay = Math.max(0, Math.floor(+n.madeDay || 0));
            c.offers[p.id].push(ct);
          });
        }
      });
    }
    C.ensureOffers(st);
  };

  W.Contracts = C;
})();
