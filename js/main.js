/* Windward · game wiring and main loop */
(function () {
  'use strict';
  const W = window.W;
  const UI = W.UI;
  const G = {
    state: null, mode: 'title', paused: false, nearPort: null, encounter: null, battle: null,
    t: 0, last: 0, autosaveT: 0, wakeT: 0, hintTimer: null, replanT: 0
  };
  W.game = G;
  // expose for main menu module
  G.startNew = startNew;
  G.startNewSlot = startNew;
  G.loadSlot = loadSlot;
  G.goMainMenu = goMainMenu;
  G.saveAndExit = saveAndExit;
  G.resetShip = resetShip;

  const IS_TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const HINT_TEXT = IS_TOUCH
    ? 'Tap the sea or a port to set a course. Drag to steer. Tap Trade near a port.'
    : 'Click the sea or a port to set a course. Arrow keys turn the ship. Press E near a port to trade.';

  /* ---------- state ---------- */
  function freshPirates(grace) {
    return { list: [], grace: grace == null ? W.Pirates.CFG.GRACE : grace, spawnT: 0, coopT: 0, spawned: 0, nextId: 0 };
  }

  function freshState() {
    const pr = W.Ports.byId.port_royal;
    const a = pr.dockAngle;
    const ship = W.Ship.create(pr.dock.x + Math.cos(a) * 54, pr.dock.y + Math.sin(a) * 54, a, 'sloop');
    const st = {
      ship: ship,
      ships: [ship],
      activeShip: 0,
      markets: W.Econ.create(),
      day: 0, clock: 0,
      wind: { dir: W.windDir(0) },
      news: [],
      known: {},
      visitedPorts: ['port_royal'],
      unlockedShips: { sloop: true },
      contracts: W.Contracts.create(),
      pirates: freshPirates(),
      cam: { x: ship.x, y: ship.y },
      wake: [],
      docked: null,
      routes: [],
      _routeNextId: 0,
      charters: null,
      company: null,
      factions: null
    };
    if (W.Ships) W.Ships.ensureState(st);
    if (W.Buildings) { W.Buildings.ensureState(st); W.Buildings.applyDefaults(st); W.Buildings.sync(st); }
    if (W.Routes) W.Routes.ensureState(st);
    if (W.Charters) W.Charters.ensureState(st);
    if (W.Company) W.Company.ensureState(st);
    if (W.Factions) W.Factions.ensureState(st);
    if (W.Econ && typeof W.Econ.ensureState === 'function') W.Econ.ensureState(st);
    W.Contracts.ensureOffers(st);
    return st;
  }

  function nearestPort(x, y) {
    let best = null, bd = W.TRADE_RADIUS;
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      const d = W.dist(x, y, p.dock.x, p.dock.y);
      if (d <= bd) { bd = d; best = p; }
    }
    return best;
  }

  /* ---------- save / load ---------- */
  function saveGame(showToast) {
    const st = G.state;
    if (!st) return false;
    const ok = W.Save.save(st);
    if (ok && W.MainMenu && typeof W.MainMenu.render === 'function' && typeof W.MainMenu.isOpen === 'function' && W.MainMenu.isOpen()) {
      try { W.MainMenu.render(); } catch (e) {}
    }
    if (showToast) {
      UI.toast(ok ? 'Voyage saved.' : 'This browser would not let the game save.', ok ? 'ok' : 'warn');
      if (ok) W.Audio.play('save');
    }
    return ok;
  }

  function loadGame(slot) {
    if (slot != null && W.Save && W.Save.setCurrentSlot) W.Save.setCurrentSlot(slot);
    const d = W.Save.load(slot);
    if (!d) return false;
    const st = freshState();
    const s = d.ship;

    /* market: take saved stocks, keep our static rules */
    W.PORTS.forEach(function (p) {
      W.GOODS.forEach(function (g) {
        const src = d.markets && d.markets[p.id] && d.markets[p.id][g.id];
        const dst = st.markets[p.id][g.id];
        if (src && isFinite(src.stock)) dst.stock = W.clamp(+src.stock, 1, dst.target * 3.2);
        if (src && Array.isArray(src.history)) dst.history = src.history.slice(-56);
        if (src && (src.trend === 'up' || src.trend === 'down' || src.trend === 'same')) dst.trend = src.trend;
        if (src && isFinite(src.lastPrice)) dst.lastPrice = +src.lastPrice;
        if (src && isFinite(src.need)) dst.need = +src.need;
      });
      if (W.Econ && typeof W.Econ.ensureState === 'function') W.Econ.ensureState(st);
    });

    const ship = st.ship;
    if (isFinite(s.x) && isFinite(s.y) && !W.World.islandAt(+s.x, +s.y, 8)) { ship.x = +s.x; ship.y = +s.y; }
    if (isFinite(s.heading)) ship.heading = W.normAngle(+s.heading);
    ship.sail = s.sail >= 0.99 ? 1 : 0.5;
    ship.gold = Math.max(0, Math.floor(+s.gold || 0));
    ship.type = ship.type || 'sloop';
    W.Upgrades.loadShip(ship, s);
    ship.hull = W.clamp(Math.round(+s.hull || ship.maxHull), 1, ship.maxHull);
    ship.crew = W.clamp(Math.round(+s.crew || W.START_CREW), 1, ship.maxCrew);
    ship.cargo = {};
    let used = 0;
    if (s.cargo) {
      for (const gid in s.cargo) {
        const n = Math.floor(+s.cargo[gid] || 0);
        if (W.Goods.byId[gid] && n > 0 && used < ship.cap) {
          const take = Math.min(n, ship.cap - used);
          ship.cargo[gid] = take;
          used += take;
        }
      }
    }
    /* average prices paid for goods in the hold (old saves have none) */
    ship.cost = {};
    if (s.cost && typeof s.cost === 'object') {
      for (const gid in s.cost) {
        const avg = +s.cost[gid];
        if (ship.cargo[gid] > 0 && isFinite(avg) && avg > 0) ship.cost[gid] = Math.round(avg * 100) / 100;
      }
    }
    ship.speed = 0; ship.target = null; ship.route = []; ship.scrapCd = 0;
    if (W.Ships) W.Ships.applyType(ship, ship.type || 'sloop');

    st.day = Math.max(0, +d.day || 0);
    st.clock = Math.max(0, +d.clock || 0);
    st.news = Array.isArray(d.news) ? d.news.filter(function (n) { return n && typeof n.text === 'string'; }).slice(0, 6) : [];

    /* prices last seen at each port and tavern contracts */
    W.Econ.loadKnown(st, d.known);
    st.contracts = W.Contracts.create();
    W.Contracts.load(st, d.contracts);
    W.SeaMap.loadState(st, d);

    /* visited ports */
    st.visitedPorts = [];
    if (Array.isArray(d.visitedPorts)) {
      d.visitedPorts.forEach(function (pid) { if (W.Ports.byId[pid]) st.visitedPorts.push(pid); });
    }
    if (st.visitedPorts.indexOf('port_royal') < 0) st.visitedPorts.unshift('port_royal');

    st.unlockedShips = (d.unlockedShips && typeof d.unlockedShips === 'object') ? d.unlockedShips : { sloop: true };
    st.charters = null; if (W.Charters) W.Charters.loadState(st, d);
    st.company = null; if (W.Company) W.Company.loadState(st, d);
    st.factions = null; if (W.Factions) W.Factions.loadState(st, d);
    if (W.Routes) W.Routes.loadState(st, d);
    if (W.Buildings) W.Buildings.loadState(st, d);
    if (W.Ships) W.Ships.ensureState(st);

    G.state = st;
    G.battle = null; G.replanT = 0;
    W.Battle.active = false;
    return true;
  }

  function finishNewVoyage(data) {
    if (W.Company && data) W.Company.applyCreation(G.state, data);
    G.mode = 'sailing'; G.paused = false; G.wakeT = 0; G.autosaveT = 0;
    G.nearPort = nearestPort(G.state.ship.x, G.state.ship.y);
    UI.showGame();
    UI.showHint(HINT_TEXT);
    clearTimeout(G.hintTimer);
    G.hintTimer = setTimeout(UI.hideHint, 12000);
    W.Audio.init(); W.Audio.play('bell');
    UI.toast('Welcome to Port Royal, Captain! Trade here to start your fortune.', 'ok', 3800);
    saveGame(false);
  }

  function startNew(slot) {
    if (slot != null && W.Save && W.Save.setCurrentSlot) W.Save.setCurrentSlot(slot);
    G.state = freshState();
    if (W.Company) W.Company.ensureState(G.state);
    G.mode = 'create'; G.paused = false; G.wakeT = 0; G.autosaveT = 0;
    G.nearPort = null;
    const ts = document.getElementById('title-screen');
    if (ts) ts.classList.add('hidden');
    const ms = document.getElementById('main-menu-screen');
    if (ms) ms.classList.add('hidden');
    if (W.CompanyCreator) {
      W.CompanyCreator.open({
        initial: W.Company ? W.Company.creationData(G.state) : null,
        onDone: function (data) { finishNewVoyage(data); },
        onCancel: function () { goTitle(); }
      });
    } else {
      finishNewVoyage(W.Company ? W.Company.creationData(G.state) : null);
    }
  }

  function continueGame() {
    if (!loadGame()) { UI.toast('No saved voyage found.', 'warn'); return; }
    G.mode = 'sailing'; G.paused = false; G.wakeT = 0; G.autosaveT = 0;
    G.nearPort = nearestPort(G.state.ship.x, G.state.ship.y);
    UI.showGame();
    W.Audio.init(); W.Audio.play('bell');
    UI.toast('Welcome back, Captain. Your voyage continues.', 'ok', 2600);
  }

  function goTitle() {
    if (G.mode === 'sailing' || G.mode === 'market') {
      if (G.state.docked) G.state.docked = null;
      G.state.ship.target = null;
      G.state.ship.route = [];
      G.state.ship.speed = 0;
      G.state.wake = [];
      W.Battle.abort(G.state);
      saveGame(false);
      G.state.pirates = freshPirates();
    }
    G.battle = null; W.Battle.active = false;
    G.encounter = null; UI.closeEncounter();
    W.ShipMenu.hide(true);
    G.paused = false; G.mode = 'title'; G.nearPort = null;
    UI.hideMenu();
    UI.showTitle(W.Save.has());
  }

  function goMainMenu() {
    if (G.mode === 'sailing' || G.mode === 'market') {
      if (G.state && G.state.docked) G.state.docked = null;
      if (G.state && G.state.ship) { G.state.ship.target = null; G.state.ship.route = []; G.state.ship.speed = 0; }
      if (G.state) G.state.wake = [];
      if (W.Battle) W.Battle.abort(G.state);
      saveGame(false);
      if (G.state) G.state.pirates = freshPirates();
    }
    G.battle = null; if (W.Battle) W.Battle.active = false;
    G.encounter = null; UI.closeEncounter();
    W.ShipMenu.hide(true);
    G.paused = true; G.mode = 'sailing';
    UI.hideMenu();
    if (W.MainMenu && typeof W.MainMenu.open === 'function') {
      W.MainMenu.open({ fromGame: true, onClose: function () { G.paused = false; } });
    }
  }

  function saveAndExit() {
    if (!G.state) return;
    const ok = saveGame(false);
    if (!ok) { UI.toast('Could not save the voyage.', 'warn'); W.Audio.play('deny'); return; }
    UI.toast('Voyage saved.', 'ok');
    W.ShipMenu.hide(true);
    UI.hideMenu();
    if (G.state.docked) { /* keep docked state */ }
    goMainMenu();
  }

  function loadSlot(slot) {
    if (!loadGame(slot)) { UI.toast('Could not load that voyage.', 'warn'); return false; }
    G.mode = 'sailing'; G.paused = false; G.wakeT = 0; G.autosaveT = 0;
    G.nearPort = nearestPort(G.state.ship.x, G.state.ship.y);
    UI.showGame();
    W.Audio.init(); W.Audio.play('bell');
    UI.toast('Welcome back, Captain. Your voyage continues.', 'ok', 2600);
    if (W.MainMenu && typeof W.MainMenu.close === 'function') W.MainMenu.close(true);
    return true;
  }

  /* ---------- reset ship ---------- */
  function resetShip() {
    const st = G.state;
    if (!st || !st.ship) return;
    const s = st.ship;
    const margin = 50;
    let best = null, bestDist = Infinity;
    for (let r = 0; r <= 200; r += 8) {
      const n = Math.max(8, Math.round(2 * Math.PI * r / 8));
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        const x = s.x + Math.cos(ang) * r;
        const y = s.y + Math.sin(ang) * r;
        if (W.World.islandAt(x, y, margin)) continue;
        const d = Math.hypot(x - s.x, y - s.y);
        if (d < bestDist) { bestDist = d; best = { x: x, y: y }; }
      }
      if (best && bestDist <= r + 8) break;
    }
    if (!best) {
      const ns = W.World.nearestShore(s.x, s.y);
      if (ns) best = { x: s.x + ns.nx * 80, y: s.y + ns.ny * 80 };
      else best = { x: s.x, y: s.y };
    }
    s.x = best.x;
    s.y = best.y;
    s.vx = 0; s.vy = 0; s.speed = 0;
    if (s.target && isFinite(s.target.x) && isFinite(s.target.y)) {
      const dx = s.target.x - s.x, dy = s.target.y - s.y;
      if (Math.hypot(dx, dy) > 1) s.heading = W.normAngle(Math.atan2(dy, dx));
    } else {
      const ns = W.World.nearestShore(s.x, s.y);
      if (ns) s.heading = W.normAngle(Math.atan2(ns.ny, ns.nx));
    }
    if (typeof s._stuck !== 'undefined') { s._stuck = false; s._stuckTimer = 0; }
    saveGame(false);
    UI.toast('Ship moved to open water.', 'ok');
  }

  /* ---------- open menu ---------- */
  function openMenu() { G.paused = true; G.mode = G.mode; UI.showMenu(); }
  function resume() { G.paused = false; UI.hideMenu(); }
  function openHelp() { UI.openHelp('menu'); }
  /* ---------- (handlers below) ---------- */

  /* ---------- input ---------- */
  function deny() { W.Audio.play('deny'); UI.toast('Not now.', 'warn'); }
  function dock(p) {
    if (!p || G.mode !== 'sailing' || G.paused || G.battle) return;
    G.state.docked = p.id;
    G.mode = 'market';
    G.paused = true;
    G.nearPort = p;
    UI.openMarket(G.state, p);
    W.Audio.play('dock');
  }
  function leavePort() {
    if (G.mode !== 'market') return;
    G.state.docked = null;
    G.mode = 'sailing';
    G.paused = false;
    UI.closeMarket();
    UI.showGame();
    UI.showHint(HINT_TEXT);
    clearTimeout(G.hintTimer);
    G.hintTimer = setTimeout(UI.hideHint, 12000);
  }
  function toggleSail() {
    const sh = G.state.ship;
    sh.sail = sh.sail >= 0.99 ? 0.5 : 1;
    UI.refreshMarket(G.state);
    UI.updateHud(G.state, G.nearPort, G.mode, G.battle);
  }
  function hire(n) { W.Actions.hireCrew(G.state, n); UI.refreshMarket(G.state); }
  function repair(n) { W.Actions.repairHull(G.state, n); UI.refreshMarket(G.state); }
  function trade(gid, action, unit) { W.Actions.trade(G.state, gid, action, unit); UI.refreshMarket(G.state); }
  function onFirstGesture() { W.Audio.init(); }
  function onTap(x, y) {
    if (G.mode !== 'sailing' || G.paused || G.battle) return;
    const st = G.state;
    const p = nearestPort(x, y);
    if (p) { st.ship.target = { x: p.dock.x, y: p.dock.y }; st.ship.route = []; return; }
    st.ship.target = { x: x, y: y };
    st.ship.route = [];
  }
  function onKey(e) {
    if (G.mode === 'title') return;
    if (e.key === 'Escape') {
      if (G.mode === 'market') { leavePort(); return; }
      if (!G.paused) { openMenu(); return; }
      if (G.paused) { resume(); return; }
    }
    if (G.mode !== 'sailing') return;
    const sh = G.state.ship;
    if (e.key === 'ArrowLeft') sh.heading = W.normAngle(sh.heading - 0.12);
    if (e.key === 'ArrowRight') sh.heading = W.normAngle(sh.heading + 0.12);
    if (e.key === 'ArrowUp') toggleSail();
    if (e.key === 'ArrowDown') { sh.sail = 0.5; UI.refreshMarket(G.state); }
    if (e.key === 'e' || e.key === 'E') {
      if (G.nearPort) dock(G.nearPort);
    }
    if (e.key === 'v' || e.key === 'V') W.ShipMenu.toggle();
    if (e.key === 'm' || e.key === 'M') {
      if (!G.paused) openMenu(); else resume();
    }
  }

  function resolveEncounter(choice) {
    if (!G.encounter) return;
    W.Pirates.resolve(G.state, G.encounter, choice, {
      onFight: function () { W.Combat.start(G.state, G.encounter); },
      onFlee: function () { G.encounter = null; UI.closeEncounter(); },
      onPay: function () { G.encounter = null; UI.closeEncounter(); }
    });
    if (choice !== 'fight') G.encounter = null;
  }

  function frame(t) {
    const now = t / 1000;
    let dt = now - G.last;
    if (dt > 0.25) dt = 0.25;
    G.last = now;
    G.t += dt;
    if (G.paused || G.mode === 'title' || G.mode === 'create') { requestAnimationFrame(frame); return; }
    if (G.mode === 'sailing' || G.mode === 'market') {
      W.Ship.update(G.state.ship, dt, G.state);
      G.state.clock += dt / 60;
      if (G.state.clock >= 24) { G.state.clock -= 24; G.state.day += 1; if (W.Econ) W.Econ.dailyUpdate(G.state); if (W.Contracts) W.Contracts.dailyUpdate(G.state); if (W.Pirates) W.Pirates.dailyUpdate(G.state); if (W.Factions) W.Factions.dailyUpdate(G.state); }
      G.state.wind.dir = W.windDir(G.state.clock);
      G.nearPort = nearestPort(G.state.ship.x, G.state.ship.y);
      if (W.Fog) W.Fog.update(G.state);
      if (W.Pirates) W.Pirates.update(G.state, dt);
      if (W.Battle.active) W.Battle.update(G.state, dt);
      if (W.Autonomous) W.Autonomous.update(G.state, dt);
      if (W.Routes) W.Routes.update(G.state, dt);
      if (W.Charters) W.Charters.update(G.state, dt);
      if (W.Company) W.Company.update(G.state, dt);
      if (W.Worldevents) W.Worldevents.update(G.state, dt);
      G.autosaveT += dt;
      if (G.autosaveT >= 30) { G.autosaveT = 0; saveGame(false); }
      if (G.state.ship.target) { G.replanT += dt; if (G.replanT >= 0.4) { G.replanT = 0; W.SeaMap.replan(G.state); } }
    }
    UI.updateHud(G.state, G.nearPort, G.mode, G.battle);
    W.Render.render(G.state, G.t, dt, { nearPort: G.nearPort, mode: G.mode, battle: G.battle });
    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  function boot() {
    W.World.build();
    W.Render.init(document.getElementById('game'));
    W.Render.resize();

    G.state = freshState();
    G.state.wind.dir = W.windDir(0);

    UI.init({
      newGame: function () { startNew(); },
      continueGame: continueGame,
      newSlot: function (slot) { startNew(slot); },
      loadSlot: loadSlot,
      eraseSlot: function (slot) { if (W.Save) W.Save.clear(slot); UI.toast('Slot erased.', 'ok'); },
      toMainMenu: goMainMenu,
      saveAndExit: saveAndExit,
      openMenu: openMenu,
      resume: resume,
      save: function () { saveGame(true); },
      newFromMenu: function () { goMainMenu(); },
      toTitle: goTitle,
      resetShip: resetShip,
      tradeButton: function () {
        if (G.nearPort && G.mode === 'sailing' && !G.paused && !G.battle) dock(G.nearPort);
      },
      battleFire: function () { if (G.battle) W.Battle.fire(G.state); },
      battleFlee: function () { if (G.battle) W.Battle.flee(G.state); },
      leavePort: leavePort,
      trade: trade,
      hire: hire,
      repair: repair,
      contractAccept: W.Actions.acceptContract,
      contractDeliver: W.Actions.deliverContract,
      upgrade: W.Actions.buyUpgrade,
      toggleSail: toggleSail,
      encounter: resolveEncounter
    });
    W.Actions.init({
      state: function () { return G.state; },
      mode: function () { return G.mode; },
      deny: deny,
      save: function () { saveGame(false); },
      toast: function (msg, kind, ms) { UI.toast(msg, kind, ms); },
      refresh: function (st) { UI.refreshMarket(st); }
    });
    W.Battle.init({
      toast: function (msg, kind, ms) { UI.toast(msg, kind, ms); },
      save: function () { saveGame(false); }
    });
    W.ShipMenu.init();
    UI.setMuteIcon(W.Audio.muted);
    UI.showTitle(W.Save.has());

    W.Input.init(document.getElementById('game'), {
      onTap: onTap,
      onKey: onKey,
      onDown: onFirstGesture
    });

    window.addEventListener('resize', function () { W.Render.resize(); });
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { W.Render.resize(); }, 260);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (G.mode === 'sailing' || G.mode === 'market') saveGame(false);
      } else {
        G.last = performance.now() / 1000;
      }
    });
    window.addEventListener('pagehide', function () {
      if (G.mode === 'sailing' || G.mode === 'market') saveGame(false);
    });

    G.last = performance.now() / 1000;
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();