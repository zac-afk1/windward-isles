/* Windward · world events: storms, festivals, harvests, shortages, pirate raids,
   treasure rumors and a royal convoy. Self-contained: reads window.W.game.state,
   wraps W.Econ.priceAt and W.Ship.update lightly, and saves in its own localStorage key. */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const WE = {};
  const KEY = 'windward.worldevents.v1';
  const MAX_ACTIVE = 3;
  const MAX_LOG = 36;

  const TYPES = ['storm', 'market_festival', 'harbour_festival', 'harvest', 'shortage', 'raid', 'treasure', 'convoy'];
  const WEIGHTS = [
    ['storm', 1.6], ['market_festival', 1.5], ['harbour_festival', 1.2], ['harvest', 1.8],
    ['shortage', 1.6], ['raid', 1.3], ['treasure', 1.4], ['convoy', 1.2]
  ];
  const FESTIVE = ['rum', 'wine', 'food', 'cloth', 'spices'];
  const CROPS = ['food', 'timber', 'sugar', 'mahogany', 'tobacco', 'coffee', 'cocoa', 'spices', 'indigo'];
  const LANES = [
    { name: 'Windward Passage', a: 'havana', b: 'port_au_prince' },
    { name: 'Mona Passage', a: 'santo_domingo', b: 'willemstad' },
    { name: 'Spanish Main', a: 'cartagena', b: 'port_royal' },
    { name: 'Leeward Run', a: 'bridgetown', b: 'willemstad' },
    { name: 'Bahama Channel', a: 'nassau', b: 'havana' }
  ];

  /* small inline icons for the HUD chips and the news log */
  const S = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">';
  const ICONS = {
    storm: S + '<path d="M6.5 15.5h10a4 4 0 0 0 .4-8 5.6 5.6 0 0 0-10.7 1.3A3.4 3.4 0 0 0 6.5 15.5z"/><path d="M12.5 13l-2 4h3l-1.6 4"/></svg>',
    market_festival: S + '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.2v9.6M14.8 9.4c-.6-1-1.7-1.4-2.8-1.4-1.5 0-2.6.8-2.6 2 0 2.6 5.4 1.3 5.4 4 0 1.2-1.2 2.1-2.8 2.1-1.2 0-2.4-.5-3-1.6"/></svg>',
    harbour_festival: S + '<path d="M4 6h16"/><path d="M5 6l2.6 4.6L10 6l2 4.6L14 6l2 4.6L18.6 6"/><path d="M12 11v8M8.5 19h7"/></svg>',
    harvest: S + '<path d="M5 19c1-6 5-10 12-12"/><path d="M8.5 15.5c2 0 3.5-1 4.2-2.8M11 12.6c2 .1 3.5-.8 4.4-2.5M14 9.6c1.8 0 3-.6 3.8-2"/></svg>',
    shortage: S + '<path d="M4 8.2L12 4l8 4.2v7.6L12 20l-8-4.2z"/><path d="M4 8.2l8 4.2 8-4.2M12 12.4V20"/><path d="M12 8.6v2.2"/><circle cx="12" cy="12.1" r=".2"/></svg>',
    raid: S + '<path d="M5 21V4"/><path d="M5 5h12l-2.6 3.6L17 12H5"/><circle cx="9.6" cy="8.4" r="1.5"/><path d="M9.6 9.9v1.4M8 6.9l1.6 1.7M11.2 6.9L9.6 8.6"/></svg>',
    treasure: S + '<circle cx="12" cy="12" r="8.4"/><path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/></svg>',
    convoy: S + '<path d="M4 16l2.4 4h11.2L20 16z"/><path d="M7 16V6h6l2.4 3.2H19"/><path d="M12 6V3.6"/></svg>'
  };
  const SHORT = {
    market_festival: 'Market festival',
    harbour_festival: 'Harbor festival',
    harvest: 'Good harvest',
    shortage: 'Shortage',
    raid: 'Pirate raid',
    treasure: 'Treasure rumor',
    convoy: 'Royal convoy',
    storm: 'Storm'
  };

  /* ---------- persistent event state (own localStorage key) ---------- */
  let store = { v: 1, seq: 0, nextIn: 1, events: [], log: [] };
  let lastState = null, lastMode = '', lastDayInt = -1, lastT = 0, lastHudT = 0;
  let panelOpen = false, unread = 0, lastChips = '', lastPanel = '', lastUnread = -1;
  let dom = null;
  let stormHurtT = 0, stormWarnT = 0;
  let pendingReset = false;   /* set by the wrapped New Voyage handlers */
  const escortT = {};
  const psPort = new WeakMap();

  function freshStore() { return { v: 1, seq: 0, nextIn: 1, events: [], log: [] }; }

  function validEvent(ev) {
    return !!ev && typeof ev === 'object' && TYPES.indexOf(ev.type) >= 0 &&
      typeof ev.id === 'string' && typeof ev.title === 'string' &&
      isFinite(ev.startDay) && isFinite(ev.endDay) && ev.endDay > ev.startDay;
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) { store = freshStore(); return; }
      const d = JSON.parse(raw);
      if (!d || d.v !== 1) { store = freshStore(); return; }
      store = {
        v: 1,
        seq: Math.max(0, Math.floor(+d.seq || 0)),
        nextIn: W.clamp(isFinite(d.nextIn) ? +d.nextIn : 1, 0, 6),
        events: Array.isArray(d.events) ? d.events.filter(validEvent).slice(0, MAX_ACTIVE) : [],
        log: Array.isArray(d.log) ? d.log.filter(function (l) { return l && typeof l.text === 'string' && typeof l.title === 'string'; }).slice(0, MAX_LOG) : []
      };
    } catch (e) { store = freshStore(); }
    lastChips = lastPanel = null; lastUnread = -1;
  }

  function saveStore() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        v: 1, seq: store.seq, nextIn: store.nextIn, events: store.events, log: store.log
      }));
    } catch (e) {}
  }

  function resetStore() {
    store = freshStore();
    stormHurtT = stormWarnT = 0;
    for (const k in escortT) delete escortT[k];
    unread = 0; lastChips = lastPanel = null; lastUnread = -1;
    saveStore();
  }

  /* Wrap the title/menu New Voyage and Continue handlers so we know which one ran.
     A new voyage resets world events; Continue keeps them from our own localStorage key. */
  function wrapHandlers() {
    const h = W.UI && W.UI.handlers;
    if (!h || h.__weWrapped) return;
    ['newGame', 'newFromMenu'].forEach(function (k) {
      if (typeof h[k] === 'function') {
        const orig = h[k];
        h[k] = function () { pendingReset = true; return orig.apply(this, arguments); };
      }
    });
    if (typeof h.continueGame === 'function') {
      const origC = h.continueGame;
      h.continueGame = function () { pendingReset = false; return origC.apply(this, arguments); };
    }
    h.__weWrapped = true;
  }

  /* ---------- small helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;';
    });
  }
  function randPick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function loc(port) { return W.Ports.byId[port === undefined ? randPick(W.PORTS).id : port]; }

  function inWater(x, y, margin) {
    const pad = margin + 40;
    if (!(x > pad && y > pad && x < W.WORLD.w - pad && y < W.WORLD.h - pad)) return false;
    return !W.World.islandAt(x, y, margin);
  }
  /* nearest open-water point to (x, y), searching outward in rings */
  function openPoint(x, y, margin, spread) {
    x = W.clamp(x, margin + 50, W.WORLD.w - margin - 50);
    y = W.clamp(y, margin + 50, W.WORLD.h - margin - 50);
    if (inWater(x, y, margin)) return { x: x, y: y };
    const max = spread || 600;
    for (let r = 60; r <= max; r += 60) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + r * 0.11;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (inWater(px, py, margin)) return { x: px, y: py };
      }
    }
    return null;
  }
  function farFromDocks(x, y, min) {
    for (let i = 0; i < W.PORTS.length; i++) {
      const dk = W.PORTS[i].dock;
      if (W.dist(x, y, dk.x, dk.y) < min) return false;
    }
    return true;
  }
  function orbitClear(cx, cy, r) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (!inWater(x, y, 55) || !farFromDocks(x, y, 110)) return false;
    }
    return true;
  }
  function busyPort(pid, types) {
    return store.events.some(function (e) { return e.portId === pid && types.indexOf(e.type) >= 0; });
  }
  function busyGood(pid, gid) {
    return store.events.some(function (e) { return e.portId === pid && e.goodId === gid; });
  }
  function pickPortFree(types) {
    const free = W.PORTS.filter(function (p) { return !busyPort(p.id, types); });
    return free.length ? randPick(free) : randPick(W.PORTS);
  }

  /* ---------- event factories ---------- */
  function makeEvent(st, type) {
    const start = st.day;
    const rand = Math.random;

    if (type === 'storm') {
      if (store.events.some(function (e) { return e.type === 'storm'; })) return null;
      const port = randPick(W.PORTS);
      const dk = port.dock, ship = st.ship;
      let ang = rand() * Math.PI * 2;
      if (ship && rand() < 0.65) ang = Math.atan2(ship.y - dk.y, ship.x - dk.x) + (rand() - 0.5) * 1.1;
      let pos = null;
      for (let t = 0; t < 26 && !pos; t++) {
        const d = 420 + rand() * 520;
        const a = ang + (t ? (rand() - 0.5) * 3 : 0);
        pos = openPoint(dk.x + Math.cos(a) * d, dk.y + Math.sin(a) * d, 95, 240);
      }
      if (!pos) return null;
      return {
        type: 'storm', x: Math.round(pos.x), y: Math.round(pos.y), r: 300 + Math.round(rand() * 70),
        portId: port.id, portName: port.name, startDay: start, endDay: start + 3,
        title: 'Storm off ' + port.name,
        text: 'Dark clouds are gathering off ' + port.name + '. A storm will slow ships and scrape hulls for 3 days.',
        hint: 'Sail around the dark storm clouds. Inside them your ship is slower and the hull takes small scrapes.',
        endText: 'The storm off ' + port.name + ' has passed.'
      };
    }

    if (type === 'market_festival') {
      const port = pickPortFree(['market_festival', 'harbour_festival', 'harvest', 'shortage']);
      return {
        type: 'market_festival', portId: port.id, portName: port.name, startDay: start, endDay: start + 4,
        title: port.name + ' Market Festival',
        text: port.name + ' is holding a market festival! For 4 days, traders there pay about 15% more for goods.',
        hint: 'Prices in ' + port.name + ' are up about 15% this week. A good time to sell goods there.',
        endText: 'The market festival in ' + port.name + ' is over.'
      };
    }

    if (type === 'harbour_festival') {
      const port = pickPortFree(['market_festival', 'harbour_festival', 'harvest', 'shortage']);
      const names = FESTIVE.map(function (id) { return W.Goods.byId[id].name.toLowerCase(); });
      return {
        type: 'harbour_festival', portId: port.id, portName: port.name, goods: FESTIVE.slice(),
        startDay: start, endDay: start + 3,
        title: 'Harbor Festival in ' + port.name,
        text: 'Banners, music and dancing fill ' + port.name + '! Festive goods sell for about 12% more for 3 days.',
        hint: 'Harbor festival in ' + port.name + ': sell ' + names.slice(0, 4).join(', ') + ' or ' + names[4] + ' there for about 12% more.',
        endText: 'The harbor festival in ' + port.name + ' has ended.'
      };
    }

    if (type === 'harvest') {
      const port = pickPortFree(['market_festival', 'harbour_festival', 'harvest', 'shortage']);
      let pool = port.produces.filter(function (g) { return CROPS.indexOf(g) >= 0 && !busyGood(port.id, g); });
      if (!pool.length) {
        pool = CROPS.filter(function (g) {
          return W.Econ.roleOf(port, g) !== 'demand' && !busyGood(port.id, g);
        });
      }
      if (!pool.length) return null;
      const good = W.Goods.byId[randPick(pool)];
      return {
        type: 'harvest', portId: port.id, portName: port.name, goodId: good.id, goodName: good.name,
        startDay: start, endDay: start + 5,
        title: 'Bumper ' + good.name + ' Harvest in ' + port.name,
        text: 'Good news from ' + port.name + ': a bumper ' + good.name.toLowerCase() + ' harvest has arrived. ' + good.name + ' is cheap there for 5 days.',
        hint: good.name + ' is cheap in ' + port.name + ' this week. Buy low and sell it where it is wanted.',
        endText: 'The bumper ' + good.name.toLowerCase() + ' harvest in ' + port.name + ' has ended.'
      };
    }

    if (type === 'shortage') {
      const port = pickPortFree(['market_festival', 'harbour_festival', 'harvest', 'shortage']);
      let pool = port.demands.filter(function (g) { return !busyGood(port.id, g); });
      if (!pool.length) {
        pool = W.GOODS.filter(function (g) {
          return g.cat !== 'import' && W.Econ.roleOf(port, g.id) === 'neutral' && !busyGood(port.id, g.id);
        }).map(function (g) { return g.id; });
      }
      if (!pool.length) return null;
      const good = W.Goods.byId[randPick(pool)];
      return {
        type: 'shortage', portId: port.id, portName: port.name, goodId: good.id, goodName: good.name,
        startDay: start, endDay: start + 4,
        title: good.name + ' Shortage in ' + port.name,
        text: port.name + ' is short of ' + good.name.toLowerCase() + '. Prices for it rise about 25% for 4 days.',
        hint: 'Sell ' + good.name + ' in ' + port.name + ' this week. The shortage lifts prices about 25%.',
        endText: 'The ' + good.name.toLowerCase() + ' shortage in ' + port.name + ' is over.'
      };
    }

    if (type === 'raid') {
      const free = LANES.filter(function (l) { return !store.events.some(function (e) { return e.type === 'raid' && e.lane === l.name; }); });
      const lane = randPick(free.length ? free : LANES);
      const pa = W.Ports.byId[lane.a], pb = W.Ports.byId[lane.b];
      /* midpoint of the two docks, then nudged into open water if land is in the way */
      let rp = openPoint((pa.dock.x + pb.dock.x) / 2, (pa.dock.y + pb.dock.y) / 2, 80, 520);
      if (!rp) return null;
      const r = 320 + Math.round(rand() * 50);
      let affected = [];
      [920, 1150, 1450].some(function (d) {
        affected = W.PORTS.filter(function (p) { return W.dist(p.dock.x, p.dock.y, rp.x, rp.y) <= d; }).map(function (p) { return p.id; });
        return affected.length > 0;
      });
      const hint = affected.length
        ? 'Keep clear of the red pirate ring. Ports nearby pay about 18% more for weapons and rum this week.'
        : 'Keep clear of the red pirate ring. Pirates are prowling this sea lane for 4 days.';
      return {
        type: 'raid', x: Math.round(rp.x), y: Math.round(rp.y), r: r, lane: lane.name, ports: affected,
        startDay: start, endDay: start + 4,
        title: 'Pirate Raid on the ' + lane.name,
        text: 'Pirates are raiding the ' + lane.name + '! Keep clear of the red ring for 4 days.'
          + (affected.length ? ' Ports nearby pay about 18% more for weapons and rum.' : ''),
        hint: hint,
        endText: 'The pirate raid on the ' + lane.name + ' has broken up.'
      };
    }

    if (type === 'treasure') {
      if (store.events.some(function (e) { return e.type === 'treasure'; })) return null;
      const port = randPick(W.PORTS);
      const dk = port.dock;
      let pos = null;
      for (let t = 0; t < 34 && !pos; t++) {
        const a = rand() * Math.PI * 2, d = 420 + rand() * 560;
        const p = openPoint(dk.x + Math.cos(a) * d, dk.y + Math.sin(a) * d, 70, 200);
        if (p && farFromDocks(p.x, p.y, 230)) pos = p;
      }
      if (!pos) return null;
      const reward = 140 + Math.floor(rand() * 140);
      return {
        type: 'treasure', x: Math.round(pos.x), y: Math.round(pos.y), reward: reward,
        portId: port.id, portName: port.name, startDay: start, endDay: start + 6,
        title: 'Treasure Rumor off ' + port.name,
        text: 'A sailor swears a chest of ' + reward + ' gold is buried off ' + port.name + '. Follow the gold X on the sea for 6 days to claim it.',
        hint: 'Sail to the gold X off ' + port.name + ' and claim ' + reward + ' gold.',
        endText: 'The treasure rumor off ' + port.name + ' has faded.'
      };
    }

    if (type === 'convoy') {
      if (store.events.some(function (e) { return e.type === 'convoy'; })) return null;
      const port = randPick(W.PORTS);
      const dk = port.dock;
      let center = null, orbitR = 0;
      for (let t = 0; t < 44 && !center; t++) {
        const a = rand() * Math.PI * 2, d = 420 + rand() * 420;
        const p = openPoint(dk.x + Math.cos(a) * d, dk.y + Math.sin(a) * d, 140, 240);
        if (!p) continue;
        const radii = [130, 105, 85];
        for (let k = 0; k < radii.length; k++) {
          if (orbitClear(p.x, p.y, radii[k])) { center = p; orbitR = radii[k]; break; }
        }
      }
      if (!center) return null;
      const reward = 170 + Math.floor(rand() * 100);
      return {
        type: 'convoy', x: Math.round(center.x), y: Math.round(center.y), orbitR: orbitR, ang0: rand() * Math.PI * 2,
        reward: reward, portId: port.id, portName: port.name, startDay: start, endDay: start + 5,
        title: 'Royal Convoy off ' + port.name,
        text: 'A royal convoy is sailing off ' + port.name + ' and asks for an escort. Stay close to the golden galleon for a moment to earn ' + reward + ' gold.',
        hint: 'Sail beside the golden galleon off ' + port.name + ' to escort it. Reward: ' + reward + ' gold.',
        endText: 'The royal convoy off ' + port.name + ' has sailed on.'
      };
    }
    return null;
  }

  /* ---------- log, announce, day-by-day schedule ---------- */
  function addLog(st, kind, type, title, text, hint) {
    store.log.unshift({
      day: st.day, kind: kind, type: type, title: title, text: text, hint: hint || ''
    });
    if (store.log.length > MAX_LOG) store.log.length = MAX_LOG;
    unread++;
    lastChips = lastPanel = '';
  }

  function announce(st, ev) {
    addLog(st, 'start', ev.type, ev.title, ev.text, ev.hint);
    if (W.UI && W.UI.toast) W.UI.toast(ev.title + ' — ' + ev.hint, 'news', 5200);
    if (W.Audio && W.Audio.play) {
      try { W.Audio.play(ev.type === 'raid' || ev.type === 'storm' ? 'alarm' : 'bell'); } catch (e) {}
    }
    saveStore();
  }

  function startEvent(st, type) {
    if (store.events.length >= MAX_ACTIVE) return null;
    const ev = makeEvent(st, type);
    if (!ev) return null;
    store.seq = (store.seq || 0) + 1;
    ev.id = 'we' + store.seq + '-' + Math.floor(Math.random() * 1e6).toString(36);
    store.events.push(ev);
    if (store.events.length > MAX_ACTIVE) store.events.length = MAX_ACTIVE;
    announce(st, ev);
    lastChips = lastPanel = '';
    return ev;
  }

  function randomType() {
    let sum = 0;
    WEIGHTS.forEach(function (w) { sum += w[1]; });
    let r = Math.random() * sum;
    for (let i = 0; i < WEIGHTS.length; i++) {
      r -= WEIGHTS[i][1];
      if (r <= 0) return WEIGHTS[i][0];
    }
    return 'harvest';
  }

  function expireEvents(st, day) {
    for (let i = store.events.length - 1; i >= 0; i--) {
      const ev = store.events[i];
      if (day >= ev.endDay) {
        store.events.splice(i, 1);
        delete escortT[ev.id];
        addLog(st, 'end', ev.type, ev.title, ev.endText || (ev.title + ' has ended.'), '');
      }
    }
  }

  /* Continuous expiry: an event ends exactly when its last day has passed */
  function expireDue(st) {
    let changed = false;
    for (let i = store.events.length - 1; i >= 0; i--) {
      const ev = store.events[i];
      if (st.day >= ev.endDay) {
        store.events.splice(i, 1);
        delete escortT[ev.id];
        addLog(st, 'end', ev.type, ev.title, ev.endText || (ev.title + ' has ended.'), '');
        changed = true;
      }
    }
    if (changed) { lastChips = lastPanel = null; saveStore(); }
  }

  function advanceDays(st, fromInt, toInt) {
    for (let d = fromInt + 1; d <= toInt; d++) {
      expireEvents(st, d);
      store.nextIn -= 1;
      if (store.nextIn <= 0) {
        if (store.events.length < MAX_ACTIVE) {
          let made = null;
          for (let tries = 0; tries < 6 && !made; tries++) made = startEvent(st, randomType());
          store.nextIn = made ? (Math.random() < 0.45 ? 2 : 1) : 1;
        } else {
          store.nextIn = 1;
        }
      }
    }
    lastChips = lastPanel = '';
    saveStore();
  }

  function finishEvent(st, ev, text, toastMsg, sound) {
    const i = store.events.indexOf(ev);
    if (i >= 0) store.events.splice(i, 1);
    delete escortT[ev.id];
    addLog(st, 'reward', ev.type, ev.title, text, '');
    lastChips = lastPanel = '';
    saveStore();
    if (W.UI && W.UI.toast) W.UI.toast(toastMsg, 'ok', 4400);
    if (W.Audio && W.Audio.play && sound) { try { W.Audio.play(sound); } catch (e) {} }
  }

  /* ---------- market effect: wrapped W.Econ.priceAt ---------- */
  function portOfPs(ps) {
    let pid = psPort.get(ps);
    if (pid) return pid;
    const st = W.game && W.game.state;
    if (!st || !st.markets) return null;
    for (const id in st.markets) {
      const m = st.markets[id];
      if (!m) continue;
      for (const gid in m) {
        if (m[gid] === ps) { psPort.set(ps, id); return id; }
      }
    }
    return null;
  }

  function priceMult(ps, good) {
    if (!store.events.length) return 1;
    const pid = portOfPs(ps);
    if (!pid) return 1;
    const gid = good.id;
    let m = 1;
    for (let i = 0; i < store.events.length; i++) {
      const ev = store.events[i];
      if (ev.type === 'market_festival' && ev.portId === pid) m *= 1.15;
      else if (ev.type === 'harbour_festival' && ev.portId === pid && ev.goods && ev.goods.indexOf(gid) >= 0) m *= 1.12;
      else if (ev.type === 'harvest' && ev.portId === pid && ev.goodId === gid) m *= 0.80;
      else if (ev.type === 'shortage' && ev.portId === pid && ev.goodId === gid) m *= 1.25;
      else if (ev.type === 'raid' && ev.ports && ev.ports.indexOf(pid) >= 0 && (gid === 'weapons' || gid === 'rum')) m *= 1.18;
    }
    return W.clamp(m, 0.55, 1.7);
  }

  if (W.Econ && W.Econ.priceAt && !W.Econ.__weWrapped) {
    const origPrice = W.Econ.priceAt;
    W.Econ.priceAt = function (ps, good, stock) {
      const p = origPrice.call(this, ps, good, stock);
      if (!store.events.length) return p;
      const m = priceMult(ps, good);
      return m === 1 ? p : Math.max(1, Math.round(p * m));
    };
    W.Econ.__weWrapped = true;
  }

  /* ---------- storm effect: wrapped W.Ship.update slows the ship in storm clouds ---------- */
  function stormAt(x, y) {
    for (let i = 0; i < store.events.length; i++) {
      const ev = store.events[i];
      if (ev.type === 'storm' && W.dist(x, y, ev.x, ev.y) < ev.r * 0.86) return ev;
    }
    return null;
  }

  if (W.Ship && W.Ship.update && !W.Ship.__weWrapped) {
    const S = W.Ship;
    const origUpdate = S.update;
    S.update = function (ship, dt, ctrl, wind, world) {
      const baseMax = S.MAX_SPEED;
      let slowed = false;
      if (store.events.length && stormAt(ship.x, ship.y)) {
        S.MAX_SPEED = baseMax * 0.66;
        slowed = true;
      }
      try {
        return origUpdate.apply(this, arguments);
      } finally {
        if (slowed) S.MAX_SPEED = baseMax;
      }
    };
    S.__weWrapped = true;
  }

  /* ---------- convoy position ---------- */
  function convoyPos(ev, st) {
    const a = ev.ang0 + (st.day - ev.startDay) * 0.55;
    return { x: ev.x + Math.cos(a) * ev.orbitR, y: ev.y + Math.sin(a) * ev.orbitR };
  }

  /* ---------- DOM ---------- */
  function ensureDom() {
    if (dom) return dom;
    const app = document.getElementById('app');
    if (!app) return null;

    const canvas = document.createElement('canvas');
    canvas.id = 'we-fx';
    canvas.className = 'we-fx';
    canvas.setAttribute('aria-hidden', 'true');
    app.appendChild(canvas);

    const hud = document.createElement('div');
    hud.id = 'we-hud';
    hud.className = 'we-hud hidden';
    hud.innerHTML =
      '<div id="we-active" class="we-active" aria-live="polite"></div>' +
      '<button id="we-news-btn" class="we-news-btn" type="button" aria-expanded="false" aria-controls="we-panel">' +
      '<span class="we-news-ic">' + S + '<path d="M4 5h12v14H6a2 2 0 0 1-2-2z"/><path d="M16 9h3v8a2 2 0 0 1-2 2"/><path d="M7 8.5h6M7 11.5h6M7 14.5h4"/></svg></span>' +
      '<span>Rumors</span><span id="we-unread" class="we-unread hidden">0</span></button>';
    app.appendChild(hud);

    const panel = document.createElement('div');
    panel.id = 'we-panel';
    panel.className = 'we-panel hidden';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Rumors and news');
    panel.innerHTML =
      '<div class="we-panel-head"><h2>Rumors &amp; News</h2>' +
      '<button id="we-panel-close" class="we-panel-close" type="button" aria-label="Close rumors">×</button></div>' +
      '<div id="we-panel-body" class="we-panel-body"></div>';
    app.appendChild(panel);

    dom = {
      canvas: canvas, ctx: canvas.getContext('2d'),
      hud: hud, active: document.getElementById('we-active'),
      btn: document.getElementById('we-news-btn'), unread: document.getElementById('we-unread'),
      panel: panel, body: document.getElementById('we-panel-body'),
      close: document.getElementById('we-panel-close')
    };

    dom.btn.addEventListener('click', function () { togglePanel(); });
    dom.close.addEventListener('click', function () { closePanel(); });
    dom.active.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('[data-we-open]')) openPanel();
    });
    return dom;
  }

  function openPanel() {
    if (!dom) return;
    panelOpen = true;
    dom.panel.classList.remove('hidden');
    dom.btn.setAttribute('aria-expanded', 'true');
    unread = 0; lastUnread = -1;
    if (dom.unread) dom.unread.classList.add('hidden');
    renderPanel();
  }
  function closePanel() {
    if (!dom) return;
    panelOpen = false;
    dom.panel.classList.add('hidden');
    dom.btn.setAttribute('aria-expanded', 'false');
  }
  function togglePanel() { if (panelOpen) closePanel(); else openPanel(); }

  function renderPanel() {
    if (!dom || !panelOpen) return;
    const st = W.game && W.game.state;
    if (!st) return;
    let html = '<div class="we-sec-h">Happening now</div>';
    if (!store.events.length) {
      html += '<p class="we-empty">All quiet in the Caribbean for now. Keep sailing and a new rumor will reach you soon.</p>';
    } else {
      html += store.events.map(function (ev) {
        const left = Math.max(0, Math.ceil(ev.endDay - st.day));
        return '<div class="we-item we-' + ev.type + '">' +
          '<div class="we-item-head"><span class="we-item-ic">' + (ICONS[ev.type] || '') + '</span>' +
          '<b>' + esc(ev.title) + '</b><small>' + left + ' day' + (left === 1 ? '' : 's') + ' left</small></div>' +
          '<p>' + esc(ev.hint) + '</p></div>';
      }).join('');
    }
    html += '<div class="we-sec-h">News log</div>';
    if (!store.log.length) {
      html += '<p class="we-empty">No news yet. Tavern talk travels fast.</p>';
    } else {
      html += '<div class="we-log">' + store.log.map(function (l) {
        const cls = l.kind === 'end' ? ' ended' : l.kind === 'reward' ? ' reward' : '';
        return '<div class="we-log-item' + cls + '">' +
          '<span class="we-log-date">' + esc(W.dateString(l.day)) + '</span>' +
          '<b>' + esc(l.title) + '</b><p>' + esc(l.text) + '</p></div>';
      }).join('') + '</div>';
    }
    if (html !== lastPanel) { lastPanel = html; dom.body.innerHTML = html; }
  }

  function buildChips(st) {
    if (!store.events.length) return '';
    return store.events.map(function (ev) {
      const left = Math.max(0, Math.ceil(ev.endDay - st.day));
      return '<button type="button" class="we-chip we-' + ev.type + '" data-we-open="1" ' +
        'aria-label="' + esc(ev.title + '. ' + ev.hint) + '">' +
        '<span class="we-chip-ic">' + (ICONS[ev.type] || '') + '</span>' +
        '<span class="we-chip-txt"><b>' + esc(ev.title) + '</b><small>' + esc(ev.hint) + '</small></span>' +
        '<span class="we-chip-days">' + left + 'd</span></button>';
    }).join('');
  }

  function refreshHud(G, st) {
    if (!dom) return;
    const hudEl = document.getElementById('hud');
    const visible = G.mode !== 'title' && hudEl && !hudEl.classList.contains('hidden');
    if (!visible) {
      dom.hud.classList.add('hidden');
      if (panelOpen) closePanel();
      return;
    }
    dom.hud.classList.remove('hidden');
    const chips = buildChips(st);
    if (chips !== lastChips) {
      lastChips = chips;
      dom.active.innerHTML = chips;
    }
    if (unread !== lastUnread) {
      lastUnread = unread;
      dom.unread.textContent = unread > 9 ? '9+' : String(unread);
      dom.unread.classList.toggle('hidden', unread <= 0);
    }
    if (panelOpen) renderPanel();
  }

  /* ---------- per-frame effects ---------- */
  function sailingActive(G) {
    return G.mode === 'sailing' && !G.paused && !G.encounter && !G.battle;
  }

  function updatePerFrame(G, st, dt) {
    if (!sailingActive(G)) { stormHurtT = stormWarnT = 0; return; }
    const ship = st.ship;

    /* storm: slow scrape on the hull, never below a safe floor */
    const storm = stormAt(ship.x, ship.y);
    if (storm) {
      stormHurtT += dt;
      stormWarnT -= dt;
      if (stormHurtT >= 2.4) {
        stormHurtT = 0;
        const floor = Math.max(25, Math.ceil(ship.maxHull * 0.25));
        if (ship.hull > floor) {
          ship.hull = Math.max(floor, ship.hull - 2);
          if (W.UI && W.UI.toast) W.UI.toast('The storm buffets your ship! -2 hull. Sail out of the dark clouds.', 'warn', 2700);
          if (W.Audio && W.Audio.play) { try { W.Audio.play('thud'); } catch (e) {} }
        } else if (stormWarnT <= 0) {
          stormWarnT = 12;
          if (W.UI && W.UI.toast) W.UI.toast('The storm is battering your ship. Sail out of the clouds to get clear.', 'warn', 2700);
        }
      }
    } else {
      stormHurtT = 0; stormWarnT = 0;
    }

    /* treasure pickup and convoy escort need the player to reach a spot */
    for (let i = store.events.length - 1; i >= 0; i--) {
      const ev = store.events[i];
      if (!ev) continue;
      if (ev.type === 'treasure') {
        if (W.dist(ship.x, ship.y, ev.x, ev.y) < 58) {
          const gold = ev.reward;
          ship.gold += gold;
          finishEvent(st, ev,
            'You found the buried chest off ' + ev.portName + '! +' + W.fmt(gold) + ' gold.',
            'Treasure! You dig up a chest with ' + W.fmt(gold) + ' gold.', 'sell');
        }
      } else if (ev.type === 'convoy') {
        const cp = convoyPos(ev, st);
        const t = escortT[ev.id] || 0;
        if (W.dist(ship.x, ship.y, cp.x, cp.y) < 115) escortT[ev.id] = t + dt;
        else escortT[ev.id] = Math.max(0, t - dt * 0.8);
        if (escortT[ev.id] >= 2.5) {
          const gold = ev.reward;
          ship.gold += gold;
          finishEvent(st, ev,
            'You escorted the royal convoy off ' + ev.portName + '! +' + W.fmt(gold) + ' gold.',
            'The royal convoy is safe! You earn ' + W.fmt(gold) + ' gold.', 'bell');
        }
      }
    }
  }

  /* ---------- overlay drawing on the sea ---------- */
  const FONT = '700 12px "Avenir Next", "Segoe UI", system-ui, -apple-system, Arial, sans-serif';

  function toScreen(x, y, st, v, sc) {
    return { x: (x - st.cam.x) * sc + v.w / 2, y: (y - st.cam.y) * sc + v.h / 2 };
  }

  function pill(g, x, y, text, bg, fg, border) {
    g.save();
    g.font = FONT;
    const w = g.measureText(text).width + 18, h = 22;
    const rx = W.clamp(x - w / 2, 4, Math.max(4, g._vw - w - 4));
    const ry = W.clamp(y - h / 2, 4, Math.max(4, g._vh - h - 4));
    g.beginPath();
    if (g.roundRect) g.roundRect(rx, ry, w, h, 11);
    else g.rect(rx, ry, w, h);
    g.fillStyle = bg; g.fill();
    if (border) { g.strokeStyle = border; g.lineWidth = 1.2; g.stroke(); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, rx + w / 2, ry + h / 2 + 0.5);
    g.restore();
  }

  function drawStorm(g, ev, st, v, sc, t) {
    const p = toScreen(ev.x, ev.y, st, v, sc);
    const rp = ev.r * sc;
    if (p.x + rp < -30 || p.y + rp < -30 || p.x - rp > v.w + 30 || p.y - rp > v.h + 30) return;
    const ph = (t + ev.x * 0.01) % 4.2;
    const flash = ph < 0.16;
    g.save();
    const grd = g.createRadialGradient(p.x, p.y, rp * 0.08, p.x, p.y, rp);
    grd.addColorStop(0, flash ? 'rgba(60, 74, 104, 0.56)' : 'rgba(26, 38, 62, 0.46)');
    grd.addColorStop(0.62, 'rgba(34, 50, 78, 0.32)');
    grd.addColorStop(1, 'rgba(40, 60, 90, 0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(p.x, p.y, rp, 0, Math.PI * 2); g.fill();

    for (let i = 0; i < 7; i++) {
      const a = t * 0.32 + i * (Math.PI * 2 / 7);
      const rr = rp * (0.34 + 0.08 * Math.sin(t * 0.6 + i * 1.7));
      const cxp = p.x + Math.cos(a) * rp * 0.42, cyp = p.y + Math.sin(a) * rp * 0.42;
      g.fillStyle = 'rgba(26, 38, 62, 0.26)';
      g.beginPath(); g.arc(cxp, cyp, rr, 0, Math.PI * 2); g.fill();
    }

    g.strokeStyle = 'rgba(190, 224, 242, 0.42)';
    g.lineWidth = 1.3;
    g.beginPath();
    for (let i = 0; i < 36; i++) {
      const a = i * 2.399963 + 0.7;
      const rr = Math.sqrt((i + 0.5) / 36) * rp * 0.86;
      const fall = (t * 72 + i * 37) % 26;
      const rx = p.x + Math.cos(a) * rr - 5 + fall * 0.2;
      const ry = p.y + Math.sin(a) * rr * 0.72 - 14 + fall;
      g.moveTo(rx, ry); g.lineTo(rx - 3, ry + 9);
    }
    g.stroke();

    if (flash) {
      const lx = p.x + Math.sin(ev.y) * rp * 0.25, ly = p.y - rp * 0.36;
      g.strokeStyle = 'rgba(255, 250, 200, 0.92)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(lx, ly); g.lineTo(lx - 8, ly + 15); g.lineTo(lx + 3, ly + 17); g.lineTo(lx - 6, ly + 34);
      g.stroke();
      g.fillStyle = 'rgba(255, 250, 210, ' + (0.15 * (1 - ph / 0.16)).toFixed(3) + ')';
      g.beginPath(); g.arc(p.x, p.y, rp, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    if (rp > 55) pill(g, p.x, p.y - rp * 0.78, 'Storm · slow + hull scrapes', 'rgba(20, 30, 48, 0.86)', '#e4eefc', 'rgba(160, 198, 228, 0.7)');
  }

  function drawRaid(g, ev, st, v, sc, t) {
    const p = toScreen(ev.x, ev.y, st, v, sc);
    const rp = ev.r * sc;
    if (p.x + rp < -30 || p.y + rp < -30 || p.x - rp > v.w + 30 || p.y - rp > v.h + 30) return;
    g.save();
    g.fillStyle = 'rgba(190, 44, 36, 0.10)';
    g.beginPath(); g.arc(p.x, p.y, rp, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255, 120, 96, 0.9)';
    g.lineWidth = 2;
    g.setLineDash([11, 8]);
    g.lineDashOffset = -t * 14;
    g.beginPath(); g.arc(p.x, p.y, rp, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.restore();
    /* keep the label clear of the mini map when the ring sits near the top right */
    let ly = p.y - rp * 0.82;
    if (ly < 228 && p.x + 120 > v.w - 150) ly = p.y + rp * 0.82;
    pill(g, p.x, ly, 'Pirate raid · ' + ev.lane, 'rgba(72, 16, 12, 0.88)', '#ffd9cf', 'rgba(255, 140, 116, 0.8)');
  }

  function drawTreasure(g, ev, st, v, sc, t) {
    const p = toScreen(ev.x, ev.y, st, v, sc);
    if (p.x < -70 || p.y < -70 || p.x > v.w + 70 || p.y > v.h + 70) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
    const rr = 17 + pulse * 6;
    g.save();
    g.strokeStyle = 'rgba(255, 216, 115, ' + (0.55 + 0.35 * pulse).toFixed(3) + ')';
    g.lineWidth = 2.4;
    g.beginPath(); g.arc(p.x, p.y, rr, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(60, 36, 8, 0.72)';
    g.beginPath(); g.arc(p.x, p.y, 15, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffd873';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(p.x - 8, p.y - 8); g.lineTo(p.x + 8, p.y + 8);
    g.moveTo(p.x + 8, p.y - 8); g.lineTo(p.x - 8, p.y + 8);
    g.stroke();
    g.restore();
    pill(g, p.x, p.y - 34, 'Treasure · ' + ev.reward + ' gold', 'rgba(64, 40, 8, 0.9)', '#ffe6a0', 'rgba(255, 216, 115, 0.85)');
  }

  function drawConvoy(g, ev, st, v, sc, t) {
    const c = toScreen(ev.x, ev.y, st, v, sc);
    const rp = ev.orbitR * sc;
    if (c.x + rp < -40 || c.y + rp < -40 || c.x - rp > v.w + 40 || c.y - rp > v.h + 40) return;
    const world = convoyPos(ev, st);
    const p = toScreen(world.x, world.y, st, v, sc);
    g.save();
    g.strokeStyle = 'rgba(255, 226, 150, 0.45)';
    g.lineWidth = 1.6;
    g.setLineDash([7, 8]);
    g.lineDashOffset = -t * 10;
    g.beginPath(); g.arc(c.x, c.y, rp, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    /* golden galleon mark */
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    g.fillStyle = 'rgba(255, 216, 115, ' + (0.16 + 0.14 * pulse).toFixed(3) + ')';
    g.beginPath(); g.arc(p.x, p.y, 26 + pulse * 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#2a1a0c';
    g.strokeStyle = '#ffd873';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(p.x - 15, p.y + 5); g.lineTo(p.x - 10, p.y + 14); g.lineTo(p.x + 10, p.y + 14); g.lineTo(p.x + 15, p.y + 5);
    g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(p.x, p.y + 6); g.lineTo(p.x, p.y - 13); g.stroke();
    g.fillStyle = '#ffe6a0';
    g.beginPath(); g.moveTo(p.x + 1, p.y - 13); g.lineTo(p.x + 13, p.y - 9); g.lineTo(p.x + 1, p.y - 4); g.closePath(); g.fill();
    g.restore();
    pill(g, p.x, p.y - 34, 'Royal convoy · +' + ev.reward + 'g', 'rgba(58, 36, 8, 0.9)', '#ffe6a0', 'rgba(255, 216, 115, 0.85)');
  }

  const PORT_COLORS = {
    market_festival: ['rgba(64, 40, 8, 0.9)', '#ffe6a0', 'rgba(255, 216, 115, 0.85)'],
    harbour_festival: ['rgba(64, 40, 8, 0.9)', '#ffe6a0', 'rgba(255, 216, 115, 0.85)'],
    harvest: ['rgba(18, 52, 30, 0.9)', '#c9f2b8', 'rgba(143, 220, 159, 0.85)'],
    shortage: ['rgba(70, 20, 14, 0.9)', '#ffd0c0', 'rgba(255, 150, 120, 0.85)']
  };

  function drawPortEvent(g, ev, st, v, sc, t) {
    const port = W.Ports.byId[ev.portId];
    if (!port || !isFinite(port.x) || !isFinite(port.y)) return;
    const p = toScreen(port.x, port.y, st, v, sc);
    if (p.x < -90 || p.y < -60 || p.x > v.w + 90 || p.y > v.h + 60) return;
    let label;
    if (ev.type === 'market_festival') label = 'Market festival · +15% prices';
    else if (ev.type === 'harbour_festival') label = 'Harbor festival · festive goods +12%';
    else if (ev.type === 'harvest') label = ev.goodName + ' harvest · cheap';
    else label = ev.goodName + ' shortage · dear';
    const c = PORT_COLORS[ev.type] || PORT_COLORS.market_festival;
    const bob = Math.sin(t * 2 + (port.seed || 0)) * 2;
    /* little pennant over the town */
    g.save();
    g.strokeStyle = '#ffe6a0'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(p.x, p.y - 14 + bob); g.lineTo(p.x, p.y - 34 + bob); g.stroke();
    g.fillStyle = ev.type === 'harvest' ? '#8fdc9f' : ev.type === 'shortage' ? '#ff9a78' : '#ffd873';
    g.beginPath(); g.moveTo(p.x, p.y - 34 + bob); g.lineTo(p.x + 16, p.y - 29 + bob); g.lineTo(p.x, p.y - 24 + bob); g.closePath(); g.fill();
    g.restore();
    pill(g, p.x, p.y - 48 + bob, label, c[0], c[1], c[2]);
  }

  function drawFx(G, st, t) {
    if (!dom) return;
    const cv = dom.canvas, g = dom.ctx;
    const v = W.Render.getView();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.max(1, Math.round(v.w * dpr)), ph = Math.max(1, Math.round(v.h * dpr));
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, v.w, v.h);
    if (G.mode !== 'sailing' || !store.events.length) return;
    const sc = W.Render.scaleFor();
    g._vw = v.w; g._vh = v.h;
    if (!st.cam) return;
    for (let i = 0; i < store.events.length; i++) {
      const ev = store.events[i];
      if (ev.type === 'storm') drawStorm(g, ev, st, v, sc, t);
      else if (ev.type === 'raid') drawRaid(g, ev, st, v, sc, t);
      else if (ev.type === 'treasure') drawTreasure(g, ev, st, v, sc, t);
      else if (ev.type === 'convoy') drawConvoy(g, ev, st, v, sc, t);
      else drawPortEvent(g, ev, st, v, sc, t);
    }
  }

  /* ---------- state change and day ticks ---------- */
  function checkState(G, st) {
    if (st !== lastState) {
      lastState = st;
      lastDayInt = Math.floor(st.day);
      if (G.mode !== 'title') {
        /* a new voyage resets the world events; Continue keeps our own save */
        if (pendingReset) resetStore();
        else loadStore();
        pendingReset = false;
      }
      lastChips = lastPanel = null;
    }
    const changedMode = G.mode !== lastMode;
    lastMode = G.mode;
    if (changedMode && G.mode !== 'sailing' && panelOpen) closePanel();
    if (G.mode === 'title') return;
    const di = Math.floor(st.day);
    if (di > lastDayInt) {
      const from = lastDayInt;
      lastDayInt = di;
      advanceDays(st, from, di);
    } else if (di < lastDayInt) {
      lastDayInt = di;
    }
    expireDue(st);
  }

  /* ---------- main loop ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    const G = W.game, st = G && G.state;
    if (!G || !st) return;
    if (!ensureDom()) return;
    const dt = lastT ? Math.min(0.06, Math.max(0, (now - lastT) / 1000)) : 0;
    lastT = now;
    checkState(G, st);
    updatePerFrame(G, st, dt);
    drawFx(G, st, now / 1000);
    if (now - lastHudT > 350) {
      lastHudT = now;
      refreshHud(G, st);
    }
  }

  /* ---------- public hooks for tests and debugging ---------- */
  WE.KEY = KEY;
  WE.state = function () { return store; };
  WE.events = function () { return store.events.slice(); };
  WE.start = function (type) {
    const st = W.game && W.game.state;
    if (!st || TYPES.indexOf(type) < 0) return null;
    return startEvent(st, type);
  };
  WE.reset = function () {
    const st = W.game && W.game.state;
    resetStore();
    lastState = st || null;
    lastDayInt = st ? Math.floor(st.day) : -1;
  };
  WE.priceMult = priceMult;
  WE.convoyPos = convoyPos;
  W.WorldEvents = WE;

  function boot() {
    wrapHandlers();
    loadStore();
    ensureDom();
    lastT = 0;
    requestAnimationFrame(frame);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
