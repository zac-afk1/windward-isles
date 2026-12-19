/* Windward · follow camera and ship wake */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const V = {};

  V.updateWake = function (G, dt) {
    const st = G.state;
    const ship = st.ship;
    G.wakeT -= dt;
    if (G.mode === 'sailing' && !G.paused && ship.speed > 28 && G.wakeT <= 0) {
      G.wakeT = 0.055;
      const c = Math.cos(ship.heading), s = Math.sin(ship.heading);
      const side = (Math.random() - 0.5) * 16;
      st.wake.push({
        x: ship.x - c * 38 - s * side,
        y: ship.y - s * 38 + c * side,
        life: 1, r: 3 + Math.random() * 3
      });
      if (st.wake.length > 110) st.wake.shift();
    }
    for (let i = st.wake.length - 1; i >= 0; i--) {
      st.wake[i].life -= dt * 0.62;
      if (st.wake[i].life <= 0) st.wake.splice(i, 1);
    }
  };

  V.updateCamera = function (G, dt, snap) {
    const st = G.state;
    const cam = st.cam;
    const view = W.Render.getView();
    const scale = W.Render.scaleFor();
    const halfW = view.w / 2 / scale, halfH = view.h / 2 / scale;
    let tx, ty, k;

    if (G.mode === 'title') {
      const pr = W.Ports.byId.port_royal;
      tx = pr.x + 130 + Math.sin(G.t * 0.07) * 120;
      ty = pr.y - 40 + Math.cos(G.t * 0.05) * 80;
      k = 1 - Math.exp(-dt * 1.2);
    } else {
      const ship = st.ship;
      if (G.battle && G.battle.p) {
        /* in a sea battle, keep both ships on screen */
        tx = (ship.x + G.battle.p.x) / 2;
        ty = (ship.y + G.battle.p.y) / 2;
        k = snap ? 1 : 1 - Math.exp(-dt * 3.0);
      } else {
        const lead = 0.28;
        tx = ship.x + Math.cos(ship.heading) * ship.speed * lead;
        ty = ship.y + Math.sin(ship.heading) * ship.speed * lead;
        k = snap ? 1 : 1 - Math.exp(-dt * 3.4);
      }
    }
    tx = W.clamp(tx, Math.min(halfW, W.WORLD.w / 2), Math.max(W.WORLD.w - halfW, W.WORLD.w / 2));
    ty = W.clamp(ty, Math.min(halfH, W.WORLD.h / 2), Math.max(W.WORLD.h - halfH, W.WORLD.h / 2));
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  };

  W.View = V;
})();
