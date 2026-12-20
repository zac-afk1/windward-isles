/* Windward · show on-board count on every trade row (runtime patch) */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  function patch() {
    if (!W.UI || typeof W.UI.renderPrices !== 'function') { setTimeout(patch, 50); return; }
    const orig = W.UI.renderPrices;
    W.UI.renderPrices = function (st) {
      orig.call(W.UI, st);
      try {
        const rows = document.querySelectorAll('#price-notes tr[data-good]');
        rows.forEach(function (row) {
          const gid = row.getAttribute('data-good');
          const owned = (st && st.ship && st.ship.cargo && st.ship.cargo[gid]) ? st.ship.cargo[gid] : 0;
          const th = row.querySelector('th.pk-good');
          if (!th) return;
          if (th.querySelector('.onboard-fix')) return;
          th.insertAdjacentHTML('beforeend', '<br><small class="onboard-fix">on board: ' + owned + '</small>');
        });
      } catch (e) {}
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', patch);
  else setTimeout(patch, 0);
})();
