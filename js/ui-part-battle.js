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
      + '.bb-mini em{flex:0 0 52px;text-align:right;font-style:normal}';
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
    const state = (ready ? 'ready' : 'reload') + (b.queued ? '+q' : '') + (b.helm ? '+h' : '');
    const fireBtn = document.getElementById('bb-fire');
    if (fireBtn && last.fireState !== state) {
      last.fireState = state;
      fireBtn.disabled = false;
      fireBtn.classList.toggle('queued', !!b.queued);
      fireBtn.classList.toggle('reloading', !ready);
      fireBtn.textContent = ready ? 'Fire!' : 'Reloading…';
    }
    if (fireBtn) {
      const pct = b.reload > 0 ? 1 - b.reload / (b.reloadMax || W.Battle.CFG.RELOAD) : 1;
      fireBtn.style.setProperty('--p', Math.round(W.clamp(pct, 0, 1) * 100) + '%');
    }
    const a = W.Battle.state();
    const hintEl = document.getElementById('bb-hint');
    let hint = '';
    if (a) {
      if (a.helm) hint = a.inRange ? 'Turning the guns to bear…' : 'Closing in…';
      else if (!a.inRange) hint = 'Out of range. Sail closer, or press Fire and the crew will close in.';
      else if (!a.broadside) hint = 'Press Fire and the crew will turn the guns on them.';
      else if (!ready) hint = b.queued ? 'Reloading… the shot fires when the guns are ready.' : 'Reloading…';
      else hint = 'Enemy in your broadside. Fire!';
      if (a.allyCount > 0 && !a.helm) hint += ' ' + a.allyCount + ' escort' + (a.allyCount > 1 ? 's' : '') + ' firing on your side.';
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
