/* Windward · town charters: towns pay the player to keep them supplied */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = {};

  function portById(id) { return (W.Ports && W.Ports.byId) ? W.Ports.byId[id] : null; }
  function goodById(id) { return (W.Goods && W.Goods.byId) ? W.Goods.byId[id] : null; }
  function sizeOf(portId) {
    const p = portById(portId);
    return p ? p.size : 'small';
  }

  const TIER = {
    small:  { qtyMin: 30, qtyMax: 60,  days: 10, bonus: 50,  rep: 2, goods: 1 },
    mid:    { qtyMin: 70, qtyMax: 130, days: 14, bonus: 100, rep: 3, goods: 2 },
    major:  { qtyMin: 110, qtyMax: 200, days: 18, bonus: 150, rep: 4, goods: 2 }
  };

  function pick(arr) { if (!arr || !arr.length) return null; return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { if (typeof W.fmt === 'function') return W.fmt(n); return String(Math.round(n)); }
  function toast(msg, kind, ms) { if (W.UI && typeof W.UI.toast === 'function') W.UI.toast(msg, kind, ms); }
  function sound(name) { try { if (W.Audio && typeof W.Audio.play === 'function') W.Audio.play(name); } catch (e) {} }
  function currentState() { const G = W.game; return G && G.state && G.state.ship ? G.state : null; }
  function activeState() { const G = W.game; if (!G || !G.state || !G.state.ship || G.mode === 'title') return null; return G.state; }

  function freshState() {
    return { v: 1, nextId: 1, reputation: {}, offers: [], active: [], completedCounts: {}, log: [], discounts: {} };
  }

  function ensureState(st) {
    if (!st) return;
    if (!st.charters || typeof st.charters !== 'object') st.charters = freshState();
    const c = st.charters;
    if (!isFinite(c.nextId)) c.nextId = 1;
    if (!c.reputation || typeof c.reputation !== 'object') c.reputation = {};
    if (!Array.isArray(c.offers)) c.offers = [];
    if (!Array.isArray(c.active)) c.active = [];
    if (!c.completedCounts || typeof c.completedCounts !== 'object') c.completedCounts = {};
    if (!Array.isArray(c.log)) c.log = [];
    if (!c.discounts || typeof c.discounts !== 'object') c.discounts = {};
    if (!W.PORTS) return;
    W.PORTS.forEach(function (p) {
      if (c.reputation[p.id] === undefined) c.reputation[p.id] = 0;
    });
  }

  function rep(st, portId) {
    ensureState(st);
    if (st.charters.reputation[portId] === undefined) st.charters.reputation[portId] = 0;
    return st.charters.reputation[portId];
  }

  function logLine(st, text) {
    ensureState(st);
    st.charters.log.unshift({ day: st && isFinite(st.day) ? Math.floor(st.day) : 0, text: String(text).slice(0, 220) });
    if (st.charters.log.length > 12) st.charters.log.length = 12;
  }

  function tierFor(portId) {
    const s = sizeOf(portId);
    return TIER[s] || TIER.small;
  }

  function genGoods(port, tier) {
    const demands = (port && Array.isArray(port.demands)) ? port.demands.slice() : [];
    const pool = demands.length ? demands : (W.GOODS || []).map(function (g) { return g.id; });
    const n = Math.min(tier.goods, pool.length);
    const out = [];
    const used = {};
    for (let i = 0; i < n; i++) {
      let gid = null;
      for (let t = 0; t < 8; t++) {
        const cand = pick(pool);
        if (cand && !used[cand]) { gid = cand; break; }
      }
      if (!gid) break;
      used[gid] = true;
      const good = goodById(gid);
      const baseQty = tier.qtyMin + Math.floor(Math.random() * (tier.qtyMax - tier.qtyMin + 1));
      const qty = n > 1 ? Math.max(10, Math.round(baseQty / n)) : baseQty;
      out.push({ goodId: gid, qty: qty });
    }
    return out;
  }

  function rewardFor(goods, tier, standing) {
    let gold = 0;
    goods.forEach(function (g) {
      const good = goodById(g.goodId);
      const base = good ? good.base : 20;
      gold += Math.round(g.qty * base * (standing ? 0.55 : 0.5));
    });
    gold += tier.bonus;
    if (standing) gold = Math.round(gold * 1.25);
    const r = standing ? 5 : tier.rep;
    return { gold: gold, rep: r };
  }

  function hasActive(portId, goodId) {
    const st = currentState();
    if (!st) return false;
    ensureState(st);
    return st.charters.active.some(function (ch) {
      if (ch.portId !== portId) return false;
      return ch.goods.some(function (g) { return g.goodId === goodId; });
    });
  }

  function offerExists(portId, goodIds) {
    const st = currentState();
    if (!st) return false;
    ensureState(st);
    return st.charters.offers.some(function (o) {
      if (o.portId !== portId) return false;
      return o.goods.some(function (g) { return goodIds.indexOf(g.goodId) >= 0; });
    });
  }

  function genOffer(st, port, standing) {
    const tier = tierFor(port.id);
    const goods = genGoods(port, tier);
    if (!goods.length) return null;
    const goodIds = goods.map(function (g) { return g.goodId; });
    if (offerExists(port.id, goodIds)) return null;
    const rw = rewardFor(goods, tier, standing);
    const days = standing ? Math.round(tier.days * 1.5) : tier.days;
    const id = st.charters.nextId++;
    const offer = {
      id: id, portId: port.id, standing: !!standing,
      goods: goods.map(function (g) { return { goodId: g.goodId, qty: g.qty }; }),
      days: days, rewardGold: rw.gold, rewardRep: rw.rep,
      createdDay: Math.floor(st.day)
    };
    return offer;
  }

  function generateOffers(st) {
    if (!st || !W.PORTS) return;
    ensureState(st);
    const c = st.charters;
    W.PORTS.forEach(function (port) {
      const activeHere = c.active.filter(function (ch) { return ch.portId === port.id; }).length;
      if (activeHere >= 2) return;
      const offersHere = c.offers.filter(function (o) { return o.portId === port.id; }).length;
      if (offersHere >= 1) return;
      const completed = c.completedCounts[port.id] || 0;
      const standing = completed >= 3;
      const offer = genOffer(st, port, standing);
      if (offer) c.offers.push(offer);
    });
  }

  function accept(st, offerId) {
    if (!st) st = activeState();
    if (!st) return { ok: false, msg: 'Not in a voyage.' };
    ensureState(st);
    offerId = +offerId;
    let idx = -1;
    for (let i = 0; i < st.charters.offers.length; i++) {
      if (st.charters.offers[i].id === offerId) { idx = i; break; }
    }
    if (idx < 0) return { ok: false, msg: 'Offer not found.' };
    const off = st.charters.offers[idx];
    const goodIds = off.goods.map(function (g) { return g.goodId; });
    // no duplicate same town+good active
    for (let i = 0; i < st.charters.active.length; i++) {
      const ch = st.charters.active[i];
      if (ch.portId !== off.portId) continue;
      if (ch.goods.some(function (g) { return goodIds.indexOf(g.goodId) >= 0; })) {
        return { ok: false, msg: 'A charter for that good is already active.' };
      }
    }
    const charter = {
      id: off.id, portId: off.portId, standing: !!off.standing,
      goods: off.goods.map(function (g) { return { goodId: g.goodId, target: g.qty, delivered: 0 }; }),
      deadlineDay: Math.floor(st.day) + off.days,
      rewardGold: off.rewardGold, rewardRep: off.rewardRep,
      acceptedDay: Math.floor(st.day)
    };
    st.charters.active.push(charter);
    st.charters.offers.splice(idx, 1);
    const port = portById(off.portId);
    logLine(st, 'Accepted charter in ' + (port ? port.name : 'port') + ': ' + off.goods.map(function (g) { const gd = goodById(g.goodId); return g.qty + ' ' + (gd ? gd.name : g.goodId); }).join(' + ') + '.');
    generateOffers(st);
    sound('buy');
    toast('Charter accepted. Deliver to ' + (port ? port.name : 'the port') + '.', 'ok', 3200);
    return { ok: true, msg: 'Charter accepted.' };
  }

  function cancel(st, charterId) {
    if (!st) st = activeState();
    if (!st) return { ok: false, msg: 'Not in a voyage.' };
    ensureState(st);
    charterId = +charterId;
    let idx = -1;
    for (let i = 0; i < st.charters.active.length; i++) {
      if (st.charters.active[i].id === charterId) { idx = i; break; }
    }
    if (idx < 0) return { ok: false, msg: 'Charter not found.' };
    const ch = st.charters.active.splice(idx, 1)[0];
    const port = portById(ch.portId);
    st.charters.reputation[ch.portId] = (st.charters.reputation[ch.portId] || 0) - 1;
    logLine(st, 'Cancelled charter in ' + (port ? port.name : 'port') + '. Reputation -1.');
    generateOffers(st);
    sound('click');
    toast('Charter cancelled. Reputation -1.', 'warn', 2600);
    return { ok: true, msg: 'Charter cancelled.' };
  }

  function isComplete(ch) {
    return ch.goods.every(function (g) { return (g.delivered || 0) >= g.target; });
  }

  function complete(st, ch) {
    if (!st || !ch) return;
    ensureState(st);
    const idx = st.charters.active.indexOf(ch);
    if (idx >= 0) st.charters.active.splice(idx, 1);
    const port = portById(ch.portId);
    st.ship.gold += ch.rewardGold;
    if (W.Company && typeof W.Company.recordCharter === 'function') W.Company.recordCharter(st, ch.rewardGold, 'Charter complete in ' + (port ? port.name : 'port') + ': +' + fmt(ch.rewardGold) + ' gold.');
    st.charters.reputation[ch.portId] = (st.charters.reputation[ch.portId] || 0) + ch.rewardRep;
    if (W.Factions && typeof W.Factions.addRep === 'function') {
      const fid = W.Factions.portFaction(ch.portId);
      if (fid) W.Factions.addRep(st, fid, ch.rewardRep || 2, 'charter', true);
    }
    st.charters.completedCounts[ch.portId] = (st.charters.completedCounts[ch.portId] || 0) + 1;
    logLine(st, 'Charter complete in ' + (port ? port.name : 'port') + ': +' + fmt(ch.rewardGold) + ' gold, +' + ch.rewardRep + ' rep.');
    toast('Charter complete: +' + fmt(ch.rewardGold) + ' gold, +' + ch.rewardRep + ' reputation.', 'ok', 4200);
    sound('sell');
    // bonus roll
    if (Math.random() < 0.25) {
      const goods = W.GOODS || [];
      const g = goods.length ? goods[Math.floor(Math.random() * goods.length)] : null;
      if (g) {
        const cap = st.ship.cap || W.CARGO_CAP || 80;
        const used = Object.keys(st.ship.cargo || {}).reduce(function (a, k) { return a + (st.ship.cargo[k] || 0); }, 0);
        const free = Math.max(0, cap - used);
        if (free >= 1) {
          const qty = Math.min(free, 1 + Math.floor(Math.random() * 3));
          if (!st.ship.cargo) st.ship.cargo = {};
          st.ship.cargo[g.id] = (st.ship.cargo[g.id] || 0) + qty;
          logLine(st, 'Bonus cargo: ' + qty + ' ' + g.name + '.');
          toast('Bonus cargo: ' + qty + ' ' + g.name + '.', 'ok', 2600);
        } else {
          st.ship.gold += 40;
          logLine(st, 'Bonus: +40 gold (hold full).');
        }
      }
    } else if (Math.random() < 0.2) {
      st.charters.discounts[ch.portId] = { untilDay: (st.day || 0) + 7, mult: 0.95 };
      logLine(st, 'Discount granted in ' + (port ? port.name : 'port') + ' for 7 days.');
      toast('Discount granted at ' + (port ? port.name : 'port') + ' for 7 days.', 'ok', 2600);
    }
    // standing renewal
    if (ch.standing) {
      const tier = tierFor(ch.portId);
      const newCh = {
        id: st.charters.nextId++, portId: ch.portId, standing: true,
        goods: ch.goods.map(function (g) { return { goodId: g.goodId, target: g.target, delivered: 0 }; }),
        deadlineDay: Math.floor(st.day) + Math.round(tier.days * 1.5),
        rewardGold: ch.rewardGold, rewardRep: ch.rewardRep,
        acceptedDay: Math.floor(st.day)
      };
      st.charters.active.push(newCh);
      logLine(st, 'Standing charter renewed in ' + (port ? port.name : 'port') + '.');
      toast('Standing charter renewed.', 'ok', 2600);
    }
    generateOffers(st);
  }

  function onSell(st, portId, goodId, qty) {
    if (!st || !portId || !goodId || !qty || qty <= 0) return;
    ensureState(st);
    let changed = false;
    st.charters.active.forEach(function (ch) {
      if (ch.portId !== portId) return;
      ch.goods.forEach(function (g) {
        if (g.goodId !== goodId) return;
        if ((g.delivered || 0) >= g.target) return;
        const rem = g.target - (g.delivered || 0);
        const add = Math.min(rem, qty);
        if (add > 0) { g.delivered = (g.delivered || 0) + add; changed = true; }
      });
    });
    if (!changed) return;
    // complete any finished
    const done = st.charters.active.filter(isComplete).slice();
    done.forEach(function (ch) { complete(st, ch); });
  }

  function failExpired(st) {
    if (!st) return;
    ensureState(st);
    const day = st.day || 0;
    let changed = false;
    for (let i = st.charters.active.length - 1; i >= 0; i--) {
      const ch = st.charters.active[i];
      if (ch.deadlineDay == null || day < ch.deadlineDay) continue;
      if (isComplete(ch)) continue;
      st.charters.active.splice(i, 1);
      const port = portById(ch.portId);
      st.charters.reputation[ch.portId] = (st.charters.reputation[ch.portId] || 0) - 2;
      logLine(st, 'Charter failed in ' + (port ? port.name : 'port') + ': short of target. Reputation -2.');
      toast('Charter failed in ' + (port ? port.name : 'port') + '. Reputation -2.', 'warn', 4000);
      changed = true;
    }
    if (changed) generateOffers(st);
  }

  function update(st, dt) {
    if (!st) st = currentState();
    if (!st) return;
    ensureState(st);
    generateOffers(st);
    failExpired(st);
  }

  function buyMult(st, portId) {
    ensureState(st);
    const d = st.charters.discounts[portId];
    if (!d) return 1;
    if ((st.day || 0) >= (d.untilDay || 0)) {
      delete st.charters.discounts[portId];
      return 1;
    }
    return d.mult || 1;
  }

  function saveCharters(st) {
    if (!st) return null;
    ensureState(st);
    return JSON.parse(JSON.stringify(st.charters));
  }

  function loadCharters(st, raw) {
    if (!st) return;
    ensureState(st);
    if (!raw || typeof raw !== 'object') return;
    const c = st.charters;
    if (isFinite(raw.nextId)) c.nextId = Math.max(1, Math.floor(raw.nextId));
    if (raw.reputation && typeof raw.reputation === 'object') {
      for (const k in raw.reputation) {
        if (portById(k)) c.reputation[k] = +raw.reputation[k] || 0;
      }
    }
    c.offers = [];
    if (Array.isArray(raw.offers)) {
      raw.offers.forEach(function (o) {
        if (!o || typeof o !== 'object') return;
        if (!portById(o.portId)) return;
        const goods = [];
        if (Array.isArray(o.goods)) {
          o.goods.forEach(function (g) {
            const gd = goodById(g && g.goodId);
            if (!gd) return;
            goods.push({ goodId: g.goodId, qty: Math.max(1, Math.floor(+g.qty || 1)) });
          });
        }
        if (!goods.length) return;
        c.offers.push({
          id: Math.max(1, Math.floor(+o.id || c.nextId++)),
          portId: o.portId,
          standing: !!o.standing,
          goods: goods,
          days: Math.max(1, Math.floor(+o.days || 10)),
          rewardGold: Math.max(0, Math.floor(+o.rewardGold || 0)),
          rewardRep: Math.max(0, Math.floor(+o.rewardRep || 0)),
          createdDay: Math.max(0, Math.floor(+o.createdDay || 0))
        });
      });
    }
    c.active = [];
    if (Array.isArray(raw.active)) {
      raw.active.forEach(function (ch) {
        if (!ch || typeof ch !== 'object') return;
        if (!portById(ch.portId)) return;
        const goods = [];
        if (Array.isArray(ch.goods)) {
          ch.goods.forEach(function (g) {
            const gd = goodById(g && g.goodId);
            if (!gd) return;
            goods.push({ goodId: g.goodId, target: Math.max(1, Math.floor(+g.target || 1)), delivered: Math.max(0, Math.floor(+g.delivered || 0)) });
          });
        }
        if (!goods.length) return;
        const id = Math.max(1, Math.floor(+ch.id || c.nextId++));
        c.active.push({
          id: id, portId: ch.portId, standing: !!ch.standing, goods: goods,
          deadlineDay: isFinite(ch.deadlineDay) ? +ch.deadlineDay : (Math.floor(st.day) + 10),
          rewardGold: Math.max(0, Math.floor(+ch.rewardGold || 0)),
          rewardRep: Math.max(0, Math.floor(+ch.rewardRep || 0)),
          acceptedDay: Math.max(0, Math.floor(+ch.acceptedDay || 0))
        });
      });
    }
    if (raw.completedCounts && typeof raw.completedCounts === 'object') {
      for (const k in raw.completedCounts) {
        if (portById(k)) c.completedCounts[k] = Math.max(0, Math.floor(+raw.completedCounts[k] || 0));
      }
    }
    c.log = [];
    if (Array.isArray(raw.log)) {
      raw.log.forEach(function (l) {
        if (!l || typeof l !== 'object') return;
        c.log.push({ day: Math.max(0, Math.floor(+l.day || 0)), text: String(l.text || '').slice(0, 220) });
      });
      if (c.log.length > 12) c.log.length = 12;
    }
    c.discounts = {};
    if (raw.discounts && typeof raw.discounts === 'object') {
      for (const k in raw.discounts) {
        if (!portById(k)) continue;
        const d = raw.discounts[k];
        if (!d || typeof d !== 'object') continue;
        c.discounts[k] = { untilDay: +d.untilDay || 0, mult: +d.mult || 1 };
      }
    }
    // nextId safety
    let maxId = 0;
    c.offers.forEach(function (o) { if (o.id > maxId) maxId = o.id; });
    c.active.forEach(function (ch) { if (ch.id > maxId) maxId = ch.id; });
    c.nextId = Math.max(c.nextId, maxId + 1);
  }

  // public API
  C.ensureState = ensureState;
  C.update = update;
  C.accept = function (id) { const st = activeState(); if (!st) return { ok: false, msg: 'Not in a voyage.' }; return accept(st, id); };
  C.cancel = function (id) { const st = activeState(); if (!st) return { ok: false, msg: 'Not in a voyage.' }; return cancel(st, id); };
  C.onSell = onSell;
  C.buyMult = buyMult;
  C.rep = function (portId) { const st = currentState(); if (!st) return 0; ensureState(st); return rep(st, portId); };
  C.data = function () { const st = currentState(); if (!st) return null; ensureState(st); return st.charters; };
  C.saveCharters = saveCharters;
  C.loadCharters = loadCharters;
  C.generateOffers = function (st) { if (!st) st = currentState(); if (st) generateOffers(st); };
  C.portName = function (id) { const p = portById(id); return p ? p.name : 'port'; };

  W.Charters = C;
})();
