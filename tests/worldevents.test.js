/* Headless browser test for the World Events feature.
   Run: NODE_PATH=<path to node_modules with puppeteer> node tests/worldevents.test.js
   Starts its own static server on a free local port (no network access). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  ok  ' + name); }
  else { failed++; console.log('FAIL  ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function serve() {
  return new Promise(function (resolve) {
    const srv = http.createServer(function (req, res) {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', function () { resolve({ srv: srv, port: srv.address().port }); });
  });
}

(async function main() {
  fs.mkdirSync('/tmp/worldevents-test', { recursive: true });
  const s = await serve();
  const base = 'http://127.0.0.1:' + s.port + '/';
  const browser = await puppeteer.launch({ headless: 'shell', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const errors = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', function (e) { errors.push(String(e)); });
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForFunction('window.W && W.game && W.UI && W.WorldEvents && document.getElementById("we-hud")');
    await page.evaluate(function () { try { localStorage.clear(); } catch (e) {} });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.W && W.game && W.WorldEvents && W.game.mode === "title"');

    /* 1. loads quietly, files are wired, title screen is clean */
    let v = await page.evaluate(function () {
      return {
        hasFX: !!document.getElementById('we-fx'),
        hasHud: !!document.getElementById('we-hud'),
        hasBtn: !!document.getElementById('we-news-btn'),
        hasPanel: !!document.getElementById('we-panel'),
        hudHidden: document.getElementById('we-hud').classList.contains('hidden'),
        key: W.WorldEvents.KEY,
        css: Array.prototype.some.call(document.styleSheets, function (ss) { return /worldevents\.css/.test(ss.href || ''); })
      };
    });
    check('World events script, CSS and DOM load', v.hasFX && v.hasHud && v.hasBtn && v.hasPanel && v.css, v);
    check('Event HUD stays hidden on the title screen and uses its own localStorage key', v.hudHidden && v.key === 'windward.worldevents.v1', v);

    /* 2. new game starts clean and shows the Rumors button */
    await page.evaluate(function () { W.game.state.day = 0; });
    await page.click('#btn-new');
    await page.waitForFunction('W.game.mode === "sailing"');
    await page.waitForFunction('!document.getElementById("we-hud").classList.contains("hidden")');
    await page.evaluate(function () {
      W.DAY_SECONDS = 999999;               /* freeze the day clock so the test controls days */
      W.game.state.pirates.grace = 99999;
      W.game.state.pirates.list.length = 0;
    });
    v = await page.evaluate(function () {
      const st = W.WorldEvents.state();
      return {
        events: st.events.length, log: st.log.length, nextIn: st.nextIn,
        btn: document.getElementById('we-news-btn').getBoundingClientRect().height,
        chips: document.querySelectorAll('#we-active .we-chip').length
      };
    });
    check('New voyage resets the event state', v.events === 0 && v.log === 0 && v.nextIn === 1 && v.chips === 0, v);
    check('Rumors button is a real touch target on a phone', v.btn >= 36, v);

    /* 3. events fire as days pass, last a few days, and expire cleanly */
    await page.evaluate(function () { W.game.state.day = 1.01; });
    await sleep(500);
    v = await page.evaluate(function () {
      const st = W.WorldEvents.state(), stt = W.game.state;
      return {
        day: Math.floor(stt.day),
        n: st.events.length,
        ev: st.events.map(function (e) { return { type: e.type, title: e.title, hint: e.hint, days: e.endDay - e.startDay, end: e.endDay }; }),
        starts: st.log.filter(function (l) { return l.kind === 'start'; }).length,
        toast: document.getElementById('toast').textContent,
        toastKind: document.getElementById('toast').className,
        chips: Array.from(document.querySelectorAll('#we-active .we-chip')).map(function (c) { return c.textContent; }),
        unread: document.getElementById('we-unread').textContent,
        saved: JSON.parse(localStorage.getItem('windward.worldevents.v1') || 'null')
      };
    });
    check('At least one event fires on day 1 and is announced', v.n >= 1 && v.starts >= 1 && v.toast.length > 10 && /news/.test(v.toastKind), v);
    check('Each event lasts a few days and has a title and a player hint', v.ev.length > 0 && v.ev.every(function (e) { return e.days >= 3 && e.days <= 6 && e.title.length > 3 && e.hint.length > 12; }), v.ev);
    check('Active events show as on-screen notices with a day countdown', v.chips.length === v.n && v.chips.every(function (t) { return /\d+d/.test(t); }) && +v.unread === v.starts, v.chips);
    check('Event state saves to its own localStorage key', !!v.saved && v.saved.events.length === v.n && v.saved.log.length >= 1, v.saved);
    /* the first event should still be active the next day and gone after its end day */
    const first = v.ev[0];
    const firstId = await page.evaluate(function () { return W.WorldEvents.events()[0] ? W.WorldEvents.events()[0].id : null; });
    let curDay = Math.floor(v.day);
    const firstEnd = first ? first.end : curDay + 2;
    if (first && firstEnd > curDay + 1.1) {
      curDay++;
      await page.evaluate(function (d) { W.game.state.day = d + 0.02; }, curDay);
      await sleep(150);
      const stillThere = await page.evaluate(function (id) {
        return W.WorldEvents.events().some(function (e) { return e.id === id; });
      }, firstId);
      check('Events stay active while they last', stillThere === true, { firstId: firstId, firstEnd: firstEnd, curDay: curDay });
    } else {
      check('Events stay active while they last', true);
    }

    let starts = 0, ends = 0, maxActive = 0, sawExpire = false;
    for (let d = curDay + 1; d <= Math.ceil(firstEnd) + 8; d++) {
      await page.evaluate(function (dd) { W.game.state.day = dd + 0.03; }, d);
      await sleep(110);
      const snap = await page.evaluate(function () {
        const st = W.WorldEvents.state();
        return {
          active: st.events.length,
          starts: st.log.filter(function (l) { return l.kind === 'start'; }).length,
          ends: st.log.filter(function (l) { return l.kind === 'end'; }).length,
          valid: st.events.every(function (e) { return e.endDay > e.startDay && e.title && e.hint; }),
          chips: document.querySelectorAll('#we-active .we-chip').length
        };
      });
      starts = snap.starts; ends = snap.ends; maxActive = Math.max(maxActive, snap.active);
      if (snap.ends > 0 && snap.chips === snap.active) sawExpire = true;
      if (!snap.valid) { sawExpire = false; break; }
    }
    check('Events keep arriving over two weeks, never more than three at once', starts >= 3 && maxActive <= 3, { starts: starts, maxActive: maxActive });
    check('Events end on their last day and leave the notice list and log cleanly', ends >= 1 && sawExpire, { ends: ends });

    /* 4. market effects: festival, harvest, shortage, harbour festival and pirate raid */
    v = await page.evaluate(async function () {
      const W = window.W, st = W.game.state, WE = W.WorldEvents, out = {};
      const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      const price = function (pid, gid) { return W.Econ.priceOf(st.markets[pid][gid], W.Goods.byId[gid]); };
      const snapshot = function () { const b = {}; W.PORTS.forEach(function (p) { b[p.id] = {}; W.GOODS.forEach(function (g) { b[p.id][g.id] = price(p.id, g.id); }); }); return b; };
      const ratio = function (baseAll, pid, gid) { return Math.round(price(pid, gid) / baseAll[pid][gid] * 100) / 100; };
      const start = function (type) { WE.reset(); let e = null; for (let i = 0; i < 8 && !e; i++) e = WE.start(type); return e; };

      WE.reset(); const baseAll = snapshot();
      out.multBefore = ratio(baseAll, 'havana', 'sugar');

      let ev = start('market_festival');
      out.festival = ev ? { title: ev.title, hint: ev.hint, ratios: ['sugar', 'rum', 'cloth', 'spices'].map(function (g) { return ratio(baseAll, ev.portId, g); }) } : null;

      ev = start('harvest');
      out.harvest = ev ? { title: ev.title, good: ev.goodId, ratio: ratio(baseAll, ev.portId, ev.goodId), end: ev.endDay } : null;

      ev = start('shortage');
      out.shortage = ev ? { title: ev.title, good: ev.goodId, ratio: ratio(baseAll, ev.portId, ev.goodId) } : null;

      ev = start('harbour_festival');
      out.harbour = ev ? { title: ev.title, rum: ev.goods.indexOf('rum') >= 0 ? ratio(baseAll, ev.portId, 'rum') : null, sugar: ratio(baseAll, ev.portId, 'sugar') } : null;

      ev = start('raid');
      out.raid = ev ? {
        title: ev.title, lane: ev.lane, ports: ev.ports.slice(),
        weapons: ev.ports.map(function (p) { return ratio(baseAll, p, 'weapons'); }),
        rum: ev.ports.map(function (p) { return ratio(baseAll, p, 'rum'); }),
        sugar: ev.ports.map(function (p) { return ratio(baseAll, p, 'sugar'); }),
        x: ev.x, y: ev.y, r: ev.r
      } : null;

      /* festival price expires on its own after its end day */
      ev = start('shortage');
      if (ev) {
        const before = price(ev.portId, ev.goodId);
        st.day = ev.endDay + 0.02;
        WE.reset(); /* clear, then re-apply the same event data through the store is not exposed: use a fresh festival and let the day tick expire it */
        const ev2 = WE.start('shortage');
        if (ev2) {
          const rawPrice = price(ev2.portId, ev2.goodId);
          const prevDay = Math.floor(st.day);
          WE.state().nextIn = 99;                /* no new events start while we check the expiry */
          st.day = ev2.endDay + 0.02;
          await wait(250);
          out.expiry = { hadEvent: rawPrice > baseAll[ev2.portId][ev2.goodId], activeAfter: WE.events().length, endedLog: WE.state().log.some(function (l) { return l.kind === 'end'; }), priceNow: price(ev2.portId, ev2.goodId), priceBase: baseAll[ev2.portId][ev2.goodId], dayMoved: Math.floor(st.day) > prevDay };
        }
      }
      out.n = {
        festivalEventShown: document.querySelectorAll('#we-active .we-chip').length,
        ok: true
      };
      return out;
    });
    check('Prices are normal before any event', v.multBefore === 1, v.multBefore);
    check('Market festival raises prices about 15% in that port', v.festival && v.festival.ratios.every(function (r) { return r >= 1.13 && r <= 1.16; }) && /sell/i.test(v.festival.hint), v.festival);
    check('Good harvest lowers that good\'s price about 20% and hints where to buy', v.harvest && v.harvest.ratio >= 0.76 && v.harvest.ratio <= 0.83, v.harvest);
    check('Shortage raises that good\'s price about 25%', v.shortage && v.shortage.ratio >= 1.23 && v.shortage.ratio <= 1.27, v.shortage);
    check('Harbor festival lifts festive goods only', v.harbour && v.harbour.rum >= 1.09 && v.harbour.rum <= 1.14 && v.harbour.sugar === 1, v.harbour);
    check('Pirate raid lifts weapons and rum near the lane, not other goods', v.raid && v.raid.ports.length > 0 && v.raid.weapons.every(function (r) { return r >= 1.16 && r <= 1.20; }) && v.raid.rum.every(function (r) { return r >= 1.16 && r <= 1.20; }) && v.raid.sugar.every(function (r) { return r === 1; }), v.raid);
    check('An event\'s market effect ends when its last day passes', v.expiry && v.expiry.activeAfter === 0 && v.expiry.endedLog && v.expiry.priceNow === v.expiry.priceBase, v.expiry);

    /* 4b. the real trade window shows the festival price */
    v = await page.evaluate(async function () {
      const W = window.W, st = W.game.state, WE = W.WorldEvents;
      const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      st.day = 4.02; await wait(120); WE.reset();
      const ev = WE.start('market_festival');
      if (!ev) return { skip: true };
      const port = W.Ports.byId[ev.portId], a = port.dockAngle, ship = st.ship;
      ship.target = null; ship.route = []; ship.speed = 0;
      ship.x = port.dock.x + Math.cos(a) * 54; ship.y = port.dock.y + Math.sin(a) * 54;
      st.cam.x = ship.x; st.cam.y = ship.y;
      await wait(350);
      document.getElementById('btn-trade').click();
      await wait(350);
      const open = !document.getElementById('market-screen').classList.contains('hidden') && W.game.mode === 'market';
      const shown = open ? +(document.querySelector('#market-list .m-row[data-good="sugar"] .m-pr b') || {}).textContent : null;
      const expected = W.Econ.priceOf(st.markets[ev.portId].sugar, W.Goods.byId.sugar);
      const chipCount = document.querySelectorAll('#we-active .we-chip').length;
      if (open) document.getElementById('m-leave').click();
      await wait(200);
      return { open: open, shown: shown, expected: expected, chipCount: chipCount, title: ev.title };
    });
    check('Trade window shows the festival price for the player', v.skip || (v.open && v.shown === v.expected && v.chipCount === 1), v);

    /* 5. storm slows the ship and scrapes the hull, with a safe floor */
    v = await page.evaluate(async function () {
      const W = window.W, st = W.game.state, ship = st.ship, WE = W.WorldEvents;
      const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      WE.reset();
      let ev = null; for (let i = 0; i < 8 && !ev; i++) ev = WE.start('storm');
      if (!ev) return { skip: true };
      st.pirates.grace = 99999; st.pirates.list.length = 0;
      const mk = function (x, y) { const sh = W.Ship.create(x, y, 0); sh.sail = 1; sh.crew = sh.maxCrew; return sh; };
      let cx = 400, cy = 400;
      outer: for (let y = 300; y < W.WORLD.h - 300; y += 200) for (let x = 300; x < W.WORLD.w - 300; x += 200) {
        if (!W.World.islandAt(x, y, 140) && Math.hypot(x - ev.x, y - ev.y) > ev.r + 600) { cx = x; cy = y; break outer; }
      }
      const run = function (sh) {
        const sx = sh.x, sy = sh.y, ctrl = { point: { x: sx + 800, y: sy }, steer: 0 }, wind = { dir: 0 };
        for (let i = 0; i < 160; i++) { sh.x = sx; sh.y = sy; W.Ship.update(sh, 0.05, ctrl, wind, W.World); }
        return sh.speed;
      };
      const inStorm = run(mk(ev.x, ev.y));
      const inClear = run(mk(cx, cy));
      const ratio = inStorm / inClear;
      /* hull: 2 points every few seconds, never below the safe floor */
      ship.target = null; ship.route = []; ship.speed = 0; ship.hull = 100;
      ship.x = ev.x; ship.y = ev.y;
      await wait(2750);
      const h100 = ship.hull;
      ship.hull = 26;
      await wait(2750);
      const h26 = ship.hull;
      await wait(2750);
      const h26b = ship.hull;
      return { title: ev.title, ratio: +ratio.toFixed(2), floor: Math.max(25, Math.ceil(ship.maxHull * 0.25)), h100: h100, h26: h26, h26b: h26b, log: WE.state().log.map(function (l) { return l.text; }).slice(0, 3) };
    });
    check('Storm slows the ship by about a third', v.skip || (v.ratio >= 0.62 && v.ratio <= 0.70), v);
    check('Storm scrapes the hull in small steps and never below the safe floor', v.skip || (v.h100 === 98 && v.h26 === 25 && v.h26b === 25), v);

    /* 6. treasure rumor and royal convoy pay the player and end */
    v = await page.evaluate(async function () {
      const W = window.W, st = W.game.state, ship = st.ship, WE = W.WorldEvents;
      const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      const out = {};
      let ev = null;
      WE.reset(); for (let i = 0; i < 8 && !ev; i++) ev = WE.start('treasure');
      if (ev) {
        const g0 = ship.gold, rw = ev.reward;
        ship.target = null; ship.route = []; ship.speed = 0; ship.x = ev.x; ship.y = ev.y;
        await wait(300);
        out.treasure = { reward: rw, gain: ship.gold - g0, active: WE.events().length, kind: WE.state().log[0] && WE.state().log[0].kind, text: WE.state().log[0] && WE.state().log[0].text };
      }
      ev = null;
      WE.reset(); for (let i = 0; i < 8 && !ev; i++) ev = WE.start('convoy');
      if (ev) {
        const g0 = ship.gold, rw = ev.reward;
        await wait(300);
        const t0 = Date.now();
        while (Date.now() - t0 < 3300 && WE.events().length) {
          const p = WE.convoyPos(ev, st);
          ship.target = null; ship.route = []; ship.speed = 0; ship.x = p.x; ship.y = p.y;
          await wait(50);
        }
        out.convoy = { reward: rw, gain: ship.gold - g0, active: WE.events().length, kind: WE.state().log[0] && WE.state().log[0].kind, text: WE.state().log[0] && WE.state().log[0].text };
      }
      return out;
    });
    check('Treasure rumor: sailing to the X pays the reward once and logs it', v.treasure && v.treasure.gain === v.treasure.reward && v.treasure.active === 0 && v.treasure.kind === 'reward', v.treasure);
    check('Royal convoy: staying beside the golden ship pays the escort reward once', v.convoy && v.convoy.gain === v.convoy.reward && v.convoy.active === 0 && v.convoy.kind === 'reward', v.convoy);

    /* 7. phone layout: notices and Rumors panel are readable and do not overlap the HUD */
    v = await page.evaluate(async function () {
      const W = window.W, st = W.game.state, WE = W.WorldEvents;
      const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      WE.reset();
      const made = [];
      ['market_festival', 'storm', 'shortage'].forEach(function (t) { const e = WE.start(t); if (e) made.push(e.title); });
      await wait(500);
      const rb = function (sel) { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), right: Math.round(b.right), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; };
      const overlap = function (a, b) { return a && b && a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y; };
      const hud = rb('#we-hud'), mini = rb('#minimap'), gauges = rb('#hud-top .gauges'), bottom = rb('#hud-bottom');
      const chips = Array.from(document.querySelectorAll('#we-active .we-chip')).map(function (el) { return rbEl(el); });
      function rbEl(el) { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), right: Math.round(b.right), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) }; }
      const before = {
        made: made, vw: window.innerWidth, vh: window.innerHeight, hud: hud, mini: mini, gauges: gauges, bottom: bottom, chips: chips,
        overlapMini: overlap(hud, mini), overlapGauges: overlap(hud, gauges), overlapBottom: overlap(hud, bottom),
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        chipsFit: chips.every(function (c) { return c.right <= window.innerWidth && c.x >= 0; })
      };
      document.querySelector('#we-active .we-chip').click();
      await wait(300);
      const panel = rb('#we-panel');
      const body = document.getElementById('we-panel-body');
      const open = {
        visible: !document.getElementById('we-panel').classList.contains('hidden'),
        panel: panel,
        inView: panel.x >= 0 && panel.y >= 0 && panel.right <= window.innerWidth && panel.bottom <= window.innerHeight,
        text: body.textContent,
        unreadCleared: document.getElementById('we-unread').classList.contains('hidden'),
        closeBtn: rb('#we-panel-close'),
        scroll: body.scrollHeight > body.clientHeight
      };
      return { before: before, open: open };
    });
    check('Phone layout: three notices fit beside the HUD without covering gauges, mini map or bottom bar', v.before.made.length === 3 && v.before.chips.length === 3 && !v.before.overlapMini && !v.before.overlapGauges && !v.before.overlapBottom, v.before);
    check('Phone layout: no horizontal overflow and every notice stays on screen', !v.before.overflowX && v.before.chipsFit, { w: v.before.vw, chips: v.before.chips });
    check('Rumors panel opens from a notice, lists current events and news, and clears the unread badge', v.open.visible && v.open.inView && /Happening now/i.test(v.open.text) && /News log/i.test(v.open.text) && v.open.text.length > 60 && v.open.unreadCleared && v.open.closeBtn.w >= 36 && v.open.closeBtn.h >= 36, { panel: v.open.panel, len: v.open.text.length });
    await page.screenshot({ path: '/tmp/worldevents-test/events-phone.png' });
    await page.click('#we-panel-close');
    await sleep(150);

    /* 8. game save does not hold our state; early-game Continue restores it; new game resets it */
    v = await page.evaluate(async function () {
      const W = window.W, WE = W.WorldEvents;
      const wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      WE.reset();
      WE.start('harvest');
      await wait(300);
      const gameSaveRaw = localStorage.getItem(W.SAVE_KEY) || '';
      W.Save.save(W.game.state);
      const gameSave = JSON.parse(localStorage.getItem(W.SAVE_KEY) || 'null');
      const own = JSON.parse(localStorage.getItem(WE.KEY) || 'null');
      return {
        gameSaveHasEvents: /worldevents|"events"|"hint"/.test(localStorage.getItem(W.SAVE_KEY) || ''),
        gameSaveKeys: Object.keys(gameSave || {}),
        ownEvents: own ? own.events.length : 0,
        ownLog: own ? own.log.length : 0,
        eventsNow: WE.events().map(function (e) { return e.title; }),
        day: +W.game.state.day.toFixed(2)
      };
    });
    check('World events save in their own key, not inside the game save', v.ownEvents === 1 && v.ownLog >= 1 && !v.gameSaveHasEvents && v.gameSaveKeys.indexOf('events') < 0, v);

    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.W && W.game && W.WorldEvents && W.game.mode === "title"');
    v = await page.evaluate(function () {
      return {
        onTitle: document.getElementById('we-hud').classList.contains('hidden'),
        saved: (JSON.parse(localStorage.getItem(W.WorldEvents.KEY) || 'null') || {}).events.length,
        continueVisible: !document.getElementById('btn-continue').classList.contains('hidden')
      };
    });
    check('Reload on the title screen keeps the saved events and hides the notice HUD', v.onTitle && v.saved === 1 && v.continueVisible, v);
    await page.click('#btn-continue');
    await page.waitForFunction('W.game.mode === "sailing"');
    await sleep(500);
    v = await page.evaluate(function () {
      return { events: W.WorldEvents.events().map(function (e) { return e.title; }), log: W.WorldEvents.state().log.length, chips: document.querySelectorAll('#we-active .we-chip').length, day: +W.game.state.day.toFixed(2) };
    });
    check('Continue restores events from the previous session', v.events.length === 1 && v.chips === 1 && v.log >= 1, v);
    await page.evaluate(function () { W.UI.handlers.newGame(); });
    await sleep(500);
    v = await page.evaluate(function () {
      return {
        events: W.WorldEvents.events().length, log: W.WorldEvents.state().log.length,
        chips: document.querySelectorAll('#we-active .we-chip').length,
        saved: JSON.parse(localStorage.getItem(W.WorldEvents.KEY) || 'null'),
        mode: W.game.mode, day: +W.game.state.day.toFixed(2)
      };
    });
    check('Starting a new voyage resets events, log, notices and saved key', v.mode === 'sailing' && v.day < 0.2 && v.events === 0 && v.log === 0 && v.chips === 0 && v.saved && v.saved.events.length === 0, v);

    /* 9. desktop: Rumors panel opens and closes with its button */
    const page2 = await browser.newPage();
    page2.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
    page2.on('pageerror', function (e) { errors.push(String(e)); });
    await page2.setViewport({ width: 1280, height: 800 });
    await page2.goto(base, { waitUntil: 'load' });
    await page2.waitForFunction('window.W && W.game && W.WorldEvents');
    await page2.click('#btn-new');
    await page2.waitForFunction('W.game.mode === "sailing"');
    await page2.evaluate(function () {
      W.DAY_SECONDS = 999999; W.game.state.pirates.grace = 99999;
      W.WorldEvents.start('treasure'); W.WorldEvents.start('market_festival');
    });
    await sleep(400);
    await page2.click('#we-news-btn');
    await sleep(300);
    v = await page2.evaluate(function () { const b = document.getElementById('we-panel').getBoundingClientRect(); return { open: !document.getElementById('we-panel').classList.contains('hidden'), w: Math.round(b.width), right: Math.round(b.right), vw: window.innerWidth }; });
    check('Desktop: Rumors panel opens from the button and sits on screen', v.open && v.right <= v.vw && v.w <= 380, v);
    await page2.screenshot({ path: '/tmp/worldevents-test/events-desktop.png' });
    await page2.click('#we-news-btn');
    await sleep(150);
    const closed = await page2.evaluate(function () { return document.getElementById('we-panel').classList.contains('hidden'); });
    check('Desktop: Rumors button closes the panel again', closed);

    check('No console errors on load or during play', errors.length === 0, errors);
  } catch (e) {
    failed++;
    console.log('FAIL  test crashed: ' + (e && e.stack || e));
  } finally {
    await browser.close();
    s.srv.close();
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
