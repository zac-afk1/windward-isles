/* Windward · main loop, state, input, camera, boot */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const M = {};

  function freshState() {
    const st = {
      ship: null, ships: [], activeShip: 0,
      ports: {}, markets: W.Econ.create(),
      day: 0, clock: 0, wind: { dir: 0 },
      known: {}, visitedPorts: ['port_royal'],
      news: [], log: [], contracts: { list: [], done: 0 },
      cam: { x: W.WORLD.w / 2, y: W.WORLD.h / 2 },
      mark: null, wake: [],
      pirates: { list: [] },
      nations: { list: [], nextId: 1, timer: 0 },
      routes: [], _routeNextId: 0,
      buildings: {},
      escort: null, battle: null,
      mode: 'sailing',
      saveSlot: 0,
      docked: 'port_royal',
      paused: false,
      version: W.VERSION
    };
    const ship = W.Ships.createShip('sloop', 0, 0, 0);
    ship.x = W.PORTS[0].dock.x; ship.y = W.PORTS[0].dock.y;
    ship.heading = W.PORTS[0].dockAngle || 0;
    ship.gold = W.START_GOLD; ship.crew = W.START_CREW;
    ship.hull = ship.maxHull;
    st.ship = ship; st.ships = [ship]; st.activeShip = 0;
    W.Ships.ensureState(st);
    W.Ships.sync(st);
    W.Buildings.ensureState(st);
    W.Buildings.sync(st);
    W.Routes.ensureState(st);
    W.Nations.ensureState(st);
    return st;
  }

  M.state = null;

  M.init = function () {
    M.state = freshState();
    const st = M.state;
    W.Ports.init(st);
    W.Econ.init(st);
    W.Buildings.ensureState(st);
    W.Routes.ensureState(st);
    W.Nations.ensureState(st);
    W.Save.load(st);
    W.Ships.ensureState(st);
    W.Ships.sync(st);
    W.Buildings.sync(st);
    W.Routes.ensureState(st);
    W.Nations.ensureState(st);
    M.bootUI();
    M.loop();
  };

  M.bootUI = function () {
    W.UI.init(M.state);
    W.Render.init(document.getElementById('sea'));
    W.Input.init(M.state);
    window.addEventListener('resize', function () { W.Render.resize(); });
    W.Render.resize();
  };

  let last = 0;
  M.loop = function (now) {
    requestAnimationFrame(M.loop);
    now = now || performance.now();
    if (!last) last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const st = M.state;
    if (!st || st.paused) return;
    M.update(st, dt);
    W.Render.render(st, st._t || 0, dt, M.viewOpts());
    st._t = (st._t || 0) + dt;
  };

  M.viewOpts = function () {
    const st = M.state;
    return { mode: st.mode, battle: st.battle, nearPort: M.nearPort(st) };
  };

  M.nearPort = function (st) {
    if (!st || !st.ship) return null;
    const s = st.ship;
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      if (W.dist(s.x, s.y, p.dock.x, p.dock.y) < 52) return p;
    }
    return null;
  };

  M.update = function (st, dt) {
    const ship = st.ship;
    if (!ship) return;
    /* wind */
    st.wind.dir += (Math.random() - 0.5) * 0.02 * dt;
    /* sailing */
    if (st.mode === 'sailing') {
      const ctrl = W.Input.ctrl();
      const ev = W.Ship.update(ship, dt, ctrl, st.wind, W.World);
      if (ev.reachedTarget) { /* nothing special */ }
      /* wake */
      if (ship.speed > 12) {
        st.wake = st.wake || [];
        st.wake.push({ x: ship.x - Math.cos(ship.heading) * 16, y: ship.y - Math.sin(ship.heading) * 16, r: 6, life: 1 });
      }
      for (let i = st.wake.length - 1; i >= 0; i--) {
        st.wake[i].life -= dt * 0.6;
        st.wake[i].r += dt * 6;
        if (st.wake[i].life <= 0) st.wake.splice(i, 1);
      }
      /* camera follow */
      st.cam.x += (ship.x - st.cam.x) * (1 - Math.pow(0.001, dt));
      st.cam.y += (ship.y - st.cam.y) * (1 - Math.pow(0.001, dt));
      /* pirates */
      W.Pirates.update(st, dt);
      /* nations */
      W.Nations.update(st, dt);
      /* routes */
      W.Routes.update(st, dt);
      /* encounter check */
      W.Pirates.checkEncounter(st);
      /* mark arrival */
      if (st.mark) {
        const d = W.dist(ship.x, ship.y, st.mark.x, st.mark.y);
        if (d < 22) { st.mark = null; W.UI.toast('Mark reached.'); }
      }
      /* dock */
      const near = M.nearPort(st);
      if (near && ship.speed < 18) {
        ship.speed = 0; ship.target = null; ship.route = [];
        st.docked = near.id;
        st.mode = 'docked';
        W.UI.onDock(st, near);
      }
    }
    /* day clock */
    st.clock += dt;
    if (st.clock >= W.DAY_SECONDS) { st.clock -= W.DAY_SECONDS; st.day += 1; W.Econ.tick(st); W.UI.onDay(st); }
    /* autosave */
    st._saveT = (st._saveT || 0) + dt;
    if (st._saveT > 30) { st._saveT = 0; W.Save.save(st); }
  };

  W.Main = M;
  window.addEventListener('DOMContentLoaded', function () { M.init(); });
})();
