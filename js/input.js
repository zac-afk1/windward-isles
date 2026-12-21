/* Windward · pointer (touch / mouse) and keyboard input */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const I = {
    keys: new Set(),
    pointer: { active: false, moved: false, id: null, sx: 0, sy: 0, x: 0, y: 0 }
  };

  I.init = function (canvas, handlers) {
    const p = I.pointer;

    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (p.active) return; /* first finger only */
      p.active = true; p.moved = false; p.id = e.pointerId;
      p.sx = e.clientX; p.sy = e.clientY; p.x = e.clientX; p.y = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      if (handlers.onDown) handlers.onDown(e);
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!p.active || e.pointerId !== p.id) return;
      p.x = e.clientX; p.y = e.clientY;
      if (!p.moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 10) p.moved = true;
    });

    function end(e) {
      if (!p.active || e.pointerId !== p.id) return;
      const wasMoved = p.moved;
      const x = p.x, y = p.y;
      p.active = false; p.moved = false; p.id = null;
      if (!wasMoved && e.type === 'pointerup' && handlers.onTap) handlers.onTap(x, y);
    }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('lostpointercapture', function (e) {
      if (p.active && e.pointerId === p.id) { p.active = false; p.moved = false; p.id = null; }
    });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    window.addEventListener('keydown', function (e) {
      if (W.isTextEntryTarget && W.isTextEntryTarget(e.target)) return;
      I.keys.add(e.key);
      if (handlers.onKey) handlers.onKey(e);
    });
    window.addEventListener('keyup', function (e) {
      if (W.isTextEntryTarget && W.isTextEntryTarget(e.target)) return;
      I.keys.delete(e.key);
    });
    window.addEventListener('blur', function () {
      I.keys.clear(); p.active = false; p.moved = false; p.id = null;
    });
  };

  W.Input = I;
})();
