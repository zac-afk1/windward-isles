'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' };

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
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForTimeout(500);

  const result = await page.evaluate(async () => {
    const W = window.W;
    const st = W.game.state;
    // offices at port_royal and havana
    if (!st.buildings) W.Buildings.ensureState(st);
    st.buildings.port_royal.trade_office = true;
    st.buildings.havana.trade_office = true;
    W.Buildings.sync(st);
    st.ship.gold = 5000;
    // add a second ship? use activeShip -1 to allow ship 0 on route
    st.activeShip = -1;
    // create route
    const r = W.Routes.create(st, {
      name: 'TestRoute',
      stops: [
        { portId: 'port_royal', ops: [], auto: true },
        { portId: 'havana', ops: [], auto: true }
      ],
      shipIndex: 0,
      captain: ''
    });
    if (!r || !r.ok) return { ok: false, msg: r && r.msg };

    const route = r.route;
    const gold0 = st.ship.gold;
    const daySeconds = W.DAY_SECONDS;
    // stayLeft initial
    const stay0 = route.stayLeft;

    // Run updates; track first departure time
    let steps = 0;
    let departedAt = null;
    let initialPort = route.stops[0].portId;
    // check ship stays at first port for ~DAY_SECONDS
    for (let i = 0; i < daySeconds; i++) {
      W.Routes.update(st, 1);
      steps++;
      const p = W.Ports.byId[initialPort];
      const ship = st.ships[0];
      const atDock = Math.hypot(ship.x - p.dock.x, ship.y - p.dock.y) < 1;
      if (!atDock && departedAt === null) departedAt = i + 1;
    }
    const afterStay = { stayLeft: route.stayLeft, phase: route.phase, gold: st.ship.gold };

    // Run more to complete a full cycle and maybe profit
    for (let i = 0; i < 200; i++) {
      W.Routes.update(st, 1);
    }
    const gold1 = st.ship.gold;
    const cargo = JSON.stringify(st.ships[0].cargo);
    const log = (route.log || []).slice();
    // unsold cargo check
    const cargoKeys = Object.keys(st.ships[0].cargo || {});
    const unsold = cargoKeys.filter(k => (st.ships[0].cargo[k] || 0) > 0);

    return {
      ok: true,
      createdMsg: r.msg,
      daySeconds: daySeconds,
      stay0: stay0,
      departedAt: departedAt,
      afterStay: afterStay,
      gold0: gold0,
      gold1: gold1,
      profit: route.profit,
      cargo: cargo,
      unsold: unsold,
      log: log,
      errors: errors
    };
  });

  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  s.srv.close();

  // assertions
  let failed = 0;
  function check(cond, msg) { if (cond) console.log('PASS ' + msg); else { failed++; console.log('FAIL ' + msg); } }
  check(result.ok, 'route created');
  check(result.stay0 === result.daySeconds, 'initial stayLeft = DAY_SECONDS (' + result.stay0 + ')');
  check(result.departedAt === null || result.departedAt >= result.daySeconds, 'ship stayed at first port for DAY_SECONDS (departedAt=' + result.departedAt + ')');
  check(result.gold1 > result.gold0, 'gold increased (' + result.gold0 + ' -> ' + result.gold1 + ')');
  check(result.unsold.length === 0, 'no unsold cargo (' + JSON.stringify(result.unsold) + ')');
  check(result.errors.length === 0, 'no console errors');
  process.exit(failed === 0 ? 0 : 1);
})();
