/* Windward Â· DOM user interface: HUD, title, menu, help, market */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const UI = { handlers: {}, helpFrom: 'title', flashGood: null, lastTradeT: 0, cat: 'all', unit: '10', tradeGood: null, tab: 'prices' };
  const els = {};
  const $ = function (id) { return document.getElementById(id); };

  UI.init = function (handlers) {
    UI.handlers = handlers;
    if (!document.getElementById('price-history-style')) {
      const st = document.createElement('style');
      st.id = 'price-history-style';
      st.textContent = '.pk-chart{font-size:10px;padding:1px 5px;margin-left:4px;border:1px solid rgba(217,184,120,.35);border-radius:6px;background:rgba(255,255,255,.06);color:inherit;cursor:pointer}.m-chart{margin:8px 0 4px;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.12)}.m-chart small{display:block;margin-bottom:4px;font-size:10.5px;opacity:.85}.m-chart svg{width:100%;height:58px;display:block;color:#d9b878}.m-chart-meta{margin-top:2px;font-size:10px;opacity:.75}.m-chart-empty{font-size:11px;opacity:.7}';
      document.head.appendChild(st);
    }

    ['hud', 'gold-val', 'cargo-val', 'date-val', 'hull-fill', 'crew-fill', 'hull-val', 'crew-val',
      'btn-mute', 'btn-menu', 'btn-sail', 'btn-trade', 'wind-arrow', 'wind-state', 'hint-bar', 'toast',
      'title-screen', 'menu-screen', 'help-screen', 'market-screen', 'btn-start', 'btn-help',
      'menu-resume', 'menu-save', 'menu-saveexit', 'menu-help', 'menu-new', 'menu-resetship', 'menu-title', 'help-close',
      'trade-card', 'market-cats', 'market-unit', 'm-gold', 'm-cargo', 'm-port', 'm-nation', 'm-company', 'm-flag', 'm-rumour', 'm-close', 'm-leave', 'm-hint',
      'tab-prices', 'tab-ship', 'mtab-prices', 'mtab-ship', 's-hull', 's-crew', 's-sail', 'btn-repair10', 'btn-repairfull',
      'btn-hire1', 'btn-hire5', 'btn-sailtab',
      'price-notes', 'upgrade-list',
      'encounter-screen', 'enc-sub', 'enc-vs', 'enc-fight', 'enc-flee', 'enc-pay',
      'ship-screen', 'battle-bar', 'bb-enemy', 'bb-php', 'bb-ehp', 'bb-fire', 'bb-flee', 'bb-hint'
    ].forEach(function (id) {
      els[id] = $(id);
      if (!els[id]) { try { console.warn('Windward: missing element #' + id); } catch (e) {} }
    });

    /* title */
    if (els['btn-start']) els['btn-start'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click');
      if (W.MainMenu && typeof W.MainMenu.open === 'function') W.MainMenu.open();
      else if (UI.handlers.toMainMenu) UI.handlers.toMainMenu();
    });
    els['btn-help'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click'); UI.openHelp('title');
    });
    els['help-close'].addEventListener('click', function () {
      W.Audio.play('click'); UI.closeHelp();
    });

    /* hud */
    els['btn-mute'].addEventListener('click', function () {
      W.Audio.init();
      const m = W.Audio.toggleMute();
      UI.setMuteIcon(m);
      if (!m) W.Audio.play('click');
    });
    els['btn-menu'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.openMenu();
    });
    els['btn-sail'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.toggleSail();
    });
    els['btn-trade'].addEventListener('click', function () {
      UI.handlers.tradeButton();
    });

    /* menu */
    els['menu-resume'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.resume();
    });
    els['menu-save'].addEventListener('click', function () {
      W.Audio.init(); UI.handlers.save();
    });
    if (els['menu-saveexit']) els['menu-saveexit'].addEventListener('click', function () {
      W.Audio.init(); W.Audio.play('click');
      if (UI.handlers.saveAndExit) UI.handlers.saveAndExit();
    });
    els['menu-help'].addEventListener('click', function () {
      W.Audio.play('click'); UI.openHelp('menu');
    });
    els['menu-new'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.newFromMenu();
    });
    if (els['menu-resetship']) els['menu-resetship'].addEventListener('click', function () {
      W.Audio.play('click');
      if (UI.handlers.resetShip) UI.handlers.resetShip();
      UI.hideMenu();
    });
    els['menu-title'].addEventListener('click', function () {
      W.Audio.play('click'); UI.handlers.toTitle();
    });

    /* market */
    els['m-close'].addEventListener('click', function () { UI.handlers.leavePort(); });
    els['m-leave'].addEventListener('click', function () { UI.handlers.leavePort(); });
    /* Prices & Trade: tap a good row to open its trade card, then buy or sell there */
    els['price-notes'].addEventListener('click', function (e) {
      const chartBtn = e.target.closest ? e.target.closest('button[data-chart]') : null;
      if (chartBtn) {
        const good = chartBtn.getAttribute('data-chart');
        if (!good) reÖX§zÍ½ï½Ü…ªìrëS…ëh¢V¥­æÊ¶§NŠŞiÛazjŞiÛh¢Z.¶›­‰Ù’&xN±‘ø•Û-v‹­¡÷ìzŞ¹óAµ½½€ôôô€™…¥Èœ€ü€…¥Èœ€èµ½½€ôôô€……¥¹ÍĞœ€ü€…¥¹ÍĞœ€è€MÑ•…‘äœì(€€€€€•±Ílİ¥¹µÍÑ…Ñ”t¹±…ÍÍ9…µ”€ôµ½½ì(€€€ô((€€€½¹ÍĞÑ¥€ô¹•…ÉA½ÉĞ€˜˜µ½‘”€ôôô€Í…¥±¥¹œœ€ü¹•…ÉA½ÉĞ¹¥€è¹Õ±°ì(€€€¥˜€¡±…ÍĞ¹ÑÉ…‘”€„ôôÑ¥¤ì(€€€€€±…ÍĞ¹ÑÉ…‘”€ôÑ¥ì(€€€€€¥˜€¡Ñ¥¤ì(€€€€€€€•±Íl‰Ñ¸µÑÉ…‘”t¹Ñ•áÑ½¹Ñ•¹Ğ€ô€QÉ…‘”…Ğ€œ€¬¹•…ÉA½ÉĞ¹¹…µ”ì(€€€€€€€•±Íl‰Ñ¸µÑÉ…‘”t¹±…ÍÍ1¥ÍĞ¹É•µ½Ù” ¡¥‘‘•¸œ¤ì(€€€€€ô•±Í”ì(€€€€€€€•±Íl‰Ñ¸µÑÉ…‘”t¹±…ÍÍ1¥ÍĞ¹…‘ ¡¥‘‘•¸œ¤ì(€€€€€ô(€€€ô((€€€U$¹ÕÁ‘…Ñ•	…ÑÑ±”¡‰…ÑÑ±”°ÍĞ¤ì(€ôì((€€¼¨M•„‰…ÑÑ±”‰…Èè•¹•µä¡Õ±°°å½ÕÈ¡Õ±°°É•±½…ÍÑ…Ñ”…¹„¡¥¹Ğ€¨¼(€U$¹ÕÁ‘…Ñ•	…ÑÑ±”€ô™Õ¹Ñ¥½¸€¡ˆ°ÍĞ¤ì(€€€¥˜€ …•±Íl‰…ÑÑ±”µ‰…Èt¤É•ÑÕÉ¸ì(€€€½¹ÍĞ…Ñ¥Ù”€ô€„…ˆì(€€€¥˜€¡±…ÍĞ¹‰…ÑÑ±”€„ôô…Ñ¥Ù”¤ì(€€€€€±…ÍĞ¹‰…ÑÑ±”€ô…Ñ¥Ù”ì(€€€€€•±Íl‰…ÑÑ±”µ‰…Èt¹±…ÍÍ1¥ÍĞ¹Ñ½±” ¡¥‘‘•¸œ°€……Ñ¥Ù”¤ì(€€€€€¥˜€ ……Ñ¥Ù”¤ì±…ÍĞ¹™¥É•MÑ…Ñ”€ô€œœì±…ÍĞ¹‰‰!¥¹Ğ€ô€œœìô(€€€ô(€€€¥˜€ ……Ñ¥Ù”¤É•ÑÕÉ¸ì(€€€½¹ÍĞÍ¡¥À€ôÍĞ¹Í¡¥À°À€ôˆ¹Àì(€€€•±Íl‰ˆµ•¹•µät¹Ñ•áÑ½¹Ñ•¹Ğ€ôÀ¹¹…µ”ì(€€€•±Íl‰ˆµÁ¡Àt¹ÍÑå±”¹İ¥‘Ñ €ô\¹±…µÀ¡Í¡¥À¹¡Õ±°€¼Í¡¥À¹µ…á!Õ±°€¨€ÄÀÀ°€À°€ÄÀÀ¤€¬€œ”œì(€€€•±Íl‰ˆµ•¡Àt¹ÍÑå±”¹İ¥‘Ñ €ô\¹±…µÀ¡À¹¡Õ±°€¼À¹µ…á!Õ±°€¨€ÄÀÀ°€À°€ÄÀÀ¤€¬€œ”œì(€€€½¹ÍĞÉ•…‘ä€ôˆ¹É•±½…€ğô€Àì(€€€½¹ÍĞÍÑ…Ñ”€ô€¡É•…‘ä€ü€É•…‘äœ€è€É•±½…œ¤€¬€¡ˆ¹ÅÕ•Õ•€ü€œ­Äœ€è€œœ¤€¬€¡ˆ¹¡•±´€ü€œ­ œ€è€œœ¤ì(€€€¥˜€¡±…ÍĞ¹™¥É•MÑ…Ñ”€„ôôÍÑ…Ñ”¤ì(€€€€€±…ÍĞ¹™¥É•MÑ…Ñ”€ôÍÑ…Ñ”ì(€€€€€€¼¨Ñ¡”‰ÕÑÑ½¸…±İ…åÌÑ…­•Ì„Ñ…Àè‘ÕÉ¥¹œÉ•±½…¥ĞÅÕ•Õ•ÌÑ¡”¹•áĞÍ¡½Ğ€¨¼(€€€€€•±Íl‰ˆµ™¥É”t¹‘¥Í…‰±•€ô™…±Í”ì(€€€€€•±Íl‰ˆµ™¥É”t¹±…ÍÍ1¥ÍĞ¹Ñ½±” ÅÕ•Õ•œ°€„…ˆ¹ÅÕ•Õ•¤ì(€€€€€•±Íl‰ˆµ™¥É”t¹±…ÍÍ1¥ÍĞ¹Ñ½±” É•±½…‘¥¹œœ°€…É•…‘ä¤ì(€€€€€•±Íl‰ˆµ™¥É”t¹Ñ•áÑ½¹Ñ•¹Ğ€ôÉ•…‘ä€ü€¥É”„œ€è€I•±½…‘¥¹ŸŠ˜œì(€€€ô(€€€½¹ÍĞÁĞ€ôˆ¹É•±½…€ø€À€ü€Ä€´ˆ¹É•±½…€¼€¡ˆ¹É•±½…‘5…àñğ\¹	…ÑÑ±”¹¹I1=¤€è€Äì(€€€•±Íl‰ˆµ™¥É”t¹ÍÑå±”¹Í•ÑAÉ½Á•ÉÑä œ´µÀœ°5…Ñ ¹É½Õ¹¡\¹±…µÀ¡ÁĞ°€À°€Ä¤€¨€ÄÀÀ¤€¬€œ”œ¤ì(€€€½¹ÍĞ„€ô\¹	…ÑÑ±”¹ÍÑ…Ñ” ¤ì(€€€±•Ğ¡¥¹Ğì(€€€¥˜€ …„¤¡¥¹Ğ€ô€œœì(€€€•±Í”¥˜€¡„¹¡•±´¤¡¥¹Ğ€ô„¹¥¹I…¹”€ü€QÕÉ¹¥¹œÑ¡”Õ¹ÌÑ¼‰•…ËŠ˜œ€è€±½Í¥¹œ¥¸½¸Ñ¡”€œ€¬À¹¹…µ”€¬€ŸŠ˜œì(€€€•±Í”¥˜€ …„¹¥¹I…¹”¤¡¥¹Ğ€ô€=ÕĞ½˜É…¹”¸M…¥°±½Í•È°½ÈÁÉ•ÍÌ¥É”…¹Ñ¡”É•Üİ¥±°±½Í”¥¸¸œì(€€€•±Í”¥˜€ …„¹‰É½…‘Í¥‘”¤¡¥¹Ğ€ô€AÉ•ÍÌ¥É”…¹Ñ¡”É•Üİ¥±°ÑÕÉ¸Ñ¡”Õ¹Ì½¸¡•È¸œì(€€€•±Í”¥˜€ …É•…‘ä¤¡¥¹Ğ€ôˆ¹ÅÕ•Õ•€ü€I•±½…‘¥¹ŸŠ˜Ñ¡”Í¡½Ğ™¥É•Ìİ¡•¸Ñ¡”Õ¹Ì…É”É•…‘ä¸œ€è€I•±½…‘¥¹ŸŠ˜œì(€€€•±Í”¡¥¹Ğ€ô€¹•µä¥¸å½ÕÈ‰É½…‘Í¥‘”¸¥É”„œì(€€€¥˜€¡±…ÍĞ¹‰‰!¥¹Ğ€„ôô¡¥¹Ğ¤ì±…ÍĞ¹‰‰!¥¹Ğ€ô¡¥¹Ğì•±Íl‰ˆµ¡¥¹Ğt¹Ñ•áÑ½¹Ñ•¹Ğ€ô¡¥¹Ğìô(€ôì((€\¹U$€ôU$ì)ô¤ ¤ì(