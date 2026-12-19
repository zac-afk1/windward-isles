/* Windward · Bounty & Job Board
   Self-contained jobs system: pirate bounties, delivery rush jobs, charting jobs and trade jobs.
   Reads game state from W.game.state, wraps a few public functions lightly and polls once a second.
   Saves its own state in localStorage under its own key. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const KEY = 'windward.bounties.v1';
  const MAX_ACTIVE = 3;
  const OFFERS = 4;
  const OFFER_DAYS = 3;

  const TYPES = {
    bounty: { name: 'Bounty', cls: 'tag-bounty' },
    delivery: { name: 'Delivery', cls: 'tag-delivery' },
    explore: { name: 'Explore', cls: 'tag-explore' },
    trade: { name: 'Trade', cls: 'tag-trade' }
  };

  const B = { KEY: KEY, MAX_ACTIVE: MAX_ACTIVE };

  let D = freshData();
  let panel = null, bodyEl = null, btn = null, badge = null, portBtn = null, portBadge = null, repEl = null, slotsEl = null, doneEl = null;
  let lastStateRef = null, lastDocked = null, pendingNew = false, newClickState = null, newClickTimer = 0;
  let wePaused = false, lastSig = '', inited = false;

  function freshData() {
    return { v: 1, rep: 0, done: 0, nextId: 1, offerDay: 0, active: [], offers: [] };
  }

  function toast(msg, kind, ms) {
    if (W.UI && typeof W.UI.toast === 'function') W.UI.toast(msg, kind, ms);
  }
  function sound(name) {
    if (W.Audio && typeof W.Audio.play === 'function') W.Audio.play(name);
  }
  function fmt(n) {
    if (typeof W.fmt === 'function') return W.fmt(n);
    return String(Math.round(n));
  }
  function currentState() {
    const G = W.game;
    return G && G.state && G.state.ship ? G.state : null;
  }
  function activeState() {
    const G = W.game;
    if (!G || !G.state || !G.state.ship || G.mode === 'title') return null;
    return G.state;
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* ---------- offer generation ---------- */

  function baseOffer(ports, goods, day) {
    const type = pick(['bounty', 'delivery', 'explore', 'trade']);
    const id = D.nextId++;
    if (type === 'bounty') {
      const port = pick(ports);
      const goal = 2 + Math.floor(Math.random() * 2); /* 2 or 3 */
      const days = 12;
      return {
        id: id, type: 'bounty', madeDay: day,
        title: 'Sink ' + goal + ' pirate' + (goal > 1 ? 's' : '') + ' off ' + port.name,
        desc: 'Pirate ships prowl the waters near ' + port.name + '. Sink them in a sea battle or beat them off in a fight.',
        goal: goal, days: days,
        reward: 140 + goal * 105 + Math.floor(Math.random() * 45), rep: 2 + goal
      };
    }
    if (type === 'delivery') {
      const port = pick(ports);
      const gid = pick(port.demands && port.demands.length ? port.demands : goods.map(function (g) { return g.id; }));
      const good = W.Goods.byId[gid] || goods[0];
      const qty = Math.max(6, Math.min(30, Math.round((420 + Math.random() * 340) / good.base)));
      const days = 8 + Math.floor(Math.random() * 4);
      return {
        id: id, type: 'delivery', madeDay: day,
        title: 'Bring ' + qty + ' ' + good.name + ' to ' + port.name,
        desc: 'A rush order for ' + port.name + '. Carry ' + qty + ' ' + good.name + ' there and dock to deliver the goods.',
        good: good.id, qty: qty, goal: qty, portId: port.id, days: days,
        reward: Math.round(qty * good.base * 0.5 + 95 + Math.random() * 45), rep: 3
      };
    }
    if (type === 'explore') {
      const goal = 3 + Math.floor(Math.random() * 2); /* 3 or 4 */
      const days = 16;
      return {
        id: id, type: 'explore', madeDay: day,
        title: 'Chart ' + goal + ' new ports',
        desc: 'The Admiralty wants fresh charts. Dock at ' + goal + ' different ports. The port where you take this job does not count.',
        goal: goal, days: days,
        reward: 130 + goal * 80 + Math.floor(Math.random() * 35), rep: 4
      };
    }
    const good = pick(goods);
    const qty = Math.max(8, Math.min(50, Math.round((500 + Math.random() * 400) / good.base)));
    const days = 10 + Math.floor(Math.random() * 4);
    return {
      id: id, type: 'trade', madeDay: day,
      title: 'Sell ' + qty + ' ' + good.name + ' at ' + good.base + ' gold or more',
      desc: 'Find a buyer paying at least ' + good.base + ' gold each (the fair base price) and sell ' + qty + ' ' + good.name + ' before time runs out.',
      good: good.id, qty: qty, goal: qty, days: days,
      reward: Math.round(qty * good.base * 0.4 + 70 + Math.random() * 30), rep: 2
    };
  }

  function genOffer(day) {
    const ports = W.PORTS || [], goods = W.GOODS || [];
    if (!ports.length || !goods.length) return null;
    let job = null;
    for (let tries = 0; tries < 12; tries++) {
      job = baseOffer(ports, goods, day);
      if (!job) return null;
      const dup = D.offers.some(function (o) { return o.type === job.type && o.title === job.title; });
      if (!dup) return job;
    }
    return job;
  }

  function ensureOffers(st) {
    const day = st && isFinite(st.day) ? Math.floor(st.day) : 0;
    if (!Array.isArray(D.offers)) D.offers = [];
    if (!D.offerDay) D.offerDay = day;
    let added = false;
    while (D.offers.length < OFFERS) {
      const o = genOffer(day);
      if (!o) break;
      D.offers.push(o);
      added = true;
    }
    return added;
  }

  /* ---------- progress ---------- */

  function portName(id) {
    const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null;
    return p ? p.name : 'the port';
  }

  function progressOf(job, st) {
    const ship = st && st.ship ? st.ship : null;
    if (job.type === 'delivery') {
      const have = ship ? (ship.cargo[job.good] || 0) : 0;
      const at = !!(st && st.docked === job.portId);
      const done = at && have >= job.qty;
      let note = '';
      if (!done) {
        note = at
          ? 'You still need ' + (job.qty - Math.min(have, job.qty)) + ' more at ' + portName(job.portId) + '.'
          : 'Dock at ' + portName(job.portId) + ' with the goods.';
      }
      return { cur: Math.min(job.qty, have), goal: job.qty, done: done, note: note };
    }
    if (job.type === 'explore') {
      const n = job.seen ? job.seen.length : 0;
      return { cur: Math.min(job.goal, n), goal: job.goal, done: n >= job.goal, note: '' };
    }
    const p = job.progress || 0;
    return { cur: Math.min(job.goal, p), goal: job.goal, done: p >= job.goal, note: '' };
  }

  /* ---------- game events ---------- */

  function onPirateSunk(st) {
    st = st || activeState();
    if (!st) return;
    let changed = false;
    D.active.forEach(function (j) {
      if (j.type !== 'bounty') return;
      if (j.deadline != null && st.day >= j.deadline) return;
      if ((j.progress || 0) >= j.goal) return;
      j.progress = (j.progress || 0) + 1;
      changed = true;
    });
    if (!changed) return;
    saveD();
    updateBadge();
    autoRefreshPanel();
  }

  function onSell(st, goodId, qty, unitPrice) {
    if (!st || !qty || qty <= 0) return;
    const good = W.Goods && W.Goods.byId ? W.Goods.byId[goodId] : null;
    if (!good) return;
    let changed = false;
    D.active.forEach(function (j) {
      if (j.type !== 'trade' || j.good !== goodId) return;
      if (j.deadline != null && st.day >= j.deadline) return;
      if ((j.progress || 0) >= j.goal) return;
      if (unitPrice + 0.001 < good.base) return; /* only a fair price or better counts */
      j.progress = Math.min(j.goal, (j.progress || 0) + qty);
      changed = true;
    });
    if (!changed) return;
    saveD();
    updateBadge();
    autoRefreshPanel();
  }

  function onDock(portId, st) {
    if (!st) return;
    let changed = false, justDone = null;
    D.active.forEach(function (j) {
      if (j.type !== 'explore') return;
      if (j.deadline != null && st.day >= j.deadline) return;
      if (portId === j.fromPort) return; /* the port where the job was taken does not count */
      if (!j.seen) j.seen = [];
      if (j.seen.indexOf(portId) >= 0) return;
      j.seen.push(portId);
      changed = true;
      if (j.seen.length === j.goal) justDone = j;
    });
    if (!changed) return;
    saveD();
    updateBadge();
    autoRefreshPanel();
    if (justDone) toast('Charts done: ' + justDone.seen.length + ' / ' + justDone.goal + ' ports visited. Claim the reward in Jobs.', 'ok', 3200);
  }

  /* Light wraps of public game functions (no edits to other files) */
  function hookTrade() {
    const h = W.UI && W.UI.handlers;
    if (!h || typeof h.trade !== 'function' || h.trade._bountyWrapped) return;
    const orig = h.trade;
    const wrapped = function (goodId, action, unit) {
      const st = currentState();
      let before = null;
      if (st && action === 'sell') before = { qty: st.ship.cargo[goodId] || 0, gold: st.ship.gold };
      const res = orig.apply(this, arguments);
      if (before && st && st.ship) {
        const sold = before.qty - (st.ship.cargo[goodId] || 0);
        if (sold > 0) onSell(st, goodId, sold, (st.ship.gold - before.gold) / sold);
      }
      return res;
    };
    wrapped._bountyWrapped = true;
    h.trade = wrapped;
  }

  function hookPirates() {
    if (W.Battle && typeof W.Battle.fire === 'function' && !W.Battle.fire._bountyWrapped) {
      const orig = W.Battle.fire;
      const f = function (st) {
        const r = orig.apply(this, arguments);
        if (r && r.sunk) onPirateSunk(st || activeState());
        return r;
      };
      f._bountyWrapped = true;
      W.Battle.fire = f;
    }
    if (W.Pirates && typeof W.Pirates.fight === 'function' && !W.Pirates.fight._bountyWrapped) {
      const orig = W.Pirates.fight;
      const f = function (ship, p, rand) {
        const r = orig.apply(this, arguments);
        if (r && r.win) onPirateSunk(activeState());
        return r;
      };
      f._bountyWrapped = true;
      W.Pirates.fight = f;
    }
  }

  function ensureHooks() { hookTrade(); hookPirates(); }

  /* ---------- actions ---------- */

  function accept(id) {
    const st = activeState();
    if (!st) return false;
    id = +id;
    if (D.active.length >= MAX_ACTIVE) {
      toast('You can hold ' + MAX_ACTIVE + ' jobs at once. Finish or drop one first.', 'warn');
      sound('deny');
      return false;
    }
    let idx = -1;
    for (let i = 0; i < D.offers.length; i++) if (D.offers[i].id === id) { idx = i; break; }
    if (idx < 0) return false;
    const job = D.offers.splice(idx, 1)[0];
    job.deadline = Math.floor(st.day) + job.days;
    job.progress = 0;
    job.seen = [];
    job.fromPort = job.type === 'explore' ? (st.docked || null) : null;
    D.active.push(job);
    ensureOffers(st);
    saveD();
    sound('buy');
    toast('Job taken: ' + job.title + '. ' + job.days + ' days to finish.', 'ok', 3600);
    updateBadge();
    render();
    return true;
  }

  function drop(id) {
    id = +id;
    let idx = -1;
    for (let i = 0; i < D.active.length; i++) if (D.active[i].id === id) { idx = i; break; }
    if (idx < 0) return false;
    const job = D.active.splice(idx, 1)[0];
    saveD();
    sound('click');
    toast('Job dropped: ' + job.title + '.', 'warn', 2600);
    updateBadge();
    render();
    return true;
  }

  function claim(id) {
    const st = activeState();
    if (!st) return false;
    id = +id;
    let idx = -1;
    for (let i = 0; i < D.active.length; i++) if (D.active[i].id === id) { idx = i; break; }
    if (idx < 0) return false;
    const job = D.active[idx];
    const p = progressOf(job, st);
    if (!p.done) {
      toast('That job is not finished yet.', 'warn');
      sound('deny');
      return false;
    }
    if (job.type === 'delivery') {
      const left = (st.ship.cargo[job.good] || 0) - job.qty;
      if (left > 0) st.ship.cargo[job.good] = left;
      else {
        delete st.ship.cargo[job.good];
        if (W.Ship && typeof W.Ship.recordSell === 'function') W.Ship.recordSell(st.ship, job.good, 0);
      }
    }
    st.ship.gold += job.reward;
    D.rep = (D.rep || 0) + job.rep;
    D.done = (D.done || 0) + 1;
    D.active.splice(idx, 1);
    ensureOffers(st);
    saveD();
    if (W.Save && typeof W.Save.save === 'function') { try { W.Save.save(st); } catch (e) {} }
    if (W.UI && typeof W.UI.refreshMarket === 'function' && st.docked) { try { W.UI.refreshMarket(st); } catch (e) {} }
    sound('sell');
    toast('Job complete: ' + job.title + '. +' + fmt(job.reward) + ' gold, +' + job.rep + ' reputation.', 'ok', 4200);
    updateBadge();
    render();
    return true;
  }

  /* ---------- panel ---------- */

  function otherOverlayOpen() {
    const list = document.querySelectorAll('.overlay');
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (el.id === 'bounty-screen' || el.id === 'market-screen') continue;
      if (!el.classList.contains('hidden')) return true;
    }
    return false;
  }

  function open() {
    const G = W.game;
    if (!G || !G.state || !panel) return false;
    if (G.mode !== 'sailing' && G.mode !== 'market') return false;
    if (G.encounter || G.battle) return false;
    if (otherOverlayOpen()) return false;
    if (G.mode === 'sailing' && !G.paused) { G.paused = true; wePaused = true; } else wePaused = false;
    ensureOffers(G.state);
    panel.classList.remove('hidden');
    lastSig = '';
    render();
    sound('click');
    return true;
  }

  function close() {
    if (!panel || panel.classList.contains('hidden')) return false;
    panel.classList.add('hidden');
    const G = W.game;
    if (wePaused && G && G.mode === 'sailing') G.paused = false;
    wePaused = false;
    sound('click');
    return true;
  }

  function daysLeft(job, st) {
    if (!st || job.deadline == null) return job.days + ' days';
    const d = Math.max(0, Math.ceil(job.deadline - st.day));
    return d <= 1 ? 'Last day' : d + ' days left';
  }

  function cardHtml(job, st, isOffer) {
    const t = TYPES[job.type] || TYPES.trade;
    const p = isOffer ? { cur: 0, goal: job.goal, done: false, note: '' } : progressOf(job, st);
    const pct = Math.max(0, Math.min(100, Math.round(p.cur / Math.max(1, p.goal) * 100)));
    const soon = !isOffer && st && job.deadline != null && (job.deadline - st.day) <= 2;
    let h = '<div class="job-card ' + (isOffer ? 'offer' : 'active') + (p.done ? ' done' : '') + (soon ? ' soon' : '') + '" data-id="' + job.id + '">'
      + '<div class="job-head"><span class="job-tag ' + t.cls + '">' + t.name + '</span>'
      + '<b class="job-days">' + (isOffer ? job.days + ' days' : daysLeft(job, st)) + '</b></div>'
      + '<h3>' + job.title + '</h3>'
      + '<p>' + job.desc + '</p>';
    if (isOffer) {
      h += '<div class="job-meta"><span>Time <b>' + job.days + ' days</b></span>'
        + '<span>Reward <b>' + fmt(job.reward) + ' gold</b></span>'
        + '<span class="job-rep">Reputation <b>+' + job.rep + '</b></span></div>';
    } else {
      h += '<div class="job-bar"><i style="width:' + pct + '%"></i></div>'
        + '<div class="job-meta"><span>Progress <b>' + p.cur + ' / ' + p.goal + '</b></span>'
        + (p.note ? '<span class="job-note">' + p.note + '</span>' : '')
        + '<span>Reward <b>' + fmt(job.reward) + ' gold</b> <span class="job-rep">+' + job.rep + ' rep</span></span></div>';
    }
    h += '<div class="job-btns">';
    if (isOffer) {
      const full = D.active.length >= MAX_ACTIVE;
      h += '<button class="btn small primary" data-b="accept" data-id="' + job.id + '"' + (full ? ' disabled' : '') + '>Accept job</button>';
    } else {
      h += '<button class="btn small primary bounty-claim" data-b="claim" data-id="' + job.id + '"' + (p.done ? '' : ' disabled') + '>'
        + (p.done ? 'Claim reward' : 'Not finished') + '</button>'
        + '<button class="btn small ghost" data-b="drop" data-id="' + job.id + '">Drop</button>';
    }
    h += '</div></div>';
    return h;
  }

  function signature() {
    const G = W.game, st = G && G.state;
    let sig = [D.rep, D.done, D.active.length, D.offers.length, st ? Math.floor(st.day) : 0, (st && st.docked) || ''].join('|');
    D.active.forEach(function (j) {
      const p = progressOf(j, st);
      sig += '|' + j.id + ':' + p.cur + ':' + (p.done ? 1 : 0) + ':' + (st && j.deadline != null ? Math.ceil(j.deadline - st.day) : '');
    });
    D.offers.forEach(function (j) { sig += '|o' + j.id; });
    return sig;
  }

  function render() {
    if (!panel || panel.classList.contains('hidden') || !bodyEl) return;
    const G = W.game, st = G && G.state;
    ensureOffers(st);
    if (repEl) repEl.textContent = String(D.rep || 0);
    if (slotsEl) slotsEl.textContent = D.active.length + ' / ' + MAX_ACTIVE;
    if (doneEl) doneEl.textContent = String(D.done || 0);
    let h = '<h3 class="bounty-h">Your jobs</h3>';
    if (!D.active.length) {
      h += '<p class="bounty-empty">No jobs yet. Take up to ' + MAX_ACTIVE + ' from the board below. Finish them for gold and reputation.</p>';
    } else {
      h += D.active.map(function (j) { return cardHtml(j, st, false); }).join('');
    }
    h += '<h3 class="bounty-h">Offers</h3>';
    if (!D.offers.length) h += '<p class="bounty-empty">No offers right now. Come back in a moment.</p>';
    else h += D.offers.map(function (j) { return cardHtml(j, st, true); }).join('');
    h += '<p class="bounty-empty">Offers change every few days. New jobs appear as soon as you take or finish one.</p>';
    const sc = bodyEl.scrollTop;
    bodyEl.innerHTML = h;
    bodyEl.scrollTop = sc;
    lastSig = signature();
  }

  function autoRefreshPanel() {
    if (!panel || panel.classList.contains('hidden')) return;
    if (signature() !== lastSig) render();
  }

  function updateBadge() {
    if (!btn) return;
    const st = activeState() || currentState();
    let ready = 0;
    D.active.forEach(function (j) { if (progressOf(j, st).done) ready++; });
    [badge, portBadge].forEach(function (el) {
      if (!el) return;
      if (ready > 0) { el.textContent = String(ready); el.classList.remove('hidden'); }
      else el.classList.add('hidden');
    });
    btn.classList.toggle('ready', ready > 0);
    if (portBtn) { portBtn.classList.toggle('ready', ready > 0); portBtn.title = 'Bounty and job board'; }
    btn.setAttribute('aria-label', ready > 0
      ? 'Bounty and job board. ' + ready + ' job' + (ready > 1 ? 's' : '') + ' ready to claim.'
      : 'Bounty and job board');
  }

  function build() {
    const app = document.getElementById('app');
    if (!app) return;
    const hudBottom = document.getElementById('hud-bottom');
    if (hudBottom && !document.getElementById('btn-jobs')) {
      btn = document.createElement('button');
      btn.id = 'btn-jobs';
      btn.className = 'pill-btn jobs-btn';
      btn.title = 'Bounty and job board';
      btn.setAttribute('aria-label', 'Bounty and job board');
      btn.innerHTML = 'Jobs <span class="jobs-badge hidden" id="jobs-badge">0</span>';
      hudBottom.appendChild(btn);
      btn.addEventListener('click', function () {
        if (panel && !panel.classList.contains('hidden')) close(); else open();
      });
      badge = btn.querySelector('.jobs-badge');
    }
    /* docked in port: the market overlay covers the HUD, so add a Jobs button beside Set Sail too */
    const foot = document.querySelector('#market-screen .m-foot');
    if (foot && !document.getElementById('btn-jobs-port')) {
      portBtn = document.createElement('button');
      portBtn.id = 'btn-jobs-port';
      portBtn.className = 'btn ghost jobs-port-btn';
      portBtn.type = 'button';
      portBtn.title = 'Bounty and job board';
      portBtn.setAttribute('aria-label', 'Bounty and job board');
      portBtn.innerHTML = 'Jobs <span class="jobs-badge hidden" id="jobs-badge-port">0</span>';
      foot.insertBefore(portBtn, foot.firstChild);
      portBtn.addEventListener('click', function () {
        if (panel && !panel.classList.contains('hidden')) close(); else open();
      });
      portBadge = portBtn.querySelector('.jobs-badge');
    }
    if (!document.getElementById('bounty-screen')) {
      panel = document.createElement('div');
      panel.id = 'bounty-screen';
      panel.className = 'overlay hidden';
      panel.innerHTML = '<div class="panel dark bounty-panel" role="dialog" aria-modal="true" aria-labelledby="bounty-title">'
        + '<h2 id="bounty-title">Bounty &amp; Job Board</h2>'
        + '<div class="bounty-top">'
        + '<div class="bounty-stat"><span>Reputation</span><b id="bounty-rep">0</b></div>'
        + '<div class="bounty-stat"><span>Jobs taken</span><b id="bounty-slots">0 / ' + MAX_ACTIVE + '</b></div>'
        + '<div class="bounty-stat"><span>Jobs done</span><b id="bounty-done">0</b></div>'
        + '</div>'
        + '<div class="bounty-body" id="bounty-body"></div>'
        + '<button id="bounty-close" class="btn primary bounty-close" data-b="close">Close</button>'
        + '</div>';
      app.appendChild(panel);
      bodyEl = panel.querySelector('#bounty-body');
      repEl = panel.querySelector('#bounty-rep');
      slotsEl = panel.querySelector('#bounty-slots');
      doneEl = panel.querySelector('#bounty-done');
      panel.addEventListener('click', function (e) {
        const b = e.target && e.target.closest ? e.target.closest('button[data-b]') : null;
        if (!b || b.disabled) return;
        const act = b.getAttribute('data-b');
        const id = +b.getAttribute('data-id');
        if (act === 'close') close();
        else if (act === 'accept') accept(id);
        else if (act === 'claim') claim(id);
        else if (act === 'drop') drop(id);
      });
    }
  }

  /* ---------- storage ---------- */

  function saveD() {
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {}
  }

  function cleanJob(j, isOffer) {
    if (!j || typeof j !== 'object') return null;
    if (!TYPES[j.type]) return null;
    const title = typeof j.title === 'string' ? j.title.slice(0, 120) : '';
    if (!title) return null;
    const desc = typeof j.desc === 'string' ? j.desc.slice(0, 260) : '';
    const goal = Math.max(1, Math.min(999, Math.floor(+j.goal || 0)));
    const days = Math.max(1, Math.min(40, Math.floor(+j.days || 8)));
    const reward = Math.max(1, Math.floor(+j.reward || 0));
    const rep = Math.max(0, Math.floor(+j.rep || 0));
    const out = {
      id: Math.max(1, Math.floor(+j.id || 0)), type: j.type, title: title, desc: desc,
      goal: goal, days: days, reward: reward, rep: rep, madeDay: Math.max(0, Math.floor(+j.madeDay || 0))
    };
    if (j.type === 'delivery' || j.type === 'trade') {
      if (!W.Goods || !W.Goods.byId || !W.Goods.byId[j.good]) return null;
      out.good = j.good;
      out.qty = Math.max(1, Math.min(999, Math.floor(+j.qty || goal)));
      out.goal = out.qty;
    }
    if (j.type === 'delivery') {
      if (!W.Ports || !W.Ports.byId || !W.Ports.byId[j.portId]) return null;
      out.portId = j.portId;
    }
    if (isOffer) return out;
    if (!isFinite(j.deadline)) return null;
    out.deadline = +j.deadline;
    out.progress = Math.max(0, Math.floor(+j.progress || 0));
    out.seen = [];
    if (j.type === 'explore' && Array.isArray(j.seen)) {
      j.seen.forEach(function (pid) {
        if (W.Ports && W.Ports.byId && W.Ports.byId[pid] && out.seen.indexOf(pid) < 0) out.seen.push(pid);
      });
    }
    out.fromPort = (j.type === 'explore' && j.fromPort && W.Ports && W.Ports.byId && W.Ports.byId[j.fromPort]) ? j.fromPort : null;
    return out;
  }

  function loadD() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      const out = freshData();
      out.rep = Math.max(0, Math.floor(+d.rep || 0));
      out.done = Math.max(0, Math.floor(+d.done || 0));
      out.nextId = Math.max(1, Math.floor(+d.nextId || 1));
      out.offerDay = Math.max(0, Math.floor(+d.offerDay || 0));
      let maxId = 0;
      (Array.isArray(d.active) ? d.active : []).forEach(function (j) {
        const c = cleanJob(j, false);
        if (c && out.active.length < MAX_ACTIVE) { out.active.push(c); if (c.id > maxId) maxId = c.id; }
      });
      (Array.isArray(d.offers) ? d.offers : []).forEach(function (j) {
        const c = cleanJob(j, true);
        if (c && out.offers.length < OFFERS) { out.offers.push(c); if (c.id > maxId) maxId = c.id; }
      });
      out.nextId = Math.max(out.nextId, maxId + 1);
      D = out;
    } catch (e) {}
  }

  /* ---------- new game reset ---------- */

  function resetAll(st) {
    D = freshData();
    D.offerDay = st && isFinite(st.day) ? Math.floor(st.day) : 0;
    ensureOffers(st);
    saveD();
    lastSig = '';
    lastDocked = null;
    updateBadge();
    if (panel && !panel.classList.contains('hidden')) render();
  }

  function onDocClick(e) {
    const t = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!t) return;
    if (t.id === 'btn-new' || t.id === 'menu-new') {
      pendingNew = true;
      newClickState = W.game && W.game.state;
      clearTimeout(newClickTimer);
      newClickTimer = setTimeout(function () {
        if (W.game && W.game.state === newClickState) pendingNew = false;
      }, 2000);
    }
  }

  /* ---------- tick ---------- */

  function checkExpiry(st) {
    let changed = false;
    for (let i = D.active.length - 1; i >= 0; i--) {
      const j = D.active[i];
      if (j.deadline != null && st.day >= j.deadline) {
        D.active.splice(i, 1);
        changed = true;
        toast('Job expired: ' + j.title + '.', 'warn', 3200);
      }
    }
    if (changed) {
      ensureOffers(st);
      saveD();
      updateBadge();
      autoRefreshPanel();
    }
  }

  function checkOffers(st) {
    const day = Math.floor(st.day);
    if (!D.offers.length || D.offers.length < OFFERS) {
      if (ensureOffers(st)) saveD();
      return;
    }
    if (D.offerDay == null) D.offerDay = day;
    if (day - D.offerDay >= OFFER_DAYS) {
      D.offers = [];
      D.offerDay = day;
      ensureOffers(st);
      saveD();
      autoRefreshPanel();
    }
  }

  function tick() {
    ensureHooks();
    const G = W.game, st = G && G.state;
    if (!st) return;
    if (G.state !== lastStateRef) {
      if (pendingNew) { resetAll(st); pendingNew = false; }
      lastStateRef = G.state;
      lastDocked = null;
      updateBadge();
      autoRefreshPanel();
    }
    const playing = G.mode !== 'title' && !!st.ship;
    if (playing) {
      if (D.active.length) checkExpiry(st);
      checkOffers(st);
    }
    const docked = playing && st.docked ? st.docked : null;
    if (docked && docked !== lastDocked) {
      lastDocked = docked;
      onDock(docked, st);
    } else if (!docked) {
      lastDocked = null;
    }
    updateBadge();
    autoRefreshPanel();
  }

  /* ---------- init ---------- */

  function onKey(e) {
    if (!inited) return;
    const openNow = panel && !panel.classList.contains('hidden');
    if (e.key === 'Escape' && openNow) {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
      return;
    }
    if ((e.key === 'j' || e.key === 'J') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (openNow) { e.preventDefault(); close(); }
      else { open(); }
    }
  }

  function init() {
    if (inited) return;
    inited = true;
    build();
    loadD();
    if (!W.Save || typeof W.Save.has !== 'function' || !W.Save.has()) {
      D = freshData();
      saveD();
    }
    const st = activeState();
    ensureOffers(st || currentState());
    ensureHooks();
    lastStateRef = W.game ? W.game.state : null;
    updateBadge();
    render();
    setInterval(tick, 1000);
    document.addEventListener('click', onDocClick, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pagehide', saveD);
    document.addEventListener('visibilitychange', function () { if (document.hidden) saveD(); });
  }

  B.open = open;
  B.close = close;
  B.accept = accept;
  B.claim = claim;
  B.drop = drop;
  B.tick = tick;
  B.data = function () { return D; };
  B.notePirateSunk = function () { onPirateSunk(activeState()); };
  W.Bounties = B;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else setTimeout(init, 0);
})();
