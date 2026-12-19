/* Headless browser test for the Town Charters feature.
   Run: NODE_PATH=<path to node_modules with puppeteer> node tests/charters.test.js */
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
    await page.waitForFunction('window.W && W.game && W.Charters');
    await page.click('#btn-new');
    await page.waitForFunction('W.game.mode === "sailing"');
    await page.evaluate(function () { W.game.nearPort = W.Ports.byId.port_royal; });
    await page.click('#btn-trade');
    await page.waitForFunction('W.game.mode === "market" && W.game.state.docked === "port_royal"');

    await page.click('#btn-charters');
    await page.waitForFunction('W.CharterMenu.isOpen()');
    const offers = await page.evaluate(function () { return W.Charters.data().offers.length; });
    check('offers exist', offers > 0, offers);

    const firstId = await page.evaluate(function () { return W.Charters.data().offers[0].id; });
    await page.evaluate(function (id) { document.querySelector('button[data-accept="' + id + '"]').click(); }, firstId);
    await new Promise(function (r) { setTimeout(r, 120); });
    const activeAfterAccept = await page.evaluate(function () { return W.Charters.data().active.length; });
    check('accept adds active charter', activeAfterAccept === 1, activeAfterAccept);

    const charter = await page.evaluate(function () { return W.Charters.data().active[0]; });
    const goodId = charter.goods[0].goodId;
    const target = charter.goods[0].target;
    const partial = Math.max(1, Math.floor(target / 2));
    await page.evaluate(function (gid, q) { W.Charters.onSell(W.game.state, W.game.state.docked, gid, q); W.CharterMenu.render(); }, goodId, partial);
    const prog = await page.evaluate(function () { return W.Charters.data().active[0].goods[0].delivered; });
    check('partial delivery recorded', prog === partial, { prog: prog, partial: partial });

    const remaining = target - partial;
    await page.evaluate(function (gid, q) { W.Charters.onSell(W.game.state, W.game.state.docked, gid, q); W.CharterMenu.render(); }, goodId, remaining);
    const activeAfterComplete = await page.evaluate(function () { return W.Charters.data().active.length; });
    check('completing removes active charter', activeAfterComplete === 0, activeAfterComplete);

    await page.evaluate(function () {
      W.Charters.generateOffers(W.game.state);
      W.CharterMenu.render();
    });
    const offer2 = await page.evaluate(function () { return W.Charters.data().offers[0] ? W.Charters.data().offers[0].id : null; });
    if (offer2) {
      await page.evaluate(function (id) { document.querySelector('button[data-accept="' + id + '"]').click(); }, offer2);
      await new Promise(function (r) { setTimeout(r, 120); });
      const cid = await page.evaluate(function () { return W.Charters.data().active[0].id; });
      await page.evaluate(function (id) { document.querySelector('button[data-cancel="' + id + '"]').click(); }, cid);
      await new Promise(function (r) { setTimeout(r, 120); });
      check('cancel removes charter', (await page.evaluate(function () { return W.Charters.data().active.length; })) === 0);
    }

    await page.evaluate(function () {
      W.Charters.generateOffers(W.game.state);
      W.CharterMenu.render();
    });
    const offer3 = await page.evaluate(function () { return W.Charters.data().offers[0] ? W.Charters.data().offers[0].id : null; });
    if (offer3) {
      await page.evaluate(function (id) { document.querySelector('button[data-accept="' + id + '"]').click(); }, offer3);
      await new Promise(function (r) { setTimeout(r, 120); });
      await page.evaluate(function () {
        const ch = W.Charters.data().active[0];
        ch.deadlineDay = W.game.state.day - 1;
        W.Charters.update(W.game.state, 0);
        W.CharterMenu.render();
      });
      const activeAfterFail = await page.evaluate(function () { return W.Charters.data().active.length; });
      check('expired charter fails and is removed', activeAfterFail === 0, activeAfterFail);
    }

    await page.evaluate(function () {
      W.Charters.generateOffers(W.game.state);
      W.CharterMenu.render();
    });
    const offer4 = await page.evaluate(function () { return W.Charters.data().offers[0] ? W.Charters.data().offers[0].id : null; });
    if (offer4) {
      await page.evaluate(function (id) { document.querySelector('button[data-accept="' + id + '"]').click(); }, offer4);
    }
    await page.evaluate(function () { W.Save.save(W.game.state); });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction('window.W && W.game && W.Charters');
    const hasContinue = await page.evaluate(function () { return !!document.getElementById('btn-continue'); });
    if (hasContinue) {
      await page.click('#btn-continue');
      await page.waitForFunction('W.game.mode === "sailing"', { timeout: 5000 }).catch(function () {});
    }
    await page.evaluate(function () { W.game.nearPort = W.Ports.byId.port_royal; });
    await page.click('#btn-trade');
    await page.waitForFunction('W.game.mode === "market"', { timeout: 5000 }).catch(function () {});
    const restoredActive = await page.evaluate(function () { try { return W.Charters.data().active.length; } catch (e) { return -1; } });
    check('charter state survives reload', restoredActive >= 1, restoredActive);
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
