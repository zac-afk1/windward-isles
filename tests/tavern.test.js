/* Headless browser test for the Tavern & Crew feature.
   Run: NODE_PATH=<path to node_modules with puppeteer> node tests/tavern.test.js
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
    await page.waitForFunction('window.W && W.game && W.UI && W.Tavern');

    /* 1. start a new game */
    await page.click('#btn-new');
    await page.waitForFunction('W.game.mode === "sailing"');
    const start = await page.evaluate(function () {
      return { crew: W.game.state.ship.crew, gold: W.game.state.ship.gold, morale: W.Tavern.state.morale, officers: W.Tavern.state.officers.length };
    });
    check('new game starts with fresh tavern state', start.crew === 20 && start.gold === 1000 && start.morale === 70 && start.officers === 0, start);

    /* 2. dock at Port Royal via the trade button */
    await page.evaluate(function () { W.game.nearPort = W.Ports.byId.port_royal; });
    await page.click('#btn-trade');
    await page.waitForFunction('W.game.mode === "market" && W.game.state.docked === "port_royal"');
    const btn = await page.$('#btn-tavern-crew');
    check('Tavern button appears when docked', !!btn && await page.evaluate(function () {
      const b = document.getElementById('btn-tavern-crew');
      const r = b.getBoundingClientRect();
      return r.width > 40 && r.height >= 44 && !b.closest('.hidden');
    }));

    /* 3. open the panel */
    await page.click('#btn-tavern-crew');
    await page.waitForFunction('W.Tavern.isOpen()');
    check('tavern panel opens', await page.evaluate(function () {
      return !document.getElementById('tavern-screen').classList.contains('hidden');
    }));

    /* 4. hire crew with gold */
    await page.evaluate(function () { document.querySelector('#tavern-screen [data-act="hire"][data-n="1"]').click(); });
    let v = await page.evaluate(function () { return { crew: W.game.state.ship.crew, gold: W.game.state.ship.gold }; });
    check('Hire 1 adds a sailor and costs 14 gold', v.crew === 21 && v.gold === 986, v);

    /* 5. buy a round raises morale */
    await page.evaluate(function () { document.querySelector('#tavern-screen [data-act="round"]').click(); });
    v = await page.evaluate(function () {
      return { morale: W.Tavern.state.morale, gold: W.game.state.ship.gold, label: W.Tavern.moraleLevel().label,
        face: document.querySelector('.tav-face').textContent, stars: document.querySelector('.tav-stars').textContent };
    });
    check('Buy a round raises morale by 20 and shows a face and stars', v.morale === 90 && v.label === 'Happy' && v.stars.indexOf('★★★★★') === 0 && v.face.length > 0, v);
    const roundCost = 10 + 21 * 2;
    check('Round costs 10 + 2 per sailor', v.gold === 986 - roundCost, v);

    /* 6. hear a rumor that names a real port and real good */
    await page.evaluate(function () { document.querySelector('#tavern-screen [data-act="rumor"]').click(); });
    v = await page.evaluate(function () {
      const r = W.Tavern.state.rumor;
      const quote = document.querySelector('.tav-quote') ? document.querySelector('.tav-quote').textContent : '';
      return {
        rumor: r, quote: quote,
        realPort: !!(r && W.Ports.byId[r.portId]), realGood: !!(r && W.Goods.byId[r.goodId]),
        portName: r && W.Ports.byId[r.portId] ? W.Ports.byId[r.portId].name : '',
        goodName: r && W.Goods.byId[r.goodId] ? W.Goods.byId[r.goodId].name.toLowerCase() : ''
      };
    });
    check('Rumor names a real port and a real good', v.realPort && v.realGood && v.quote.indexOf(v.portName) >= 0 && v.quote.toLowerCase().indexOf(v.goodName) >= 0, v);

    /* 7. officers are locked at start, then unlock with gold */
    let locked = await page.evaluate(function () {
      return document.querySelectorAll('#tavern-screen [data-act="officer"]').length;
    });
    check('Officers are locked for a new captain', locked === 0, locked);
    await page.evaluate(function () { W.game.state.ship.gold = 6000; W.Tavern.render(); });
    const officerBtns = await page.evaluate(function () { return document.querySelectorAll('#tavern-screen [data-act="officer"]').length; });
    check('Officers unlock when the captain gets rich', officerBtns === 4, officerBtns);

    /* 8. hire Boatswain and check the repair discount */
    await page.evaluate(function () { document.querySelector('#tavern-screen [data-act="officer"][data-id="boatswain"]').click(); });
    v = await page.evaluate(function () { return { gold: W.game.state.ship.gold, has: W.Tavern.hasOfficer('boatswain'), badge: !!document.querySelector('.tav-badge') }; });
    check('Boatswain signs on for 250 gold', v.has && v.gold === 5750 && v.badge, v);
    await page.evaluate(function () { W.game.state.ship.hull = 50; W.UI.refreshMarket(W.game.state); W.Tavern.render(); });
    const goldBefore = await page.evaluate(function () { return W.game.state.ship.gold; });
    await page.evaluate(function () { document.getElementById('btn-repairfull').click(); });
    v = await page.evaluate(function () { return { hull: W.game.state.ship.hull, gold: W.game.state.ship.gold }; });
    check('Boatswain makes repairs cost 25% less (50 hull costs 75)', v.hull === 100 && goldBefore - v.gold === 75, { before: goldBefore, after: v });

    /* 9. hire Quartermaster and check the colonial sale bonus */
    await page.evaluate(function () { document.querySelector('#tavern-screen [data-act="officer"][data-id="quartermaster"]').click(); });
    v = await page.evaluate(function () {
      const st = W.game.state, ship = st.ship;
      const g = W.Goods.byId.spices;
      ship.cargo = { spices: 10 };
      ship.cost = {};
      W.UI.refreshMarket(st);
      const ps = st.markets.port_royal.spices;
      const quote = W.Econ.quoteSell(ps, g, 10);
      return { gold: ship.gold, quote: quote, has: W.Tavern.hasOfficer('quartermaster') };
    });
    check('Quartermaster signs on for 450 gold', v.has && v.gold === 5750 - 450 + 0, { gold: v.gold });
    await page.evaluate(function () {
      document.querySelector('#market-list .m-row[data-good="spices"] button[data-a="sell"]').click();
    });
    const afterSell = await page.evaluate(function () { return { gold: W.game.state.ship.gold, toast: document.getElementById('toast').textContent }; });
    const expectedBonus = Math.round(v.quote * 0.10);
    check('Quartermaster adds 10% on colonial sales', afterSell.gold - v.gold === v.quote + expectedBonus && /Quartermaster/.test(afterSell.toast), { delta: afterSell.gold - v.gold, expect: v.quote + expectedBonus, toast: afterSell.toast });

    /* 10. hire Gunner and Navigator */
    await page.evaluate(function () {
      document.querySelector('#tavern-screen [data-act="officer"][data-id="gunner"]').click();
      document.querySelector('#tavern-screen [data-act="officer"][data-id="navigator"]').click();
    });
    v = await page.evaluate(function () {
      return { hasG: W.Tavern.hasOfficer('gunner'), hasN: W.Tavern.hasOfficer('navigator'), officers: W.Tavern.state.officers.slice() };
    });
    check('Gunner and Navigator sign on', v.hasG && v.hasN && v.officers.length === 4, v);

    /* 11. styled for a phone: big touch targets */
    v = await page.evaluate(function () {
      const btns = Array.prototype.slice.call(document.querySelectorAll('#tavern-screen button'));
      const minH = Math.min.apply(null, btns.map(function (b) { return b.getBoundingClientRect().height; }));
      const panel = document.querySelector('.tav-panel').getBoundingClientRect();
      const overflowX = document.documentElement.scrollWidth > window.innerWidth + 1;
      return { minH: minH, panelW: Math.round(panel.width), panelH: Math.round(panel.height), overflowX: overflowX, w: window.innerWidth, h: window.innerHeight };
    });
    check('Phone layout: no horizontal overflow, buttons at least 44px tall', !v.overflowX && v.minH >= 44 && v.panelW <= 390, v);
    await page.screenshot({ path: '/tmp/tavtest/tavern-phone.png' });

    /* 12. state saves to its own localStorage key and resets on a new game */
    v = await page.evaluate(function () {
      return { raw: localStorage.getItem(W.Tavern.KEY), saved: JSON.parse(localStorage.getItem(W.Tavern.KEY) || '{}') };
    });
    check('Tavern saves to its own localStorage key', !!v.raw && v.saved.morale === 90 && v.saved.officers.length === 4, v.saved);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.W && W.game && W.Tavern');
    v = await page.evaluate(function () { return { morale: W.Tavern.state.morale, officers: W.Tavern.state.officers.length }; });
    check('Tavern state loads back from its own key', v.morale === 90 && v.officers === 4, v);
    await page.click('#btn-new');
    await page.waitForFunction('W.game.mode === "sailing"');
    v = await page.evaluate(function () { return { morale: W.Tavern.state.morale, officers: W.Tavern.state.officers.length, stored: localStorage.getItem(W.Tavern.KEY) }; });
    check('New voyage resets tavern state', v.morale === 70 && v.officers === 0 && !v.stored, v);

    /* 13. crew size and morale affect sailing speed */
    v = await page.evaluate(function () {
      const ship = W.game.state.ship;
      ship.crew = 20;
      const low = W.Ship.crewFactor(ship);
      ship.crew = ship.maxCrew;
      W.Tavern.state.morale = 90;
      const high = W.Ship.crewFactor(ship);
      W.Tavern.state.morale = 10;
      const sad = W.Ship.crewFactor(ship);
      W.Tavern.state.morale = 70;
      return { low: low, high: high, sad: sad };
    });
    check('Full, happy crew sails faster; very unhappy crew sails slower', v.high > 1.04 && v.sad < 0.94 && v.high > v.low, v);

    /* 14. gunner reload bonus during sailing, navigator early warning */
    await page.evaluate(function () {
      const st = W.game.state, ship = st.ship;
      ship.x = 2000; ship.y = 1800; ship.speed = 0; ship.crew = ship.maxCrew;
      W.Tavern.state.morale = 90;
      st.pirates.grace = 999; st.pirates.list.length = 0;
      ship.gold = 9000;
      /* re-hire all officers after the new-game reset */
      W.Tavern.state.officers = ['boatswain', 'gunner', 'quartermaster', 'navigator'];
      W.Tavern.state.unlocked = { boatswain: true, gunner: true, quartermaster: true, navigator: true };
    });
    /* navigator: put a pirate 900 away in open water */
    await page.evaluate(function () {
      const st = W.game.state, ship = st.ship;
      let placed = false;
      for (let a = 0; a < 24 && !placed; a++) {
        const ang = a * Math.PI / 12;
        const x = ship.x + Math.cos(ang) * 900, y = ship.y + Math.sin(ang) * 900;
        if (x < 150 || y < 150 || x > W.WORLD.w - 150 || y > W.WORLD.h - 150) continue;
        if (W.World.islandAt(x, y, 80)) continue;
        if (W.Pirates.inPortWater({ ship: { x: x, y: y } })) continue;
        st.pirates.list.push({ id: 99, name: 'Test Gull', x: x, y: y, heading: 0, speed: 0, power: 12, state: 'patrol', cooldown: 0, chaseT: 0, stuckT: 0, wp: null, hot: false });
        placed = true;
      }
      window.__navPlaced = placed;
    });
    const navPlaced = await page.evaluate(function () { return window.__navPlaced; });
    if (navPlaced) {
      await new Promise(function (r) { setTimeout(r, 250); });
      v = await page.evaluate(function () { return document.getElementById('toast').textContent; });
      check('Navigator calls out a far-off pirate', /Navigator/.test(v) && /Test Gull/.test(v), v);
      await page.evaluate(function () { W.game.state.pirates.list.length = 0; });
    } else {
      check('Navigator calls out a far-off pirate', false, 'no open water spot found');
    }
    /* gunner: start a real battle in open water and measure reload speed */
    await page.evaluate(function () {
      const st = W.game.state;
      st.pirates.list.length = 0;
      st.pirates.coopT = 0;
      window.__p = { id: 500, name: 'Test Wolf', x: st.ship.x + 300, y: st.ship.y, heading: Math.PI, speed: 0, power: 12, state: 'patrol', cooldown: 0, chaseT: 0, stuckT: 0, wp: null, hot: false };
      window.__started = W.Battle.start(st, window.__p);
      if (window.__started.ok) W.game.battle.reload = 1.5;
    });
    const started = await page.evaluate(function () { return window.__started; });
    if (started && started.ok) {
      const t0 = await page.evaluate(function () { return { r: W.game.battle.reload, t: performance.now() }; });
      await new Promise(function (r) { setTimeout(r, 600); });
      const t1 = await page.evaluate(function () {
        const b = W.game.battle;
        const out = { r: b ? b.reload : null, t: performance.now() };
        if (b) { W.Battle.abort(W.game.state); W.game.state.pirates.list.length = 0; }
        return out;
      });
      const elapsed = (t1.t - t0.t) / 1000;
      const drop = t0.r - t1.r;
      check('Gunner speeds up cannon reloads', t1.r !== null && drop > elapsed * 1.12, { elapsed: elapsed, drop: drop, rate: drop / elapsed });
    } else {
      check('Gunner speeds up cannon reloads', false, started);
    }
    await page.evaluate(function () { W.game.state.pirates.grace = 999; W.game.state.pirates.list.length = 0; if (W.game.battle) W.Battle.abort(W.game.state); });

    /* 15. desktop screenshot with panel open */
    const page2 = await browser.newPage();
    page2.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
    page2.on('pageerror', function (e) { errors.push(String(e)); });
    await page2.setViewport({ width: 1280, height: 800 });
    await page2.goto(base, { waitUntil: 'load' });
    await page2.waitForFunction('window.W && W.game && W.Tavern');
    await page2.click('#btn-new');
    await page2.waitForFunction('W.game.mode === "sailing"');
    await page2.evaluate(function () {
      W.game.nearPort = W.Ports.byId.port_royal;
      W.game.state.ship.gold = 4000;
    });
    await page2.click('#btn-trade');
    await page2.waitForFunction('W.game.mode === "market"');
    await page2.click('#btn-tavern-crew');
    await page2.waitForFunction('W.Tavern.isOpen()');
    await page2.evaluate(function () { W.Tavern.render(); });
    await page2.screenshot({ path: '/tmp/tavtest/tavern-desktop.png' });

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
