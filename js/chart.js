/* Windward · chart taps: which port was tapped and the course to its pier */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const Ch = {};

  /* The port whose pier or island is under a tapped world point, or null */
  Ch.portAt = function (wp) {
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      if (W.dist(wp.x, wp.y, p.dock.x, p.dock.y) < 95) return p;
      const lim = p.r * 1.5 + 36;
      const dx = wp.x - p.x, dy = wp.y - p.y;
      if (dx * dx + dy * dy < lim * lim && W.World.islandAt(wp.x, wp.y, 26)) return p;
    }
    return null;
  };

  function segmentBlocked(x0, y0, x1, y1) {
    const d = W.dist(x0, y0, x1, y1);
    const n = Math.max(1, Math.ceil(d / 24));
    for (let i = 3; i <= n; i++) {
      const k = i / n;
      if (W.World.islandAt(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 14)) return true;
    }
    return false;
  }

  /* Open-water waypoints from the ship around a port island to its pier */
  function routeAround(port, sx, sy, approach) {
    const isl = port.isle;
    const a0 = Math.atan2(sy - isl.y, sx - isl.x);
    const a1 = port.dockAngle;
    const diff = W.normAngle(a1 - a0);
    const sign = diff >= 0 ? 1 : -1;
    const steps = Math.max(1, Math.ceil(Math.abs(diff) / 0.42));
    const pts = [];
    for (let i = 1; i < steps; i++) {
      const a = a0 + sign * (Math.abs(diff) * i / steps);
      const r = W.World.coastR(isl, a) + 84;
      pts.push({ x: isl.x + Math.cos(a) * r, y: isl.y + Math.sin(a) * r });
    }
    pts.push(approach);
    return pts;
  }

  /* The first island that blocks a straight line, or null */
  function blockAt(x0, y0, x1, y1) {
    const d = W.dist(x0, y0, x1, y1);
    const n = Math.max(1, Math.ceil(d / 24));
    for (let i = 2; i <= n; i++) {
      const k = i / n;
      const isl = W.World.islandAt(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 22);
      if (isl) return isl;
    }
    return null;
  }

  /* Open-water course to any sea point: { target, route }. Goes around islands in the way. */
  Ch.courseToPoint = function (pt, ship) {
    let cur = { x: ship.x, y: ship.y };
    const pts = [];
    for (let pass = 0; pass < 4; pass++) {
      const isl = blockAt(cur.x, cur.y, pt.x, pt.y);
      if (!isl) break;
      const a0 = Math.atan2(cur.y - isl.y, cur.x - isl.x);
      const a1 = Math.atan2(pt.y - isl.y, pt.x - isl.x);
      const diff = W.normAngle(a1 - a0);
      const sign = diff >= 0 ? 1 : -1;
      const steps = Math.max(2, Math.ceil(Math.abs(diff) / 0.45));
      let last = cur;
      for (let i = 1; i < steps; i++) {
        const a = a0 + sign * (Math.abs(diff) * i / steps);
        const r = W.World.coastR(isl, a) + 84;
        last = {
          x: W.clamp(isl.x + Math.cos(a) * r, 70, W.WORLD.w - 70),
          y: W.clamp(isl.y + Math.sin(a) * r, 70, W.WORLD.h - 70)
        };
        pts.push(last);
      }
      if (last === cur) break;
      cur = last;
    }
    pts.push({ x: pt.x, y: pt.y });
    return { target: pts[0], route: pts.slice(1) };
  };

  /* Course to a pier: { target, route, approach }. Goes around the island if land is in the way. */
  Ch.courseTo = function (port, ship) {
    const a = port.dockAngle;
    /* aim a little past the pier, in open water, so the ship stops inside trading range */
    const approach = { x: port.dock.x + Math.cos(a) * 30, y: port.dock.y + Math.sin(a) * 30 };
    const pts = segmentBlocked(ship.x, ship.y, approach.x, approach.y)
      ? routeAround(port, ship.x, ship.y, approach)
      : [approach];
    return { target: pts[0], route: pts.slice(1), approach: approach };
  };

  W.Chart = Ch;
})();
