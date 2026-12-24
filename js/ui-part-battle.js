/* Windward . battle bar: list each enemy ship's hull, and group encounters */
(function () {
  'use strict';
  const W = window.W;
  if (!W || !W.UI) return;
  const UI = W.UI;

  /* band list styles for the battle bar on every screen size */
  if (typeof document !== 'undefined' && document.createElement && !document.getElementById('bb-extra-style')) {
    const st = document.createElement('style');
    st.id = 'bb-extra-style';
    st.textContent = '.bb-extra{display:flex;flex-direction:column;gap:4px;margin-top:2px;max-height:96px;overflow-y:auto}'
      + '.bb-extra.hidden{display:none}'
      + '.bb-mini{display:flex;align-items:center;gap:6px;font-size:11px}'
      + '.bb-mini span{flex:0 0 96px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
      + '.bb-mini .bb-bar{flex:1 1 auto;height:8px}'
      + '.bb-mini em{flex:0 0 52px;text-align:right;font-style:normal}'
      /* while a fight is on, keep the sea clear: one thin bar under the fight, clutter hidden */
      + 'body.in-battle #hint-bar,body.in-battle #story-pill,body.in-battle #minimap,body.in-battle #battle-bar .bb-hint{display:none !important}'
      + 'body.in-battle #toast{top:calc(128px + env(safe-area-inset-top,0px)) !important;bottom:auto !important}'
      + 'body.in-battle #battle-bar{left:6px;right:6px;bottom:calc(66px + env(safe-area-inset-bottom,0px)) !important;transform:none;width:auto;'
      + 'padding:6px 8px;gap:4px 8px;border-radius:12px;display:grid;grid-template-columns:1fr auto;grid-template-areas:"head acts" "bars bars" "extra extra";align-items:center}'
      + 'body.in-battle #battle-bar .bb-head{grid-area:head;font-size:12px;min-width:0}'
      + 'body.in-battle #battle-bar .bb-tag{display:none}'
      + 'body.in-battle #battle-bar .bb-head b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + 'body.in-battle #battle-bar .bb-bars{grid-area:bars;gap:8px}'
      + 'body.in-battle #battle-bar .bb-side{font-size:10px;gap:2px}'
      + 'body.in-battle #battle-bar .bb-bar{height:8px}'
      + 'body.in-battle #battle-bar .bb-actions{grid-area:acts;gap:6px}'
      + 'body.in-battle #battle-bar .bb-actions .btn{min-height:34px;padding:6px 11px;font-size:12.5px}'
      + 'body.in-battle #battle-bar .bb-extra{grid-area:extra;flex-direction:row;flex-wrap:wrap;gap:4px;max-height:none;overflow:visible;margin-top:0}'
      + 'body.in-battle #battle-bar .bb-mini{flex:0 0 auto;gap:0}'
      + 'body.in-battle #battle-bar .bb-mini span,body.in-battle #battle-bar .bb-mini em{display:none}'
      + 'body.in-battle #battle-bar .bb-mini .bb-bar{flex:0 0 52px;height:8px}';
    (document.head || document.documentElement).appendChild(st);
  }

  /* A pirate band catch: say how many ships have caught the player */
  if (!UI._encGroupWrapped && typeof UI.openEncounter === 'function') {
    const origOpen = UI.openEncounter;
    UI.openEncounter = function (p, demand, ship) {
      origOpen(p, demand, ship);
      try {
        const ps = (W.game && W.game.state && W.game.state.pirates) ? W.game.state.pirates.list : [];
        const mates = (p && p.groupId) ? ps.filter(function (q) { return q && !q.dead && q.groupId === p.groupId; }) : [p];
        if (mates.length > 1) {
          const sub = document.getElementById('enc-sub');
          if (sub) sub.textContent = mates.length + ' pirate ships have caught your ship at sea. What will you do, Captain?';
          const vs = document.getElementById('enc-vs');
          if (vs) {
            const guns = W.Upgrades.guns(ship);
            const power = mates.reduce(function (n, q) { return n + (q.power || 0); }, 0);
            vs.innerHTML =
              '<div class="enc-side"><span>Your crew</span><b>' + ship.crew + '</b><small>hull ' + Math.round(ship.hull) + (guns ? ' · guns ' + guns : '') + '</small></div>'
              + '<div class="enc-mid">vs</div>'
              + '<div class="enc-side"><span>Their crews</span><b>' + power + '</b><small>' + mates.map(function (q) { return q.name; }).join(', ') + '</small></div>';
          }
        }
      } catch (e) {}
    };
    UI._encGroupWrapped = true;
  }

  UI.updateBattle = function (b, st) {
    const bar = document.getElementById('battle-bar');
    if (!bar) return;
    const active = !!b;
    // reuse last flags if present
    if (!UI._bbLast) UI._bbLast = { battle: null, fireState: '', hint: '', extra: '' };
    const last = UI._bbLast;
    if (last.battle !== active) {
      last.battle = active;
      bar.classList.toggle('hidden', !active);
      if (document.body) document.body.classList.toggle('in-battle', active);
      if (!active) { last.fireState = ''; last.hint = ''; last.extra = ''; }
    }
    if (!active) return;
    const ship = st.ship;
    const p = b.p;
    const enemies = (b.enemies && b.enemies.length) ? b.enemies : [p];
    const alive = enemies.filter(function (e) { return e && !e.dead && e.hull > 0; }).length;
    const enemyEl = document.getElementById('bb-enemy');
    if (enemyEl) {
      enemyEl.textContent = enemies.length > 1
        ? (p.name + (alive > 1 ? ' (+' + (alive - 1) + ' more)' : ''))
        : p.name;
    }
    const php = document.getElementById('bb-php');
    if (php) php.style.width = W.clamp(ship.hull / ship.maxHull * 100, 0, 100) + '%';
    const ehp = document.getElementById('bb-ehp');
    if (ehp && p) ehp.style.width = W.clamp(p.hull / p.maxHull * 100, 0, 100) + '%';

    const ready = b.reload <= 0;
    const a = W.Battle.state();
    const inArc = !!(a && a.inRange && a.broadside);
    const state = !ready ? 'reload' : (inArc ? 'ready-arc' : 'ready');
    const fireBtn = document.getElementById('bb-fire');
    if (fireBtn && last.fireState !== state) {
      last.fireState = state;
      fireBtn.disabled = false;
      fireBtn.classList.toggle('queued', state === 'ready-arc');
      fireBtn.classList.toggle('reloading', !ready);
      fireBtn.textContent = ready ? 'Fire!' : 'Reloading\u2026';
    }
    if (fireBtn) {
      const pct = b.reload > 0 ? 1 - b.reload / (b.reloadMax || W.Battle.CFG.RELOAD) : 1;
      fireBtn.style.setProperty('--p', Math.round(W.clamp(pct, 0, 1) * 100) + '%');
    }
    const hintEl = document.getElementById('bb-hint');
    let hint = '';
    if (a) {
      if (a.inRange && a.broadside) {
        if (!ready) hint = 'Reloading\u2026';
        else hint = (a.square > 0.82) ? 'Square shot lined up! Fire!' : 'Enemy in the arc. Fire now, or turn her square for more damage.';
      }
      else if (a.inRange) hint = 'Enemy in range. Turn her onto your beam to bring the guns to bear.';
      else hint = 'Enemy out of range. Sail closer to fight, or sail away to break off.';
      if (a.allyCount > 0) hint += ' ' + a.allyCount + ' escort' + (a.allyCount > 1 ? 's' : '') + ' firing on your side.';
    }
    if (hintEl && last.hint !== hint) { last.hint = hint; hintEl.textContent = hint; }

    // list each enemy hull
    const extra = document.getElementById('bb-enemy-extra');
    if (extra) {
      if (enemies.length <= 1) {
        if (last.extra !== 'none') {
          extra.classList.add('hidden');
          extra.innerHTML = '';
          last.extra = 'none';
        }
      } else {
        extra.classList.remove('hidden');
        let html = '';
        enemies.forEach(function (e, idx) {
          const f = W.clamp(e.hull / e.maxHull * 100, 0, 100);
          const sunk = e.dead || e.hull <= 0;
          html += '<div class="bb-mini"><span>' + (e.name || ('Enemy ' + (idx + 1))) + (sunk ? ' (sunk)' : '') + '</span>'
            + '<div class="bb-bar"><div class="bb-fill foe" style="width:' + (sunk ? 0 : f) + '%"></div></div>'
            + '<em>' + Math.round(sunk ? 0 : e.hull) + '/' + e.maxHull + '</em></div>';
        });
        if (last.extra !== html) {
          extra.innerHTML = html;
          last.extra = html;
        }
      }
    }
  };
})();
