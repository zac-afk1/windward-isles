let Game = {
  day: 1,
  paused: false,
  running: false,
  lastTime: 0,
  tick(dt) {
    if (this.paused) return;
    // Advance day
    const daySec = 60;
    this._dayAcc = (this._dayAcc || 0) + dt;
    if (this._dayAcc >= daySec) {
      this._dayAcc -= daySec;
      this.day++;
      if (typeof Economy !== 'undefined') Economy.dailyUpdate();
      if (typeof Contracts !== 'undefined') Contracts.dailyUpdate();
      if (typeof Pirates !== 'undefined') Pirates.dailyUpdate();
      if (typeof Factions !== 'undefined') Factions.dailyUpdate();
    }
    // Update ship
    if (Player && Player.ship) {
      Ship.update(dt, Player.ship);
      // stuck detection
      if (Player.ship._stuckTimer > 0) {
        Player.ship._stuckTimer -= dt;
        if (Player.ship._stuckTimer <= 0) {
          Player.ship._stuckTimer = 0;
          Player.ship._stuck = false;
        }
      }
    }
    // Update pirates
    if (typeof Pirates !== 'undefined') Pirates.update(dt);
    // Update combat
    if (typeof Combat !== 'undefined' && Combat.active) Combat.update(dt);
    // Update fog
    if (typeof Fog !== 'undefined') Fog.update(Player.ship);
    // Update UI
    UI.updateHUD();
    // Auto save every 30s
    this._saveAcc = (this._saveAcc || 0) + dt;
    if (this._saveAcc >= 30) {
      this._saveAcc = 0;
      Save.saveNow();
    }
  },
  start() {
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.loop.bind(this));
  },
  loop(now) {
    if (!this.running) return;
    const dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (dt < 0.5) this.tick(dt);
    requestAnimationFrame(this.loop.bind(this));
  },
  pause() { this.paused = true; },
  resume() { this.paused = false; this.lastTime = performance.now(); }
};

let Player = {
  ship: null,
  init() {
    this.ship = Ship.create();
    if (Save.hasSave()) Save.load();
  }
};

function resetShip() {
  const s = Player.ship;
  if (!s) return;
  // Find nearest clear water with ~50 units margin from land
  const margin = 50;
  const step = 8;
  let best = null;
  let bestDist = Infinity;
  // Search in expanding rings around current position up to 200 units
  for (let r = 0; r <= 200; r += step) {
    const n = Math.max(8, Math.round(2 * Math.PI * r / step));
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2;
      const x = s.x + Math.cos(ang) * r;
      const y = s.y + Math.sin(ang) * r;
      // check clear water: no land within margin
      let clear = true;
      for (let a = 0; a < 12; a++) {
        const aa = (a / 12) * Math.PI * 2;
        const px = x + Math.cos(aa) * margin;
        const py = y + Math.sin(aa) * margin;
        if (World.isLand(px, py)) { clear = false; break; }
      }
      if (!clear) continue;
      // also ensure center not land
      if (World.isLand(x, y)) continue;
      const d = Math.hypot(x - s.x, y - s.y);
      if (d < bestDist) { bestDist = d; best = { x, y }; }
    }
    if (best && bestDist <= r + step) break;
  }
  if (!best) {
    // fallback: push outward from nearest shore
    const ns = World.nearestShore(s.x, s.y);
    if (ns) {
      best = { x: s.x + ns.nx * 80, y: s.y + ns.ny * 80 };
    } else {
      best = { x: s.x, y: s.y };
    }
  }
  // Move ship
  s.x = best.x;
  s.y = best.y;
  s.vx = 0;
  s.vy = 0;
  s.speed = 0;
  s._stuck = false;
  s._stuckTimer = 0;
  // Heading: toward destination or open water
  if (s.destination && s.destination.x != null) {
    const dx = s.destination.x - s.x;
    const dy = s.destination.y - s.y;
    if (Math.hypot(dx, dy) > 1) s.heading = Math.atan2(dy, dx);
  } else if (World.nearestShore) {
    const ns = World.nearestShore(s.x, s.y);
    if (ns) s.heading = Math.atan2(ns.ny, ns.nx);
  }
  // keep voyage state: gold, cargo, crew, hull, day, destination, contracts, routes unchanged (already on s / global)
  Save.saveNow();
  UI.toast('Ship moved to open water.');
  if (typeof Game !== 'undefined' && Game.resume) Game.resume();
}

// Register resetShip globally
window.resetShip = resetShip;

// Wire UI handlers that reference resetShip if needed
if (typeof UI !== 'undefined' && UI.el && UI.el.menuResetShip) {
  UI.el.menuResetShip.addEventListener('click', () => { resetShip(); UI.closeMenu(); });
}

// Boot
window.addEventListener('DOMContentLoaded', () => {
  Player.init();
  UI.init();
  Game.start();
});