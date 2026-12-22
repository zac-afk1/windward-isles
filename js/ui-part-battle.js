/* Windward · UI part: battle bar (multi-enemy) */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  if (!W.UI) W.UI = {};

  W.UI.updateBattle = function (st) {
    const b = W.Battle && W.Battle.state ? W.Battle.state() : null;
    if (!b) return;
    const extra = document.getElementById('bb-enemy-extra');
    if (extra) {
      extra.innerHTML = '';
      (b.enemies || []).forEach(function (e, idx) {
        if (e === b.currentEnemy && b.enemies.length === 1) return;
        // skip the primary enemy which is already shown in bb-enemy
        if (idx === (b.enemies.indexOf(b.currentEnemy))) return;
        const row = document.createElement('div');
        row.className = 'bb-enemy-row';
        const name = document.createElement('span');
        name.className = 'bb-enemy-name';
        name.textContent = e.name || ('Enemy ' + (idx + 1));
        const bar = document.createElement('div');
        bar.className = 'bb-enemy-bar';
        const fill = document.createElement('div');
        fill.className = 'bb-enemy-fill';
        const f = (e.maxHull > 0) ? (e.hull / e.maxHull) : 0;
        fill.style.width = Math.max(0, Math.min(100, f * 100)) + '%';
        bar.appendChild(fill);
        const hp = document.createElement('span');
        hp.className = 'bb-enemy-hp';
        hp.textContent = Math.max(0, Math.round(e.hull)) + '/' + Math.round(e.maxHull);
        row.appendChild(name);
        row.appendChild(bar);
        row.appendChild(hp);
        extra.appendChild(row);
      });
    }
    // primary enemy hull already handled by base UI
  };
})();
