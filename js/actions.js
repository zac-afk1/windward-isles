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
    if (r.contract && r.contract.characterQuest && W.Characters && typeof W.Characters.onQuestComplete === 'function') {
      setTimeout(function () { try { W.Characters.onQuestComplete(st, r.contract); } catch (e) {} }, 2600);
    }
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

  W.Actions = A;
})();
