/* Windward · Charter menu UI */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = { open: false, els: {} };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function saveGame() { try { if (W.Save && W.Save.save && W.game && W.game.state) W.Save.save(W.game.state); } catch (e) {} }
  function game() { return W.game || null; }
  function fmt(n) { if (typeof W.fmt === 'function') return W.fmt(n); return String(Math.round(n)); }
  function goodName(id) { const g = W.Goods && W.Goods.byId ? W.Goods.byId[id] : null; return g ? g.name : id; }
  function portName(id) { const p = W.Ports && W.Ports.byId ? W.Ports.byId[id] : null; return p ? p.name : 'port'; }

  function addHeaderButton() {
    const head = document.querySelector('#market-screen .m-head-btns');
    if (!head) return false;
    if ($('btn-charters')) return true;
    const btn = document.createElement('button');
    btn.id = 'btn-charters';
    btn.className = 'btn small ghost charter-open-btn';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open charters');
    btn.innerHTML = 'Charters';
    btn.addEventListener('click', function () { sfx('click'); C.show(); });
    const routesBtn = $('btn-routes');
    if (routesBtn && routesBtn.parentNode === head) head.insertBefore(btn, routesBtn.nextSibling);
    else head.insertBefore(btn, head.firstChild);
    return true;
  }

  function buildPanel() {
    const app = $('app') || document.body;
    if ($('charter-screen')) return;
    const screen = document.createElement('div');
    screen.id = 'charter-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="charter-panel panel dark" role="dialog" aria-modal="true" aria-labelledby="charter-title">'
      + '<div class="charter-head">'
      + '<div><h2 id="charter-title">Town Charters</h2><p id="charter-sub">Towns pay you to keep them supplied</p></div>'
      + '<button class="icon-btn light" data-act="close" aria-label="Close charters" title="Close">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>'
      + '</button></div>'
      + '<div class="charter-strip">'
      + '<div class="tav-stat"><span>Gold</span><b id="charter-gold">0</b></div>'
      + '<div class="tav-stat"><span>Active</span><b id="charter-active">0</b></div>'
      + '</div>'
      + '<div class="charter-body" id="charter-body"></div>'
      + '<div class="charter-log" id="charter-log"></div>'
      + '</div>';
    app.appendChild(screen);
    C.els.screen = screen;
    C.els.body = $('charter-body');
    C.els.gold = $('charter-gold');
    C.els.active = $('charter-active');
    C.els.sub = $('charter-sub');
    C.els.log = $('charter-log');

    screen.addEventListener('click', function (e) {
      const closeBtn = e.target.closest ? e.target.closest('[data-act="close"]') : null;
      if (closeBtn) { C.hide(); return; }
      if (e.target === screen) { C.hide(); return; }
      const acceptBtn = e.target.closest ? e.target.closest('button[data-accept]') : null;
      if (acceptBtn && !acceptBtn.disabled) {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Charters.accept(+acceptBtn.getAttribute('data-accept'));
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'ok'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot accept.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        C.render();
        return;
      }
      const cancelBtn = e.target.closest ? e.target.closest('button[data-cancel]') : null;
      if (cancelBtn && !cancelBtn.disabled) {
        sfx('click');
        const G = game(); const st = G && G.state;
        const r = W.Charters.cancel(+cancelBtn.getAttribute('data-cancel'));
        if (r && r.ok) { if (W.UI && W.UI.toast) W.UI.toast(r.msg, 'warn'); }
        else { if (W.UI && W.UI.toast) W.UI.toast((r && r.msg) || 'Cannot cancel.', 'warn'); sfx('deny'); }
        saveGame();
        if (W.UI && W.UI.refreshMarket && G.mode === 'market') W.UI.refreshMarket(st);
        C.render();
        return;
      }
      const row = e.target.closest ? e.target.closest('.charter-row') : null;
      if (row) {
        row.classList.toggle('expanded');
        const det = row.querySelector('.charter-details');
        if (det) det.classList.toggle('hidden');
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && C.open) {
        e.preventDefault();
        e.stopImmediatePropagation();
        C.hide();
      }
    }, true);
  }

  C.show = function () {
    const G = game();
    if (!G || !G.state || G.mode !== 'market' || !G.state.docked || C.open) return;
    C.open = true;
    C.render();
    C.els.screen.classList.remove('hidden');
    if (C.els.body) C.els.body.scrollTop = 0;
  };
  C.hide = function (silent) {
    if (!C.open) return;
    C.open = false;
    if (C.els.screen) C.els.screen.classList.add('hidden');
    if (!silent) sfx('click');
  };

  function daysLeft(ch, st) {
    if (!st || ch.deadlineDay == null) return '';
    const d = Math.max(0, Math.ceil(ch.deadlineDay - (st.day || 0)));
    return d <= 1 ? 'Last day' : d + ' days left';
  }

  function charterLine(ch, st) {
    const goods = ch.goods.map(function (g) {
      const gd = W.Goods && W.Goods.byId ? W.Goods.byId[g.goodId] : null;
      return (gd ? gd.name : g.goodId) + ' ' + (g.delivered || 0) + '/' + g.target;
    }).join(' + ');
    const pct = ch.goods.length ? Math.round(ch.goods.reduce(function (a, g) { return a + Math.min(1, (g.delivered || 0) / Math.max(1, g.target)); }, 0) / ch.goods.length * 100) : 0;
    return '<div class="charter-row" data-id="' + ch.id + '">'
      + '<div class="charter-row-main">'
      + '<div class="charter-txt">'
      + '<h3>' + portName(ch.portId) + (ch.standing ? ' <span class="charter-standing">Standing</span>' : '') + '</h3>'
      + '<p>' + goods + '</p>'
      + '</div>'
      + '<div class="charter-meta">'
      + '<div class="charter-bar"><i style="width:' + pct + '%"></i></div>'
      + '<span>' + daysLeft(ch, st) + '</span>'
      + '</div>'
      + '<div class="charter-actions"><button class="btn small ghost" data-cancel="' + ch.id + '">Cancel</button></div>'
      + '</div>'
      + '<div class="charter-details hidden">'
      + '<p>Reward: ' + fmt(ch.rewardGold) + ' gold, +' + ch.rewardRep + ' reputation. Sell the goods at ' + portName(ch.portId) + ' to count for this charter.</p>'
      + '</div>'
      + '</div>';
  }

  function offerLine(o, st) {
    const goods = o.goods.map(function (g) {
      const gd = W.Goods && W.Goods.byId ? W.Goods.byId[g.goodId] : null;
      return g.qty + ' ' + (gd ? gd.name : g.goodId);
    }).join(' + ');
    const port = W.Ports && W.Ports.byId ? W.Ports.byId[o.portId] : null;
    return '<div class="charter-row offer" data-id="' + o.id + '">'
      + '<div class="charter-row-main">'
      + '<div class="charter-txt">'
      + '<h3>' + portName(o.portId) + (o.standing ? ' <span class="charter-standing">Standing</span>' : '') + ' <span class="charter-tier">' + (port ? port.size : '') + '</span></h3>'
      + '<p>Deliver ' + goods + ' by ' + o.days + ' days</p>'
      + '</div>'
      + '<div class="charter-meta">'
      + '<span>Reward ' + fmt(o.rewardGold) + ' gold</span>'
      + '<span>+' + o.rewardRep + ' rep</span>'
      + '</div>'
      + '<div class="charter-actions"><button class="btn small primary" data-accept="' + o.id + '">Accept</button></div>'
      + '</div>'
      + '<div class="charter-details hidden">'
      + '<p>Sell at ' + portName(o.portId) + ' to count. Counts for the charter when you dock and sell there, or when a route sells there.</p>'
      + '</div>'
      + '</div>';
  }

  C.render = function () {
    const G = game(); const st = G && G.state;
    if (!st || !C.els.body) return;
    if (W.Charters) W.Charters.ensureState(st);
    const data = W.Charters ? W.Charters.data() : null;
    C.els.sub.textContent = (st.docked && W.Ports && W.Ports.byId[st.docked]) ? (W.Ports.byId[st.docked].name + ' · charters') : 'In port · charters';
    C.els.gold.textContent = fmt(st.ship.gold);
    const activeCount = data ? data.active.length : 0;
    C.els.active.textContent = activeCount;

    let h = '<h3 class="charter-h">Active charters</h3>';
    if (!data || !data.active.length) {
      h += '<p class="charter-empty">No active charters. Accept an offer below.</p>';
    } else {
      h += data.active.map(function (ch) { return charterLine(ch, st); }).join('');
    }
    h += '<h3 class="charter-h">Offers</h3>';
    if (!data || !data.offers.length) {
      h += '<p class="charter-empty">No offers right now.</p>';
    } else {
      h += data.offers.map(function (o) { return offerLine(o, st); }).join('');
    }
    C.els.body.innerHTML = h;

    if (C.els.log) {
      const logs = (data && data.log) ? data.log.slice(0, 6) : [];
      C.els.log.innerHTML = logs.map(function (l) { return '<div class="charter-log-line"><span class="charter-log-day">Day ' + l.day + '</span> ' + l.text + '</div>'; }).join('');
    }
  };

  function boot() {
    if (!W.game || !W.UI || !W.Charters) { setTimeout(boot, 60); return; }
    buildPanel();
    addHeaderButton();
    if (W.game.state) W.Charters.ensureState(W.game.state);
    requestAnimationFrame(function loop() { requestAnimationFrame(loop); });
  }

  C.close = C.hide;
  C.isOpen = function () { return C.open; };
  W.CharterMenu = C;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})();
