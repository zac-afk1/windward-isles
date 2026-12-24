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
      loot: [],
      _lootSeq: 0,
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
      factions: null,
      characters: null,
      story: null
    };
    if (W.Ships) W.Ships.ensureState(st);
    if (W.Buildings) { W.Buildings.ensureState(st); W.Buildings.applyDefaults(st); W.Buildings.sync(st); }
    if (W.Routes) W.Routes.ensureState(st);
    if (W.Charters) W.Charters.ensureState(st);
    if (W.Company) W.Company.ensureState(st);
    if (W.Factions) W.Factions.ensureState(st);
    if (W.Characters) W.Characters.ensureState(st);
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

    /* floating salvage left from a fight: restore it until it ages out */
    st.loot = [];
    st._lootSeq = 0;
    if (Array.isArray(d.loot)) {
      const life0 = (W.Battle && W.Battle.LOOT) ? W.Battle.LOOT.LIFE : 240;
      d.loot.forEach(function (q) {
        if (!q || !isFinite(q.x) || !isFinite(q.y) || !q.cargo) return;
        const cargo = {};
        let any = false;
        for (const gid in q.cargo) {
          const n = Math.floor(+q.cargo[gid] || 0);
          if (W.Goods.byId[gid] && n > 0) { cargo[gid] = n; any = true; }
        }
        if (!any) return;
        let id = Math.floor(+q.id || 0);
        if (id < 1) { st._lootSeq += 1; id = st._lootSeq; }
        else if (id > st._lootSeq) st._lootSeq = id;
        const t = Math.max(0, +q.t || 0);
        const life = (isFinite(q.life) && +q.life > 0) ? +q.life : life0;
        if (t >= life) return;
        st.loot.push({
          id: id,
          x: W.clamp(+q.x, 0, W.WORLD.w), y: W.clamp(+q.y, 0, W.WORLD.h),
          cargo: cargo, t: t, life: life
        });
      });
    }
    if (isFinite(d.lootSeq) && +d.lootSeq > st._lootSeq) st._lootSeq = Math.floor(+d.lootSeq);

    /* visited ports */
    st.visitedPorts = [];
    if (Array.isArray(d.visitedPorts)) {
      d.visitedPorts.forEach(function (pid) { if (W.Ports.byId[pid] && st.visitedPorts.indexOf(pid) < 0) st.visitedPorts.push(pid); });
    } else {
      Object.keys(st.known || {}).forEach(function (pid) { if (W.Ports.byId[pid] && st.visitedPorts.indexOf(pid) < 0) st.visitedPorts.push(pid); });
    }
    if (st.docked && st.visitedPorts.indexOf(st.docked) < 0) st.visitedPorts.push(st.docked);

    /* ships: new saves carry a fleet; old saves map to the starting sloop */
    if (Array.isArray(d.ships) && d.ships.length && W.Ships) {
      const loaded = [];
      d.ships.forEach(function (sh) { loaded.push(W.Ships.fromSave(sh)); });
      st.ships = loaded;
      st.activeShip = isFinite(d.activeShip) ? W.clamp(Math.floor(+d.activeShip), 0, loaded.length - 1) : 0;
      st.ship = st.ships[st.activeShip];
    } else {
      if (W.Ships) { W.Ships.applyType(st.ship, st.ship.type || 'sloop'); st.ships = [st.ship]; st.activeShip = 0; }
    }
    st.unlockedShips = (d.unlockedShips && typeof d.unlockedShips === 'object') ? d.unlockedShips : {};
    if (W.Ships) W.Ships.sync(st);
    /* buildings: new saves carry per-port building state; old saves default safely */
    if (W.Buildings) {
      W.Buildings.loadBuildings(st, d.buildings);
      W.Buildings.applyDefaults(st);
      W.Buildings.sync(st);
    }
    /* routes: new saves carry route list; old saves default to empty */
    if (W.Routes) {
      W.Routes.loadRoutes(st, d.routes);
      W.Routes.ensureState(st);
    }
    /* charters: new saves carry charter state; old saves default to empty */
    if (W.Charters) {
      W.Charters.loadCharters(st, d.charters);
      W.Charters.ensureState(st);
    }
    /* company: new saves carry company state; old saves default sensibly */
    if (W.Company) {
      W.Company.loadCompany(st, d.company);
      W.Company.ensureState(st);
    }
    if (W.Factions) {
      W.Factions.loadFactions(st, d.factions);
      W.Factions.ensureState(st);
    }
    if (W.Characters) {
      W.Characters.loadCharacters(st, d.characters);
      W.Characters.ensureState(st);
    }
    if (W.Story) {
      W.Story.loadStory(st, d.story);
      W.Story.ensureState(st);
    }

    /* pirates: restore from the save, or give a short grace period to older saves */
    const ps = st.pirates;
    const sp = d.pirates;
    if (sp && typeof sp === 'object') {
      ps.grace = W.clamp(+sp.grace || 0, 0, 60);
      ps.spawnT = W.clamp(+sp.spawnT || 0, 0, 60);
      ps.coopT = 8;
      ps.spawned = Math.max(0, Math.floor(+sp.spawned || 0));
      if (Array.isArray(sp.list)) {
        sp.list.slice(0, W.Pirates.CFG.MAX).forEach(function (q) {
          if (!q || !isFinite(q.x) || !isFinite(q.y)) return;
          if (W.World.islandAt(+q.x, +q.y, 30)) return;
          ps.list.push({
            id: ++ps.nextId,
            name: typeof q.name === 'string' && q.name ? q.name.slice(0, 24) : 'Sea Wolf',
            x: W.clamp(+q.x, 70, W.WORLD.w - 70), y: W.clamp(+q.y, 70, W.WORLD.h - 70),
            heading: isFinite(q.heading) ? W.normAngle(+q.heading) : 0, speed: 0,
            power: W.clamp(Math.round(+q.power || 12), 8, 24),
            state: 'patrol', cooldown: 14, chaseT: 0, stuckT: 0, wp: null, hot: false
          });
        });
      }
    } else {
      ps.grace = 10;
    }

    st.wind.dir = W.windDir(st.clock);
    st.cam.x = ship.x; st.cam.y = ship.y;
    G.state = st;
    G.battle = null; G.replanT = 0;
    W.Battle.active = false;
    return true;
  }

  function finishNewVoyage(data) {
    if (W.Company && data) W.Company.applyCreation(G.state, data);
    if (W.Story) { G.state.story = null; W.Story.ensureState(G.state); }
    if (W.CompanyCreator && typeof W.CompanyCreator.close === 'function') W.CompanyCreator.close();
    const ms = document.getElementById('main-menu-screen');
    if (ms) ms.classList.add('hidden');
    const ts = document.getElementById('title-screen');
    if (ts) ts.classList.add('hidden');
    /* start the new voyage at the chosen home port */
    const homeId = (G.state.company && G.state.company.homePort) ? G.state.company.homePort : null;
    const homePort = homeId ? W.Ports.byId[homeId] : null;
    if (homePort) {
      const a = homePort.dockAngle;
      const ship = G.state.ship;
      ship.x = homePort.dock.x + Math.cos(a) * 54;
      ship.y = homePort.dock.y + Math.sin(a) * 54;
      ship.heading = a;
      ship.target = null; ship.route = []; ship.speed = 0;
      G.state.cam.x = ship.x; G.state.cam.y = ship.y;
      if (!G.state.visitedPorts) G.state.visitedPorts = [];
      if (G.state.visitedPorts.indexOf(homeId) < 0) G.state.visitedPorts.push(homeId);
      G.state.visitedPorts = G.state.visitedPorts.filter(function (p) { return p === homeId; });
      G.nearPort = homePort;
    } else {
      G.nearPort = nearestPort(G.state.ship.x, G.state.ship.y);
    }
    G.mode = 'sailing'; G.paused = false; G.wakeT = 0; G.autosaveT = 0;
    UI.showGame();
    UI.showHint(HINT_TEXT);
    clearTimeout(G.hintTimer);
    G.hintTimer = setTimeout(UI.hideHint, 12000);
    W.Audio.init(); W.Audio.play('bell');
    const portName = homePort ? homePort.name : 'Port Royal';
    UI.toast('Welcome to ' + portName + ', Captain! Trade here to start your fortune.', 'ok', 3800);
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
      if (G.mode === 'market') { UI.closeMarket(); G.mode = 'sailing'; }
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
      if (G.mode === 'market') { UI.closeMarket(); G.mode = 'sailing'; }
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
    if (W.CompanyCreator && typeof W.CompanyCreator.close === 'function') W.CompanyCreator.close();
    const ms = document.getElementById('main-menu-screen');
    if (ms) ms.classList.add('hidden');
    const ts = document.getElementById('title-screen');
    if (ts) ts.classList.add('hidden');
    G.mode = 'sailing'; G.paused = false; G.wakeT = 0; G.autosaveT = 0;
    G.nearPort = nearestPort(G.state.ship.x, G.state.ship.y);
    UI.showGame();
    W.Audio.init(); W.Audio.play('bell');
    UI.toast('Welcome back, Captain. Your voyage continues.', 'ok', 2600);
    if (W.MainMenu && typeof W.MainMenu.close === 'function') W.MainMenu.close(true);
    return true;
  }

  function dock(port) {
    const st = G.state;
    if (G.mode !== 'sailing' || G.paused || G.battle) return;
    G.mode = 'market';
    st.docked = port.id;
    st.ship.target = null;
    st.ship.route = [];
    st.ship.speed = 0;
    st.ship.scrapCd = 0;
    const a = port.dockAngle;
    st.ship.x = port.dock.x + Math.cos(a) * 34;
    st.ship.y = port.dock.y + Math.sin(a) * 34;
    G.nearPort = null;
    if (!st.visitedPorts) st.visitedPorts = [];
    if (st.visitedPorts.indexOf(port.id) < 0) st.visitedPorts.push(port.id);
    W.Econ.notePrices(st, port.id);
    if (W.Buildings && typeof W.Buildings.has === 'function' && W.Buildings.has(st, port.id, 'hospital')) {
      if (W.Tavern && W.Tavern.state) {
        W.Tavern.state.morale = W.clamp((W.Tavern.state.morale || 0) + 5, 0, 100);
        if (typeof W.Tavern.save === 'function') W.Tavern.save();
      }
    }
    UI.openMarket(port, st);
    UI.hideHint();
    W.Audio.init(); W.Audio.play('bell');
    const ready = W.Contracts.readyAt(st, port.id);
    if (ready.length) {
      const c = ready[0];
      UI.toast('Contract ready: deliver ' + c.qty + ' ' + W.Goods.byId[c.good].name + ' here for ' + W.fmt(c.reward) + ' gold. Open the Tavern and choose Contracts.', 'ok', 4200);
    }
    if (W.Characters && typeof W.Characters.onDock === 'function') W.Characters.onDock(port, st);
    saveGame(false);
  }

  function leavePort() {
    const st = G.state;
    if (G.mode !== 'market') return;
    const port = W.Ports.byId[st.docked];
    st.docked = null;
    st.ship.target = null;
    st.ship.route = [];
    st.ship.speed = 0;
    st.ship.scrapCd = 0;
    if (port) {
      const a = port.dockAngle;
      st.ship.heading = a;
      st.ship.x = port.dock.x + Math.cos(a) * 50;
      st.ship.y = port.dock.y + Math.sin(a) * 50;
      G.nearPort = port;
    }
    G.mode = 'sailing';
    G.autosaveT = 0;
    UI.closeMarket();
    W.Audio.play('click');
    saveGame(false);
  }

  function toggleSail() {
    const ship = G.state.ship;
    ship.sail = ship.sail >= 1 ? 0.5 : 1;
    if (G.mode === 'market') UI.refreshMarket(G.state);
  }

  /* ---------- trading ---------- */
  function deny(msg) {
    UI.toast(msg, 'warn');
    W.Audio.play('deny');
  }

  /* action = 'buy' or 'sell'. unit = 1, 10, 50 or 'max' (trade size chosen in the market) */
  function trade(goodId, action, unit) {
    const st = G.state;
    if (G.mode !== 'market' || !st.docked) return;
    const port = W.Ports.byId[st.docked];
    const good = W.Goods.byId[goodId];
    if (!port || !good) return;
    const ps = st.markets[port.id][goodId];
    const ship = st.ship;
    const all = unit === 'max';
    const want = all ? Infinity : Math.max(1, Math.floor(+unit || 1));
    const buying = action === 'buy';

    if (buying) {
      const maxByStock = Math.max(0, Math.floor(ps.stock) - 5);
      const free = W.Ship.cargoFree(ship);
      const limit = all ? Math.min(maxByStock, free) : Math.min(want, maxByStock, free);
      if (limit <= 0) {
        deny(free <= 0 ? 'Your cargo hold is full.' : 'This market has no stock to sell.');
        return;
      }
      let qty = 0, total = 0;
      for (let k = 0; k < limit; k++) {
        const p = W.Econ.priceAt(ps, good, ps.stock - k);
        if (total + p > ship.gold) break;
        total += p; qty++;
      }
      if (qty === 0) { deny('Not enough gold for even one ' + good.name + '.'); return; }
      const cmult = (W.Charters && typeof W.Charters.buyMult === 'function') ? W.Charters.buyMult(st, port.id) : 1;
      if (cmult !== 1) total = Math.round(total * cmult);
      const fbuy = (W.Factions && typeof W.Factions.buyMult === 'function') ? W.Factions.buyMult(st, port.id) : 1;
      if (fbuy !== 1) total = Math.round(total * fbuy);
      W.Ship.recordBuy(ship, goodId, qty, total);
      W.Econ.applyBuy(ps, qty);
      ship.gold -= total;
      ship.cargo[goodId] = (ship.cargo[goodId] || 0) + qty;
      if (W.Characters && typeof W.Characters.onBuy === 'function') W.Characters.onBuy(st, port.id, goodId, qty);
      W.Audio.play('buy');
      const partial = qty < want;
      const avg = W.Ship.costOf(ship, goodId);
      UI.toast('Bought ' + qty + ' ' + good.name + ' for ' + W.fmt(total) + ' gold.'
        + (avg != null ? ' Average paid: ' + avg.toFixed(1) + ' each.' : '')
        + (partial ? ' Cargo hold or purse is nearly full.' : ''), 'ok');
    } else {
      const owned = ship.cargo[goodId] || 0;
      const qty = all ? owned : Math.min(want, owned);
      if (qty <= 0) { deny('No ' + good.name + ' in your hold to sell.'); return; }
      const avg = W.Ship.costOf(ship, goodId);
      let total = W.Econ.quoteSell(ps, good, qty);
      const fsell = (W.Factions && typeof W.Factions.sellMult === 'function') ? W.Factions.sellMult(st, port.id) : 1;
      if (fsell !== 1) total = Math.round(total * fsell);
      W.Econ.applySell(ps, qty);
      ship.gold += total;
      if (W.Charters && typeof W.Charters.onSell === 'function') W.Charters.onSell(st, port.id, goodId, qty);
      if (W.Company && typeof W.Company.recordTrade === 'function') W.Company.recordTrade(st, total, 'Sold ' + qty + ' ' + good.name + ' at ' + port.name + ' for ' + total + ' gold.');
      const left = owned - qty;
      if (left > 0) ship.cargo[goodId] = left;
      else { delete ship.cargo[goodId]; W.Ship.recordSell(ship, goodId, 0); }
      if (W.Characters && typeof W.Characters.onSell === 'function') W.Characters.onSell(st, port.id, goodId, qty);
      W.Audio.play('sell');
      let plTxt = '';
      if (avg != null) {
        const pl = Math.round(total - qty * avg);
        plTxt = pl > 0 ? ' Profit +' + W.fmt(pl) + ' gold.' : (pl < 0 ? ' Loss -' + W.fmt(Math.abs(pl)) + ' gold.' : ' Break even.');
      }
      UI.toast('Sold ' + qty + ' ' + good.name + ' for ' + W.fmt(total) + ' gold.' + plTxt, 'ok');
    }

    W.Econ.notePrices(st, port.id);
    if (W.Factions) {
      const fid = W.Factions.portFaction(port.id);
      if (fid) W.Factions.addRep(st, fid, 1, 'trade', true);
    }
    UI.refreshMarket(st);
    if (W.Captains && typeof W.Captains.addXp === 'function') W.Captains.addXp(st.ship, 2, st);
    saveGame(false);
  }

  function hire(qty) {
    const st = G.state;
    if (G.mode !== 'market') return;
    const ship = st.ship;
    const room = ship.maxCrew - ship.crew;
    if (room <= 0) { deny('Your crew is already at full strength.'); return; }
    const afford = Math.floor(ship.gold / W.CREW_COST);
    const n = Math.min(qty, room, afford);
    if (n <= 0) { deny('Not enough gold to hire a sailor.'); return; }
    ship.crew += n;
    ship.gold -= n * W.CREW_COST;
    W.Audio.play('buy');
    UI.toast('Hired ' + n + ' sailor' + (n > 1 ? 's' : '') + ' for ' + W.fmt(n * W.CREW_COST) + ' gold.', 'ok');
    UI.refreshMarket(st);
    saveGame(false);
  }

  function repair(kind) {
    const st = G.state;
    if (G.mode !== 'market') return;
    const ship = st.ship;
    const missing = Math.ceil(ship.maxHull - ship.hull);
    if (missing <= 0) { deny('The hull is already sound.'); return; }
    const rate = (W.Buildings && typeof W.Buildings.repairRate === 'function') ? W.Buildings.repairRate(st) : W.REPAIR_COST;
    let pts = kind === 'full' ? missing : Math.min(10, missing);
    pts = Math.min(pts, Math.floor(ship.gold / rate));
    if (pts <= 0) { deny('Not enough gold for repairs.'); return; }
    const cost = Math.round(pts * rate);
    ship.hull = Math.min(ship.maxHull, ship.hull + pts);
    ship.gold -= cost;
    W.Audio.play('buy');
    UI.toast('Repaired ' + pts + ' hull point' + (pts > 1 ? 's' : '') + ' for ' + W.fmt(cost) + ' gold.', 'ok');
    UI.refreshMarket(st);
    saveGame(false);
  }

  /* ---------- pirates ---------- */
  function openEncounter(p) {
    if (G.encounter) return;
    const st = G.state;
    G.encounter = p;
    st.ship.speed = 0;
    UI.openEncounter(p, W.Pirates.demand(st.ship), st.ship);
    W.Audio.play('cannon');
    W.Audio.setSail(0);
  }

  function resolveEncounter(choice) {
    const p = G.encounter;
    if (!p || G.mode !== 'sailing') return;
    const st = G.state;
    const ship = st.ship;
    G.encounter = null;
    UI.closeEncounter();
    if (choice === 'fight') {
      /* Fight starts a real sea battle: broadsides at sea */
      const r = W.Battle.start(st, p);
      if (r.ok) {
        UI.hideHint();
        UI.toast('Battle stations! Press Fire when ready. The crew aims the guns and turns the ship for you.', 'warn', 3600);
      } else {
        /* no room for a sea battle here: settle it at once */
        const res = W.Pirates.fight(ship, p, Math.random);
        if (res && res.win !== false && W.Captains && typeof W.Captains.addXp === 'function') W.Captains.addXp(ship, 25, st);
        W.Pirates.letGo(st, p);
        UI.toast(res.msg, res.win === false ? 'warn' : 'ok', 4200);
      }
    } else if (choice === 'flee') {
      const res = W.Pirates.flee(ship, p, Math.random);
      W.Audio.play('cannon');
      W.Pirates.letGo(st, p);
      UI.toast(res.msg, 'warn', 4200);
    } else {
      const res = W.Pirates.pay(ship, p);
      W.Audio.play('buy');
      W.Pirates.letGo(st, p);
      UI.toast(res.msg, 'ok', 4200);
    }
    G.autosaveT = 0;
    saveGame(false);
  }

  /* ---------- courses and marks ---------- */
  function setCourseTo(st, pt) {
    const ship = st.ship;
    const c = W.Chart.courseToPoint(pt, ship);
    ship.target = c.target;
    ship.route = c.route;
  }

  /* While a mark is set, keep the course clear: re-plan if land gets in the way */
  function steerMark(st, dt) {
    const ship = st.ship, m = st.mark;
    if (!m) return;
    if (G.replanT > 0) { G.replanT = Math.max(0, G.replanT - dt); return; }
    const dMark = Math.hypot(m.x - ship.x, m.y - ship.y);
    if (dMark < 30) return;
    let need = false;
    if (!ship.target) {
      need = dMark > 40;
    } else if (dMark > 50) {
      const fx = ship.x + Math.cos(ship.heading) * 54, fy = ship.y + Math.sin(ship.heading) * 54;
      if (W.World.islandAt(fx, fy, 15)) need = true;
    }
    if (!need) return;
    G.replanT = 0.3;
    setCourseTo(st, { x: m.x, y: m.y });
  }

  /* ---------- input callbacks ---------- */
  function onFirstGesture() {
    W.Audio.init();
  }

  /* Set a direct course to a port pier; W.Chart goes around the island if land is in the way */
  function sailToPort(port) {
    const ship = G.state.ship;
    const c = W.Chart.courseTo(port, ship);
    ship.target = c.target;
    ship.route = c.route;
    W.Audio.play('click');
    W.Render.pingAt(c.approach.x, c.approach.y);
    UI.hideHint();
  }

  function onTap(sx, sy) {
    if (G.mode !== 'sailing' || G.paused || G.battle) return;
    W.Audio.init();
    const st = G.state;
    const wp = W.Render.screenToWorld(sx, sy, st.cam);

    /* tapped a port that is within reach? open it */
    if (G.nearPort) {
      const d = W.dist(wp.x, wp.y, G.nearPort.dock.x, G.nearPort.dock.y);
      const far = W.dist(st.ship.x, st.ship.y, wp.x, wp.y) < 70;
      if (d < 95 || far) { dock(G.nearPort); return; }
    }

    /* tapped any port or its island: sail to its pier */
    const portHit = W.Chart.portAt(wp);
    if (portHit) { sailToPort(portHit); return; }

    if (wp.x < 50 || wp.y < 50 || wp.x > W.WORLD.w - 50 || wp.y > W.WORLD.h - 50) {
      UI.toast('That is the edge of the chart, Captain.', 'warn');
      W.Audio.play('deny');
      return;
    }
    if (W.World.islandAt(wp.x, wp.y, 20)) {
      UI.toast('Ships cannot sail on land. Tap open water.', 'warn');
      W.Audio.play('deny');
      return;
    }
    G.replanT = 0;
    setCourseTo(st, { x: wp.x, y: wp.y });
    W.Audio.play('click');
    W.Render.pingAt(wp.x, wp.y);
    UI.hideHint();
  }

  function onKey(e) {
    if (W.isTextEntryTarget && W.isTextEntryTarget(e.target)) return;
    const cc = document.getElementById('company-create-screen');
    if (cc && !cc.classList.contains('hidden')) return;
    const k = e.key;

    if (G.encounter) {
      const c = k.toLowerCase();
      if (c === 'f') resolveEncounter('fight');
      else if (c === 'r') resolveEncounter('flee');
      else if (c === 'p') resolveEncounter('pay');
      return;
    }

    if (G.battle && !G.paused && (k === ' ' || k === 'f' || k === 'F')) {
      e.preventDefault();
      if (!e.repeat) W.Battle.fire(G.state);
      return;
    }

    if (k === 'Escape') {
      if (!document.getElementById('help-screen').classList.contains('hidden')) { UI.closeHelp(); return; }
      if (!document.getElementById('menu-screen').classList.contains('hidden')) { resume(); return; }
      if (G.mode === 'market') { leavePort(); return; }
      if (G.mode === 'sailing' && !G.paused) { openMenu(); return; }
      return;
    }
    if (G.mode === 'title' || G.paused) return;

    if (k === 'm' || k === 'M') {
      UI.setMuteIcon(W.Audio.toggleMute());
      return;
    }
    if (G.mode === 'market') return;

    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' || k === ' ') e.preventDefault();
    if (e.repeat) return;

    if (k === 'ArrowUp' || k === 'w' || k === 'W') { G.state.ship.sail = 1; W.Audio.play('click'); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { G.state.ship.sail = 0.5; W.Audio.play('click'); }
    else if (k === 'e' || k === 'E' || k === 'Enter') {
      if (G.nearPort) dock(G.nearPort);
      else { UI.toast('No port is close enough. Sail nearer to a pier.', 'warn'); W.Audio.play('deny'); }
    }
  }

  function getCtrl() {
    const st = G.state;
    const p = W.Input.pointer;
    const b = G.battle;
    if (p.active && p.moved) {
      /* the player takes the helm by hand */
      if (b) { b.helm = false; b.queued = false; }
      const dx = p.x - p.sx, dy = p.y - p.sy;
      const d = Math.hypot(dx, dy) || 1;
      st.ship.target = null;
      st.ship.route = [];
      return { point: { x: st.ship.x + (dx / d) * 400, y: st.ship.y + (dy / d) * 400 }, steer: 0 };
    }
    const keys = W.Input.keys;
    let steer = 0;
    if (keys.has('ArrowLeft') || keys.has('a') || keys.has('A')) steer -= 1;
    if (keys.has('ArrowRight') || keys.has('d') || keys.has('D')) steer += 1;
    if (steer) {
      if (b) { b.helm = false; b.queued = false; }
      return { point: null, steer: steer };
    }
    /* in a sea battle the crew takes the helm when the player asks for a shot */
    if (b && b.helm) {
      const ship = st.ship, h = b.helmWant;
      return { point: { x: ship.x + Math.cos(h) * 420, y: ship.y + Math.sin(h) * 420 }, steer: 0 };
    }
    return { point: null, steer: 0 };
  }

  function openMenu() {
    if (G.mode !== 'sailing' || G.encounter) return;
    G.paused = true;
    UI.showMenu();
  }
  function resume() {
    G.paused = false;
    UI.hideMenu();
  }

  /* ---------- main loop ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    const now = ts / 1000;
    let dt = now - G.last;
    G.last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    G.t += dt;

    const st = G.state;

    if (G.mode === 'title') {
      st.wind.dir = W.windDir(st.clock + G.t * 2.2);
    } else if (G.mode === 'sailing' && !G.paused && !G.encounter) {
      st.clock += dt;
      st.wind.dir = W.windDir(st.clock);

      const ev = W.Ship.update(st.ship, dt, getCtrl(), st.wind, W.World);
      if (ev.damage) {
        UI.toast('Reefs scrape the hull! -' + ev.damage + ' hull. Repair it in port.', 'warn');
        W.Audio.play('thud');
      } else if (ev.hit) {
        W.Audio.play('thud');
      }

      /* pirates, or the sea battle in progress */
      if (G.battle) {
        W.Battle.tick(st, dt, st.wind);
      } else {
        const pev = W.Pirates.update(st, dt, st.wind);
        if (pev.sighted.length) {
          const p = pev.sighted[0];
          UI.toast('The ' + p.name + ' is chasing you! Keep full sail to outrun her, or run for a port.', 'warn', 3600);
          W.Audio.play('alarm');
        }
        if (pev.caught) openEncounter(pev.caught);
      }
      steerMark(st, dt);

      /* days pass as you sail */
      const before = Math.floor(st.day);
      st.day += dt / W.DAY_SECONDS;
      if (Math.floor(st.day) > before) {
        const news = W.Econ.daily(st, Math.random);
        if (news) {
          st.news.unshift(news);
          if (st.news.length > 6) st.news.length = 6;
          UI.toast(news.text, 'news');
        }
        const gone = W.Contracts.tickDay(st);
        if (gone.length) {
          const ex = gone[0];
          UI.toast('Contract expired: ' + ex.qty + ' ' + W.Goods.byId[ex.good].name + ' for ' + W.Ports.byId[ex.to].name
            + ' was not delivered in time.', 'warn', 3800);
        }
      }

      /* port proximity */
      const near = nearestPort(st.ship.x, st.ship.y);
      if ((near ? near.id : null) !== (G.nearPort ? G.nearPort.id : null)) {
        G.nearPort = near;
        if (near) W.Audio.play('bell');
      }

      W.Audio.setSail(0.12 + W.clamp(st.ship.speed / 150, 0, 1) * 0.88);

      /* autosave */
      G.autosaveT += dt;
      if (G.autosaveT > 7) { G.autosaveT = 0; saveGame(false); }
    } else if (G.mode === 'market') {
      st.wind.dir = W.windDir(st.clock);
      W.Audio.setSail(0);
    } else if (G.paused) {
      W.Audio.setSail(0);
    } else if (G.encounter) {
      st.wind.dir = W.windDir(st.clock);
      W.Audio.setSail(0);
    }

    if (st && W.Routes && typeof W.Routes.update === 'function' && !G.paused && G.mode !== 'title' && G.mode !== 'create') {
      try { W.Routes.update(st, dt); } catch (e) {}
    }
    if (st && W.Autonomous && typeof W.Autonomous.update === 'function' && !G.paused && G.mode !== 'title' && G.mode !== 'create') {
      try { W.Autonomous.ensureState(st); W.Autonomous.update(st, dt); } catch (e) {}
    }
    if (st && W.Charters && typeof W.Charters.update === 'function' && !G.paused && G.mode !== 'title' && G.mode !== 'create') {
      try { W.Charters.update(st, dt); } catch (e) {}
    }
    W.Fog.tick(st);
    W.View.updateCamera(G, dt, false);
    W.View.updateWake(G, dt);
    W.MiniMap.draw(st);

    UI.updateHud(st, G.nearPort, G.mode, G.battle);
    W.Render.render(st, G.t, dt, { nearPort: G.nearPort, mode: G.mode, battle: G.battle });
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
    G.paused = false;
    saveGame(false);
    UI.toast('Ship moved to open water.', 'ok');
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
