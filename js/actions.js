/* Windward · market actions for tavern contracts and ship upgrades */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  let ctx = null;
  const A = {};

  /* ctx = { state(), mode(), deny(msg), save(), toast(msg, kind, ms), refresh(st) } */
  A.init = function (c) { ctx = c; };

  A.acceptContract = function (id, portId) {
    const st = ctx.state();
    if (ctx.mode() !== 'market' || !st.docked) return;
    const r = W.Contracts.accept(st, portId || st.docked, id);
    if (!r.ok) { ctx.deny(r.msg); return; }
    const ct = r.contract;
    W.Audio.play('buy');
    ctx.toast('Contract taken: take ' + ct.qty + ' ' + W.Goods.byId[ct.good].name + ' to ' + W.Ports.byId[ct.to].name
      + '. Reward ' + W.fmt(ct.reward) + ' gold, ' + ct.days + ' days.', 'ok', 4200);
    ctx.refresh(st);
    ctx.save();
  };

  A.deliverContract = function (id) {
    const st = ctx.state();
    if (ctx.mode() !== 'market') return;
    const r = W.Contracts.deliver(st, id);
    if (!r.ok) { ctx.deny(r.msg); return; }
    W.Audio.play('sell');
    ctx.toast(r.msg, 'ok', 4200);
    ctx.refresh(st);
    ctx.save();
  };

  A.buyUpgrade = function (id) {
    const st = ctx.state();
    if (ctx.mode() !== 'market') return;
    const r = W.Upgrades.buy(st.ship, id);
    if (!r.ok) { ctx.deny(r.msg); return; }
    W.Audio.play('buy');
    ctx.toast(r.msg, 'ok', 3600);
    ctx.refresh(st);
    ctx.save();
  };

  /* Port X button: ensure it leaves port like "Set Sail" */
  document.addEventListener('click', function (e) {
    const btn = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('#m-close') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    if (W.UI && W.UI.handlers && typeof W.UI.handlers.leavePort === 'function') W.UI.handlers.leavePort();
  }, true);
  document.addEventListener('touchend', function (e) {
    const btn = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('#m-close') : null;
    if (!btn) return;
    e.preventDefault();
    if (W.UI && W.UI.handlers && typeof W.UI.handlers.leavePort === 'function') W.UI.handlers.leavePort();
  }, { capture: true, passive: false });

  W.Actions = A;
})();
