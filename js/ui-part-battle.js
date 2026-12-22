/* Windward . battle bar: list each enemy ship's hull */
(function () {
  'use strict';
  const W = window.W;
  if (!W || !W.UI) return;
  const UI = W.UI;

  UI.updateBattle = function (b, st) {
    const bar = document.getElementById('battle-bar');
    if (!bar) return;
    const active = !!b;
    // reuse last flags if present
    if (!UI._bbLast) UI._bbLast = { battle: null, fireState: '', hint: '' };
    const last = UI._bbLast;
    if (last.battle !== active) {
      last.battle = active;
      bar.classList.toggle('hidden', !active);
      if (!active) { last.fireState = ''; last.hint = ''; }
    }
    if (!active) return;
    const ship = st.ship;
    const p = b.p;
    const enemyEl = document.getElementById('bb-enemy');
    if (enemyEl) enemyEl.textContent = (b.enemies && b.enemies.length > 1) ? (b.enemies.length + ' enemy ships') : p.name;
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
    }
    if (hintEl && last.hint !== hint) { last.hint = hint; hintEl.textContent = hint; }

    // list each enemy hull
    const extra = document.getElementById('bb-enemy-extra');
    if (extra) {
      const enemies = (b.enemies && b.enemies.length) ? b.enemies : [p];
      if (enemies.length <= 1) {
        extra.classList.add('hidden');
        extra.innerHTML = '';
      } else {
        extra.classList.remove('hidden');
        let html = '';
        enemies.forEach(function (e, idx) {
          const f = W.clamp(e.hull / e.maxHull * 100, 0, 100);
          html += '<div class="bb-mini"><span>' + (e.name || ('Enemy ' + (idx + 1))) + '</span>'
            + '<div class="bb-bar"><div class="bb-fill foe" style="width:' + f + '%"></div></div>'
            + '<em>' + Math.round(e.hull) + '/' + e.maxHull + '</em></div>';
        });
        extra.innerHTML = html;
      }
    }
  };
})();
