/* Headless browser test for the Merchant Company feature. */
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
    await page.waitForFunction('window.W && W.game && W.Company');
    await page.click('#btn-new');
    await page.waitForFunction('W.game.mode === "sailing"');
    await page.evaluate(function () { W.game.nearPort = W.Ports.byId.port_royal; });
    await page.click('#btn-trade');
    await page.waitForFunction('W.game.mode === "market" && W.game.state.docked === "port_royal"');

    await page.evaluate(function () {
      W.Company.setName(W.game.state, 'Acme Trading');
      W.Company.setHomePort(W.game.state, 'port_royal');
    });
    const info = await page.evaluate(function () { const d = W.Company.data(); return { name: d.name, home: d.homePortName }; });
    check('company name set', info.name === 'Acme Trading', info);
    check('home port set', info.home === 'Port Royal', info);

    // company button exists and opens
    await page.click('#btn-company');
    await page.waitForFunction('W.CompanyMenu.isOpen()');
    check('company screen opens', true);

    // overview data
    const overview = await page.evaluate(function () {
      W.Buildings.build(W.game.state, 'port_royal', 'warehouse');
      const d = W.Company.data();
      return { ships: d.fleet.length, routes: d.routes.length, charters: d.charters.length, property: d.property.length, gold: d.gold };
    });
    check('fleet listed', overview.ships >= 1, overview);
    check('company property listed', overview.property >= 1, overview);

    // ledger totals
    await page.evaluate(function () { W.Company.recordTrade(W.game.state, 120, 'Sold 10 rum at Port Royal for 120 gold.'); });
    const ledger = await page.evaluate(function () { return W.Company.data().ledger.trade; });
    check('trade total recorded', ledger === 120, ledger);

    // save round trip
    await page.evaluate(function () { W.Save.save(W.game.state); });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.W && W.game && W.Company');
    const hasContinue = await page.evaluate(function () { return !!document.getElementById('btn-continue'); });
    if (hasContinue) {
      await page.click('#btn-continue');
      await page.waitForFunction('W.game.mode === "sailing"', { timeout: 5000 }).catch(function () {});
    }
    await page.evaluate(function () { W.game.nearPort = W.Ports.byId.port_royal; });
    await page.click('#btn-trade');
    await page.waitForFunction('W.game.mode === "market"', { timeout: 5000 }).catch(function () {});
    const restored = await page.evaluate(function () { try { const d = W.Company.data(); return { name: d.name, home: d.homePortName, trade: d.ledger.trade, property: d.property.length }; } catch (e) { return null; } });
    check('company state survives reload', !!restored && restored.name === 'Acme Trading' && restored.trade === 120 && restored.property >= 1, restored);

    // old save defaults
    await page.evaluate(function () {
      const raw = JSON.parse(localStorage.getItem('windward.save.v1'));
      if (raw) { delete raw.company; localStorage.setItem('windward.save.v1', JSON.stringify(raw)); }
    });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.W && W.game && W.Company');
    if (document.getElementById('btn-continue')) { await page.click('#btn-continue'); await page.waitForFunction('W.game.mode === "sailing"', { timeout: 5000 }).catch(function () {}); }
    const old = await page.evaluate(function () { try { const d = W.Company.data(); return { name: d.name, home: d.homePortName }; } catch (e) { return null; } });
    check('old save defaults company', !!old && old.name === 'Your Company' && !!old.home, old);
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
