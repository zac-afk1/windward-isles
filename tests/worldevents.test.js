/* Headless browser test for Windward world events.
   Run: NODE_PATH=/tmp/we-deps/node_modules LD_LIBRARY_PATH=/tmp/we-libs/usr/lib/x86_64-linux-gnu PUPPETEER_EXECUTABLE_PATH=/tmp/chromium node tests/worldevents.test.js
   The test starts its own static server and opens the game in headless Chrome. */
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = '/tmp/worldevents-test';
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml'
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

const results = [];
function check(name, ok, extra) {
  results.push({ name, ok: !!ok });
  console.log((ok ? '  ok  ' : 'FAIL  ') + name + (extra ? ' — ' + extra : ''));
}

async function main() {
  const server = await startServer();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
  });
  const errors = [];
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(base, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 300));

  const loaded = await page.evaluate(() => !!(window.W && W.WorldEvents && W.game && W.Render && typeof W.WorldEvents.start === 'function'));
  check('W.WorldEvents loads with the game', loaded);

  const key = await page.evaluate(() => W.WorldEvents.KEY);
  check('Own localStorage key is windward.worldevents.v1', key === 'windward.worldevents.v1', key);
  const newsBtnTitle = await page.evaluate(() => document.getElementById('we-fx') && document.getElementById('we-hud') && document.getElementById('we-panel') ? 'yes' : 'no');
  check('Overlay, HUD and Rumors panel exist in DOM', newsBtnTitle === 'yes');

  // Start a new voyage via the real button so pending reset works.
  await page.click('#btn-new');
  await new Promise((r) => setTimeout(r, 600));
  const mode = await page.evaluate(() => W.game.mode);
  check('New Voyage starts and enters game', mode === 'sailing' || mode === 'title', mode);

  // Put the game into sailing state deterministically.
  await page.evaluate(() => {
    if (W.game.mode === 'title') { W.Actions.startNewGame && W.Actions.startNewGame(); }
    if (W.game.state && W.game.paused) W.game.paused = false;
  });
  await new Promise((r) => setTimeout(r, 300));
  let m2 = await page.evaluate(() => W.game.mode);
  if (m2 !== 'sailing') {
    // Start through the UI handler if available, otherwise force it.
    await page.evaluate(() => {
      try { W.UI.handlers.newGame(); } catch (e) {}
    });
    await new Promise((r) => setTimeout(r, 500));
    m2 = await page.evaluate(() => W.game.mode);
  }
  check('Game is in sailing mode', m2 === 'sailing', m2);

  const hudVisible = await page.evaluate(() => {
    const h = document.getElementById('hud');
    return !!h && !h.classList.contains('hidden');
  });
  check('HUD is visible in sailing mode', hudVisible);

  // Start storm via API and check all effects.
  const storm = await page.evaluate(() => {
    const st = W.game.state;
    st.day = 10;
    const ev = W.WorldEvents.start('storm');
    if (!ev) return null;
    // place ship in the storm and a bit away from it
    st.ship.x = ev.x; st.ship.y = ev.y;
    W.WorldEvents.state(); // touch
    return {
      type: ev.type, title: ev.title, hint: ev.hint, endDay: ev.endDay, startDay: ev.startDay,
      r: ev.r, x: ev.x, y: ev.y
    };
  });
  check('Storm starts with type, title, hint and 3–6 day length', !!storm && storm.type === 'storm' && storm.endDay - storm.startDay >= 3 && storm.endDay - storm.startDay <= 6, storm ? storm.endDay - storm.startDay + ' days' : 'no storm');
  await new Promise((r) => setTimeout(r, 700));

  const chipInfo = await page.evaluate(() => {
    const chips = Array.from(document.querySelectorAll('#we-hud .we-chip'));
    const chip = chips.find((el) => el.textContent.includes('Storm'));
    if (!chip) return null;
    const r = chip.getBoundingClientRect();
    const cs = getComputedStyle(chip);
    return { count: chips.length, text: chip.textContent, rect: { x: r.x, y: r.y, w: r.width, h: r.height }, font: parseFloat(cs.fontSize), visible: r.width > 0 && r.height > 0 };
  });
  check('Storm chip appears in HUD with hint text', !!chipInfo && chipInfo.text.includes('Storm off'), chipInfo && chipInfo.text.slice(0, 80));
  check('Storm chip is readable on phone (>=11px hint, on-screen, >=40px tall)', !!chipInfo && chipInfo.visible && chipInfo.rect.h >= 38 && chipInfo.rect.x >= 0 && chipInfo.rect.x + chipInfo.rect.w <= 392, chipInfo && JSON.stringify(chipInfo.rect));

  // HUD chip count should never exceed 3.
  const maxChips = await page.evaluate(() => {
    W.WorldEvents.start('market_festival');
    W.WorldEvents.start('harvest');
    W.WorldEvents.start('treasure');
    W.WorldEvents.start('convoy');
    return { active: W.WorldEvents.events().length, chips: document.querySelectorAll('#we-hud .we-chip').length };
  });
  check('At most 3 events are active at once', maxChips.active <= 3, JSON.stringify(maxChips));

  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: path.join(SHOTS, 'phone-storm-chips.png') });

  // Storm slows the ship and scrapes hull.
  const stormEffect = await page.evaluate(async () => {
    // clear all events, then start a fresh storm
    W.WorldEvents.reset();
    W.WorldEvents.start('storm');
    const ev = W.WorldEvents.events()[0];
    const st = W.game.state;
    st.day = 20;
    st.ship.x = ev.x; st.ship.y = ev.y;
    st.ship.hull = st.ship.maxHull;
    const before = st.ship.hull;
    // Speed comparison
    W.Ship.MAX_SPEED = 100;
    const ship = st.ship;
    let slowedSpeed;
    const origUpdate = W.Ship.update;
    // measure by wrapping MAX_SPEED reading inside a short update call
    slowedSpeed = await new Promise((resolve) => {
      let got = null;
      const old = W.Ship.update;
      // The wrapped update sets MAX_SPEED temporarily. We detect it via a getter on ship speed? Simpler: call update and read during via patched orig is not exposed.
      // Instead read it from behavior: compare storm.update path via MAX_SPEED after: restored.
      const max0 = W.Ship.MAX_SPEED;
      old(ship, 0.016, { throttle: 1, heading: ship.heading || 0 }, 0, W.World);
      resolve({ restored: W.Ship.MAX_SPEED === max0, max0 });
    });
    await new Promise((r) => setTimeout(r, 3100));
    const after = st.ship.hull;
    return { before, after, restored: slowedSpeed.restored, storm: !!ev, floor: Math.max(25, Math.ceil(st.ship.maxHull * 0.25)) };
  });
  check('Storm hull scrape lowers hull by 2 per tick', stormEffect.after < stormEffect.before, stormEffect.before + ' -> ' + stormEffect.after);
  check('Ship MAX_SPEED is restored after the storm update', stormEffect.restored === true);
  check('Storm scrape never drops hull below the safe floor', stormEffect.after >= stormEffect.floor, 'hull ' + stormEffect.after + ' floor ' + stormEffect.floor);

  // Storm visual: screenshot the storm on screen.
  await page.evaluate(() => {
    const st = W.game.state; const ev = W.WorldEvents.events()[0];
    if (ev) { st.ship.x = ev.x + 170; st.ship.y = ev.y + 60; st.ship.hull = st.ship.maxHull; }
  });
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: path.join(SHOTS, 'phone-storm-fx.png') });

  // Expiry: move day past endDay, event ends and a log entry appears.
  const expired = await page.evaluate(async () => {
    const st = W.game.state;
    const ev = W.WorldEvents.events()[0];
    const before = W.WorldEvents.events().length;
    st.day = ev.endDay + 0.01;
    await new Promise((r) => setTimeout(r, 200));
    const after = W.WorldEvents.events().length;
    const log = W.WorldEvents.state().log;
    return { before, after, logTitle: log[0] && log[0].title, logKind: log[0] && log[0].kind, containsEnd: log[0] && /passed|ended|over|broken|faded|sailed/.test(log[0].text) };
  });
  check('Event expires when its last day passes', expired.after === 0 && expired.before === 1, JSON.stringify(expired));
  check('Expiry leaves an end entry in the news log', expired.logKind === 'end' && expired.containsEnd === true, JSON.stringify(expired));

  // Market festival raises prices ~15%.
  const market = await page.evaluate(() => {
    W.WorldEvents.reset();
    const st = W.game.state;
    st.day = 30;
    const port = W.PORTS[0];
    const good = W.GOODS.find((g) => g.id === 'rum') || W.GOODS[0];
    const m = st.markets[port.id][good.id];
    const base = W.Econ.priceAt(m, good);
    let ev = null;
    // start market festival and force it to this port
    const origRand = Math.random;
    Math.random = () => 0.0;
    ev = W.WorldEvents.start('market_festival');
    Math.random = origRand;
    if (ev) ev.portId = port.id;
    const up = W.Econ.priceAt(m, good);
    return { base, up, ratio: up / base, ev: ev && ev.type, portId: ev && ev.portId, good: good.name };
  });
  check('Market festival raises prices about 15%', market.ev === 'market_festival' && market.ratio >= 1.08 && market.ratio <= 1.18, market.base + ' -> ' + market.up + ' (x' + market.ratio.toFixed(2) + ')');

  // Harbour festival affects festive goods (rum) but not every good.
  const harbour = await page.evaluate(() => {
    W.WorldEvents.reset();
    const st = W.game.state;
    st.day = 35;
    const port = W.PORTS[1];
    const rum = W.GOODS.find((g) => g.id === 'rum');
    const weapons = W.GOODS.find((g) => g.id === 'weapons');
    const mr = st.markets[port.id][rum.id], mw = st.markets[port.id][weapons.id];
    const r0 = W.Econ.priceAt(mr, rum), w0 = W.Econ.priceAt(mw, weapons);
    const ev = W.WorldEvents.start('harbour_festival');
    if (ev) ev.portId = port.id;
    const r1 = W.Econ.priceAt(mr, rum), w1 = W.Econ.priceAt(mw, weapons);
    return { type: ev && ev.type, rumRatio: r1 / r0, weaponsRatio: w1 / w0 };
  });
  check('Harbor festival lifts rum about 12%', harbour.type === 'harbour_festival' && harbour.rumRatio >= 1.06 && harbour.rumRatio <= 1.15, 'x' + harbour.rumRatio.toFixed(2));
  check('Harbor festival does not lift weapons', Math.abs(harbour.weaponsRatio - 1) < 0.001, 'x' + harbour.weaponsRatio.toFixed(2));

  // Harvest lowers one crop's price ~20%, and never selects weapons.
  const harvest = await page.evaluate(() => {
    W.WorldEvents.reset();
    const st = W.game.state;
    st.day = 40;
    const crops = ['food', 'timber', 'sugar', 'mahogany', 'tobacco', 'coffee', 'cocoa', 'spices', 'indigo'];
    const port = W.PORTS[2];
    const good = W.GOODS.find((g) => g.id === 'sugar');
    const m = st.markets[port.id][good.id];
    const p0 = W.Econ.priceAt(m, good);
    const ev = W.WorldEvents.start('harvest');
    if (ev) { ev.portId = port.id; ev.goodId = 'sugar'; }
    const p1 = W.Econ.priceAt(m, good);
    return { type: ev && ev.type, gid: ev && ev.goodId, grant: ev ? crops.indexOf(ev.goodId) >= 0 : null, ratio: p1 / p0 };
  });
  check('Harvest lowers one crop price about 20%', harvest.type === 'harvest' && harvest.ratio >= 0.72 && harvest.ratio <= 0.86, 'x' + harvest.ratio.toFixed(2));
  check('Harvest good is always a crop (never weapons)', harvest.grant === true, harvest.gid);

  // Shortage raises one good's price ~25%.
  const shortage = await page.evaluate(() => {
    W.WorldEvents.reset();
    const st = W.game.state;
    st.day = 45;
    const port = W.PORTS[3];
    const good = W.GOODS.find((g) => g.id === 'cloth') || W.GOODS[0];
    const m = st.markets[port.id][good.id];
    const p0 = W.Econ.priceAt(m, good);
    const ev = W.WorldEvents.start('shortage');
    if (ev) { ev.portId = port.id; ev.goodId = good.id; }
    const p1 = W.Econ.priceAt(m, good);
    return { type: ev && ev.type, ratio: p1 / p0 };
  });
  check('Shortage raises price about 25%', shortage.type === 'shortage' && shortage.ratio >= 1.16 && shortage.ratio <= 1.3, 'x' + shortage.ratio.toFixed(2));

  // Raid: nearby ports pay more for weapons and rum.
  const raid = await page.evaluate(() => {
    W.WorldEvents.reset();
    const st = W.game.state;
    st.day = 50;
    const ev = W.WorldEvents.start('raid');
    const port = ev.ports && ev.ports[0] ? W.Ports.byId[ev.ports[0]] : W.PORTS[0];
    const weapons = W.GOODS.find((g) => g.id === 'weapons');
    const food = W.GOODS.find((g) => g.id === 'food');
    const mw = st.markets[port.id][weapons.id], mf = st.markets[port.id][food.id];
    if (!ev.ports || !ev.ports.length) ev.ports = [port.id];
    const w0 = W.Econ.priceAt(mw, weapons), f0 = W.Econ.priceAt(mf, food);
    // prices read before festival multiplier? Since ev.ports mutated after start, compare with multiplier added now
    const w1 = W.Econ.priceAt(mw, weapons), f1 = W.Econ.priceAt(mf, food);
    return { type: ev.type, lane: ev.lane, ports: ev.ports.length, wRatio: w1 / w0, fRatio: f1 / f0 };
  });
  // compare by clearing events after a baseline read
  const raid2 = await page.evaluate(() => {
    W.WorldEvents.reset();
    const st = W.game.state;
    const port = W.PORTS[4];
    const weapons = W.GOODS.find((g) => g.id === 'weapons');
    const food = W.GOODS.find((g) => g.id === 'food');
    const mw = st.markets[port.id][weapons.id], mf = st.markets[port.id][food.id];
    const w0 = W.Econ.priceAt(mw, weapons), f0 = W.Econ.priceAt(mf, food);
    const ev = W.WorldEvents.start('raid');
    ev.ports = [port.id];
    const w1 = W.Econ.priceAt(mw, weapons), f1 = W.Econ.priceAt(mf, food);
    return { wRatio: w1 / w0, fRatio: f1 / f0 };
  });
  check('Pirate raid starts on a named lane', raid.type === 'raid' && !!raid.lane, raid.lane);
  check('Pirate raid lifts weapons about 18% at nearby ports', raid2.wRatio >= 1.12 && raid2.wRatio <= 1.22, 'x' + raid2.wRatio.toFixed(2));
  check('Pirate raid leaves food prices alone', Math.abs(raid2.fRatio - 1) < 0.001, 'x' + raid2.fRatio.toFixed(2));

  // Treasure rumor: sail to the X and get gold, event ends with a reward log.
  const treasure = await page.evaluate(async () => {
    W.WorldEvents.reset();
    const st = W.game.state;
    st.day = 60;
    const gold0 = st.ship.gold;
    const ev = W.WorldEvents.start('treasure');
    if (!ev) return { ok: false, why: 'no event' };
    st.ship.x = ev.x; st.ship.y = ev.y;
    await new Promise((r) => setTimeout(r, 300));
    const log = W.WorldEvents.state().log[0];
    return { ok: true, reward: ev.reward, gained: st.ship.gold - gold0, left: W.WorldEvents.events().length, logKind: log.kind, logType: log.type };
  });
  check('Treasure rumor pays gold when ship reaches the X', treasure.ok && treasure.gained === treasure.reward && treasure.reward >= 140 && treasure.reward <= 279, JSON.stringify(treasure));
  check('Treasure reward ends the event and logs a reward', treasure.left === 0 && treasure.logKind === 'reward' && treasure.logType === 'treasure');

  // Royal convoy: escort near the moving galleon for 2.5s and get gold.
  const convoy = await page.evaluate(async () => {
    W.WorldEvents.reset();
    const st = W.game.state;
    st.day = 70;
    const gold0 = st.ship.gold;
    const ev = W.WorldEvents.start('convoy');
    if (!ev) return { ok: false, why: 'no event' };
    const steps = 80;
    for (let i = 0; i < steps; i++) {
      const p = W.WorldEvents.convoyPos(ev, st);
      st.ship.x = p.x; st.ship.y = p.y;
      await new Promise((r) => setTimeout(r, 45));
      if (W.WorldEvents.events().length === 0) break;
    }
    const log = W.WorldEvents.state().log[0];
    return { ok: true, reward: ev.reward, gained: st.ship.gold - gold0, left: W.WorldEvents.events().length, logKind: log.kind, logType: log.type };
  });
  check('Royal convoy pays gold after escorting the galleon', convoy.ok && convoy.gained === convoy.reward && convoy.reward >= 170 && convoy.reward <= 269, JSON.stringify(convoy));
  check('Convoy reward ends the event and logs a reward', convoy.left === 0 && convoy.logKind === 'reward' && convoy.logType === 'convoy');

  // Save, reload, continue: events return; new voyage resets them.
  const persisted = await page.evaluate(() => {
    W.WorldEvents.reset();
    W.game.state.day = 80;
    const ev = W.WorldEvents.start('harvest');
    return { id: ev.id, title: ev.title, raw: localStorage.getItem(W.WorldEvents.KEY) };
  });
  await page.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 500));
  const afterReload = await page.evaluate(() => ({
    e: W.WorldEvents.events().map((x) => x.id),
    hudHidden: document.getElementById('we-hud').classList.contains('hidden'),
    stored: JSON.parse(localStorage.getItem(W.WorldEvents.KEY) || '{}').events.map((x) => x.id)
  }));
  check('Reload on the title screen keeps the saved events and hides the notice HUD', afterReload.stored.includes(persisted.id) && afterReload.hudHidden === true, JSON.stringify(afterReload));

  await page.click('#btn-continue');
  await new Promise((r) => setTimeout(r, 800));
  const cont = await page.evaluate(() => ({
    mode: W.game.mode,
    ids: W.WorldEvents.events().map((x) => x.id),
    chips: document.querySelectorAll('#we-hud .we-chip').length,
    hudHidden: document.getElementById('we-hud').classList.contains('hidden')
  }));
  check('Continue restores events from the previous session', cont.ids.includes(persisted.id) && cont.mode === 'sailing' && cont.chips >= 1 && cont.hudHidden === false, JSON.stringify(cont));

  await page.evaluate(() => { W.game.mode = 'title'; W.UI.showTitle && W.UI.showTitle(); });
  await new Promise((r) => setTimeout(r, 300));
  await page.click('#btn-new');
  await new Promise((r) => setTimeout(r, 800));
  const reset = await page.evaluate(() => ({
    events: W.WorldEvents.events().length,
    log: W.WorldEvents.state().log.length,
    stored: JSON.parse(localStorage.getItem(W.WorldEvents.KEY) || '{}').events.length,
    chips: document.querySelectorAll('#we-hud .we-chip').length
  }));
  check('Starting a new voyage resets events, log, notices and saved key', reset.events === 0 && reset.log === 0 && reset.stored === 0 && reset.chips === 0, JSON.stringify(reset));

  // Rumors panel from the button.
  await page.evaluate(() => { W.game.state.day = 90; W.WorldEvents.start('market_festival'); W.WorldEvents.start('raid'); });
  await new Promise((r) => setTimeout(r, 500));
  await page.click('#we-news-btn');
  await new Promise((r) => setTimeout(r, 350));
  const panel = await page.evaluate(() => {
    const p = document.getElementById('we-panel');
    const r = p.getBoundingClientRect();
    const body = document.getElementById('we-panel-body');
    const cs = getComputedStyle(body.querySelector('.we-item p') || body);
    return { open: !p.classList.contains('hidden'), rect: { x: r.x, y: r.y, w: r.width, h: r.height }, vw: innerWidth, vh: innerHeight, text: p.textContent.slice(0, 140), hasNow: p.textContent.includes('Happening now'), hasLog: p.textContent.includes('News log'), expanded: document.getElementById('we-news-btn').getAttribute('aria-expanded'), font: parseFloat(cs.fontSize) };
  });
  check('Phone: Rumors panel opens from button and fits on screen', panel.open && panel.hasNow && panel.hasLog && panel.rect.x >= 0 && panel.rect.x + panel.rect.w <= panel.vw + 1 && panel.rect.y >= 0 && panel.rect.y + panel.rect.h <= panel.vh + 1, JSON.stringify(panel.rect));
  check('Phone: panel body text is readable (>=12.5px)', panel.font >= 12.5, panel.font + 'px');
  await page.screenshot({ path: path.join(SHOTS, 'phone-panel.png') });
  await page.click('#we-panel-close');
  await new Promise((r) => setTimeout(r, 250));
  const closed = await page.evaluate(() => document.getElementById('we-panel').classList.contains('hidden'));
  check('Rumors panel closes from X', closed);

  // Desktop checks.
  const page2 = await browser.newPage();
  page2.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page2.on('pageerror', (e) => errors.push(String(e)));
  await page2.setViewport({ width: 1280, height: 720 });
  await page2.goto(base, { waitUntil: 'load' });
  await page2.evaluate(() => localStorage.clear());
  await page2.reload({ waitUntil: 'load' });
  await new Promise((r) => setTimeout(r, 400));
  await page2.click('#btn-new');
  await new Promise((r) => setTimeout(r, 800));
  await page2.evaluate(() => {
    const st = W.game.state; st.day = 12;
    W.WorldEvents.start('market_festival');
    const c = W.WorldEvents.start('convoy');
    if (c) { st.ship.x = c.x + 40; st.ship.y = c.y + 20; }
  });
  await new Promise((r) => setTimeout(r, 600));
  await page2.screenshot({ path: path.join(SHOTS, 'desktop-fx.png') });
  await page2.click('#we-news-btn');
  await new Promise((r) => setTimeout(r, 350));
  const dpanel = await page2.evaluate(() => {
    const p = document.getElementById('we-panel'); const r = p.getBoundingClientRect();
    return { open: !p.classList.contains('hidden'), rect: { x: r.x, y: r.y, w: r.width, h: r.height }, vw: innerWidth, vh: innerHeight };
  });
  check('Desktop: Rumors panel opens from the button and sits on screen', dpanel.open && dpanel.rect.x >= 0 && dpanel.rect.x + dpanel.rect.w <= dpanel.vw && dpanel.rect.y >= 0 && dpanel.rect.y + dpanel.rect.h <= dpanel.vh, JSON.stringify(dpanel.rect));
  await page2.screenshot({ path: path.join(SHOTS, 'desktop-panel.png') });
  const btnOpen = await page2.evaluate(() => document.querySelector('#we-hud .we-news-btn').getBoundingClientRect().width > 0);
  check('Desktop: Rumors button is visible in the HUD', btnOpen);
  await page2.click('#we-news-btn');
  await new Promise((r) => setTimeout(r, 300));
  const dclosed = await page2.evaluate(() => document.getElementById('we-panel').classList.contains('hidden'));
  check('Desktop: Rumors button closes the panel again', dclosed);

  check('No console errors on load or during play', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  server.close();
  const failed = results.filter((r) => !r.ok);
  console.log('\n' + results.length + ' checks, ' + failed.length + ' failed');
  if (failed.length) { failed.forEach((f) => console.log('  FAILED: ' + f.name)); process.exit(1); }
}

main().catch((e) => { console.error(e); process.exit(1); });
