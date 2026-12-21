/* Windward · Company creation: name, home port, flag creator and fleet colors */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const C = { open: false, els: {}, opts: null, draft: null };

  function $(id) { return document.getElementById(id); }
  function sfx(name) { try { if (W.Audio && W.Audio.play) W.Audio.play(name); } catch (e) {} }
  function clone(o) { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; } }

  const COLORS = [
    { name: 'Navy', hex: '#1f3b73' },
    { name: 'Crimson', hex: '#9b1c31' },
    { name: 'Royal blue', hex: '#2f5fb3' },
    { name: 'Gold', hex: '#d4a017' },
    { name: 'Forest green', hex: '#2f6b3f' },
    { name: 'Black', hex: '#1a1a1a' },
    { name: 'White', hex: '#f4efe2' },
    { name: 'Burgundy', hex: '#6b1f2b' },
    { name: 'Teal', hex: '#1f6b6b' },
    { name: 'Cream', hex: '#f2e6c9' }
  ];

  const LAYOUTS = [
    { id: 'plain', label: 'Plain' },
    { id: 'stripes2', label: 'Two stripes' },
    { id: 'cross', label: 'Cross' },
    { id: 'quartered', label: 'Quartered' },
    { id: 'diagonal', label: 'Diagonal' },
    { id: 'chevron', label: 'Chevron' }
  ];

  const SYMBOLS = ['anchor', 'star', 'sun', 'moon', 'lion', 'skull', 'crown', 'swords', 'wheel', 'compass',
    'parrot', 'palm', 'snake', 'bull', 'eagle', 'fleur', 'cannon', 'chest', 'mermaid', 'shell',
    'cross', 'diamond', 'lightning', 'heart', 'turtle', 'whale'];

  const PRESETS = [
    { name: 'Royal Navy', flag: { layout: 'cross', field: '#1f3b73', stripe: '#f4efe2', symbol: 'crown', symbolColor: '#d4a017' }, colors: { sail: '#f7ead0', hull: '#1f3b73', trim: '#d4a017', pennant: '#1f3b73' } },
    { name: 'Crimson Corsair', flag: { layout: 'plain', field: '#9b1c31', stripe: '#1a1a1a', symbol: 'skull', symbolColor: '#f4efe2' }, colors: { sail: '#f4efe2', hull: '#332a27', trim: '#9b1c31', pennant: '#9b1c31' } },
    { name: 'Golden Merchant', flag: { layout: 'quartered', field: '#d4a017', stripe: '#1f3b73', symbol: 'anchor', symbolColor: '#1f3b73' }, colors: { sail: '#f2e6c9', hull: '#5d3a1d', trim: '#d4a017', pennant: '#d4a017' } },
    { name: 'Forest Company', flag: { layout: 'diagonal', field: '#2f6b3f', stripe: '#f2e6c9', symbol: 'palm', symbolColor: '#f2e6c9' }, colors: { sail: '#f7ead0', hull: '#2f6b3f', trim: '#b88549', pennant: '#2f6b3f' } },
    { name: 'Teal Traders', flag: { layout: 'chevron', field: '#1f6b6b', stripe: '#f4efe2', symbol: 'compass', symbolColor: '#d4a017' }, colors: { sail: '#f4efe2', hull: '#1f6b6b', trim: '#d4a017', pennant: '#1f6b6b' } },
    { name: 'Black Flag', flag: { layout: 'plain', field: '#1a1a1a', stripe: '#9b1c31', symbol: 'lightning', symbolColor: '#d4a017' }, colors: { sail: '#e8e0d0', hull: '#1a1a1a', trim: '#9b1c31', pennant: '#1a1a1a' } }
  ];

  function defaultDraft() {
    const co = (W.Company && W.Company.defaultFlag && W.Company.defaultColors) ? null : null;
    return {
      name: 'Your Company',
      homePort: 'port_royal',
      flag: (W.Company && W.Company.defaultFlag) ? W.Company.defaultFlag() : { layout: 'plain', field: '#1f3b73', stripe: '#d4a017', symbol: 'anchor', symbolColor: '#f4efe2' },
      colors: (W.Company && W.Company.defaultColors) ? W.Company.defaultColors() : { sail: '#f7ead0', hull: '#5d3a1d', trim: '#b88549', pennant: '#b3242b' }
    };
  }

  function injectStyles() {
    if (document.getElementById('cc-styles')) return;
    const st = document.createElement('style');
    st.id = 'cc-styles';
    st.textContent = `
    #company-create-screen{z-index:60}
    .cc-panel{max-width:460px;width:94vw;max-height:92vh;overflow:auto}
    .cc-body{padding:12px 14px 24px}
    .cc-section{margin:12px 0}
    .cc-section h3{margin:6px 0 8px;font-size:1rem}
    .cc-label{display:block;font-size:.85rem;margin:4px 0 6px;opacity:.9}
    .cc-input{width:100%;padding:10px 12px;font-size:1rem;border-radius:10px;border:1px solid rgba(226,178,74,.4);background:rgba(20,12,6,.6);color:#f4ecd8}
    .cc-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
    .cc-port{padding:10px;border-radius:10px;border:1px solid rgba(226,178,74,.3);background:rgba(20,12,6,.4);text-align:left;color:#f4ecd8;min-height:52px}
    .cc-port.on{border-color:#e2b24a;background:rgba(226,178,74,.18)}
    .cc-port b{display:block;font-size:.95rem}
    .cc-port small{opacity:.8;font-size:.75rem}
    .cc-swatches{display:flex;flex-wrap:wrap;gap:6px}
    .cc-swatch{width:34px;height:34px;border-radius:8px;border:2px solid rgba(255,255,255,.25);cursor:pointer}
    .cc-swatch.on{border-color:#ffe08a;box-shadow:0 0 0 2px #ffe08a}
    .cc-layouts{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .cc-layout{padding:8px 6px;border-radius:8px;border:1px solid rgba(226,178,74,.3);background:rgba(20,12,6,.4);color:#f4ecd8;font-size:.8rem;min-height:40px}
    .cc-layout.on{border-color:#e2b24a;background:rgba(226,178,74,.18)}
    .cc-symbols{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:14px}
    .cc-sym{aspect-ratio:1/1;border-radius:8px;border:1px solid rgba(226,178,74,.3);background:rgba(20,12,6,.4);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:4px}
    .cc-sym.on{border-color:#e2b24a;background:rgba(226,178,74,.18)}
    .cc-sym svg{width:100%;height:100%}
    .cc-preview{display:flex;justify-content:center;margin:8px 0}
    .cc-preview svg{width:200px;height:133px;border-radius:8px;box-shadow:0 4px 14px rgba(0,0,0,.5)}
    .cc-presets{display:flex;flex-wrap:wrap;gap:6px}
    .cc-preset{padding:6px 10px;border-radius:8px;border:1px solid rgba(226,178,74,.3);background:rgba(20,12,6,.4);color:#f4ecd8;font-size:.8rem}
    .cc-colorrow{display:flex;align-items:center;gap:8px;margin:6px 0;flex-wrap:wrap}
    .cc-colorrow span{min-width:80px;font-size:.85rem}
    .cc-foot{display:flex;gap:8px;justify-content:flex-end;padding:10px 14px}
    `;
    document.head.appendChild(st);
  }

  function build() {
    if ($('company-create-screen')) return;
    injectStyles();
    const app = $('app') || document.body;
    const screen = document.createElement('div');
    screen.id = 'company-create-screen';
    screen.className = 'overlay hidden';
    screen.innerHTML =
      '<div class="create-panel panel dark cc-panel" role="dialog" aria-modal="true" aria-labelledby="cc-title">'
      + '<div class="company-head"><div><h2 id="cc-title">Create Your Company</h2><p id="cc-sub">Name, home port, flag and fleet colors</p></div></div>'
      + '<div class="cc-body">'
      + '<div class="cc-section"><label class="cc-label" for="cc-name">Company name</label><input id="cc-name" class="cc-input" type="text" maxlength="40" /></div>'
      + '<div class="cc-section"><label class="cc-label">Home port</label><div id="cc-ports" class="cc-grid"></div></div>'
      + '<div class="cc-section"><h3>Your flag</h3><div class="cc-preview" id="cc-preview"></div>'
      + '<label class="cc-label">Layout</label><div id="cc-layouts" class="cc-layouts"></div>'
      + '<label class="cc-label">Field color</label><div id="cc-field" class="cc-swatches"></div>'
      + '<label class="cc-label">Stripe / cross color</label><div id="cc-stripe" class="cc-swatches"></div>'
      + '<label class="cc-label">Symbol</label><div id="cc-symbols" class="cc-symbols"></div>'
      + '<label class="cc-label">Symbol color</label><div id="cc-symcolor" class="cc-swatches"></div>'
      + '<label class="cc-label">Preset flags</label><div id="cc-presets" class="cc-presets"></div>'
      + '</div>'
      + '<div class="cc-section"><h3>Fleet colors</h3>'
      + '<div class="cc-colorrow"><span>Sail</span><div id="cc-sail" class="cc-swatches"></div></div>'
      + '<div class="cc-colorrow"><span>Hull</span><div id="cc-hull" class="cc-swatches"></div></div>'
      + '<div class="cc-colorrow"><span>Trim</span><div id="cc-trim" class="cc-swatches"></div></div>'
      + '<div class="cc-colorrow"><span>Pennant</span><div id="cc-pennant" class="cc-swatches"></div></div>'
      + '</div>'
      + '</div>'
      + '<div class="cc-foot"><button class="btn ghost" data-act="cancel">Cancel</button><button class="btn primary" data-act="start">Start Voyage</button></div>'
      + '</div>';
    app.appendChild(screen);
    C.els.screen = screen;
    C.els.name = $('cc-name');
    C.els.ports = $('cc-ports');
    C.els.preview = $('cc-preview');
    C.els.layouts = $('cc-layouts');
    C.els.field = $('cc-field');
    C.els.stripe = $('cc-stripe');
    C.els.symbols = $('cc-symbols');
    C.els.symcolor = $('cc-symcolor');
    C.els.presets = $('cc-presets');
    C.els.sail = $('cc-sail');
    C.els.hull = $('cc-hull');
    C.els.trim = $('cc-trim');
    C.els.pennant = $('cc-pennant');

    screen.addEventListener('click', onClick);
    C.els.name.addEventListener('input', function () { if (C.draft) C.draft.name = C.els.name.value; });
  }

  function onClick(e) {
    if (!C.open || !C.draft) return;
    const t = e.target;
    const closeBtn = t.closest ? t.closest('[data-act="cancel"]') : null;
    if (closeBtn) { sfx('click'); if (C.opts && C.opts.onCancel) C.opts.onCancel(); C.close(); return; }
    const startBtn = t.closest ? t.closest('[data-act="start"]') : null;
    if (startBtn) { sfx('click'); C.draft.name = C.els.name.value; if (C.opts && C.opts.onDone) C.opts.onDone(clone(C.draft)); C.close(); return; }

    const portBtn = t.closest ? t.closest('[data-port]') : null;
    if (portBtn) { sfx('click'); C.draft.homePort = portBtn.getAttribute('data-port'); renderAll(); return; }

    const layBtn = t.closest ? t.closest('[data-layout]') : null;
    if (layBtn) { sfx('click'); C.draft.flag.layout = layBtn.getAttribute('data-layout'); renderAll(); return; }

    const symBtn = t.closest ? t.closest('[data-symbol]') : null;
    if (symBtn) { sfx('click'); C.draft.flag.symbol = symBtn.getAttribute('data-symbol'); renderAll(); return; }

    const presetBtn = t.closest ? t.closest('[data-preset]') : null;
    if (presetBtn) {
      sfx('click');
      const idx = +presetBtn.getAttribute('data-preset');
      const p = PRESETS[idx];
      if (p) { C.draft.flag = clone(p.flag); C.draft.colors = clone(p.colors); renderAll(); }
      return;
    }

    const sw = t.closest ? t.closest('[data-cc]') : null;
    if (sw) {
      sfx('click');
      const target = sw.getAttribute('data-cc');
      const hex = sw.getAttribute('data-hex');
      if (target === 'field') C.draft.flag.field = hex;
      else if (target === 'stripe') C.draft.flag.stripe = hex;
      else if (target === 'symcolor') C.draft.flag.symbolColor = hex;
      else if (target === 'sail') C.draft.colors.sail = hex;
      else if (target === 'hull') C.draft.colors.hull = hex;
      else if (target === 'trim') C.draft.colors.trim = hex;
      else if (target === 'pennant') C.draft.colors.pennant = hex;
      renderAll();
      return;
    }
  }

  function swatchHTML(target, current) {
    return COLORS.map(function (col) {
      const on = (current === col.hex) ? ' on' : '';
      return '<button type="button" class="cc-swatch' + on + '" data-cc="' + target + '" data-hex="' + col.hex + '" title="' + col.name + '" style="background:' + col.hex + '"></button>';
    }).join('');
  }

  function renderPorts() {
    const ports = (W.PORTS || []).filter(function (p) { return p.id !== 'tortuga'; });
    C.els.ports.innerHTML = ports.map(function (p, i) {
      const on = (C.draft.homePort === p.id) ? ' on' : '';
      const flag = (W.Render && W.Render.flagSVG) ? W.Render.flagSVG(p.nation) : '';
      return '<button type="button" class="cc-port' + on + '" data-port="' + p.id + '">'
        + flag + '<b>' + p.name + '</b><small>' + (p.nation || '') + '</small></button>';
    }).join('');
  }

  function renderLayouts() {
    C.els.layouts.innerHTML = LAYOUTS.map(function (l) {
      const on = (C.draft.flag.layout === l.id) ? ' on' : '';
      return '<button type="button" class="cc-layout' + on + '" data-layout="' + l.id + '">' + l.label + '</button>';
    }).join('');
  }

  function renderSymbols() {
    C.els.symbols.innerHTML = SYMBOLS.map(function (s) {
      const on = (C.draft.flag.symbol === s) ? ' on' : '';
      const svg = (W.Render && W.Render.companyFlagSVG) ? '' : '';
      // small symbol preview using companyFlagSVG? Instead render symbol via a mini svg
      const sym = (W.Render && typeof W.Render.symbolSVG === 'function') ? W.Render.symbolSVG(s, C.draft.flag.symbolColor) : '';
      // Render.symbolSVG may not be exposed; build manually via global? fallback circle
      return '<button type="button" class="cc-sym' + on + '" data-symbol="' + s + '" title="' + s + '">'
        + '<svg viewBox="0 0 100 100" aria-hidden="true">' + (sym || '<circle cx="50" cy="50" r="20" fill="' + C.draft.flag.symbolColor + '"/>') + '</svg>'
        + '</button>';
    }).join('');
  }

  // Expose symbolSVG from render if available
  // (render.js defines symbolSVG internally; expose it)
  if (W.Render && !W.Render.symbolSVG) {
    // try to expose by monkey? We'll instead duplicate minimal: call a global if set
  }

  function renderPresets() {
    C.els.presets.innerHTML = PRESETS.map(function (p, i) {
      return '<button type="button" class="cc-preset" data-preset="' + i + '">' + p.name + '</button>';
    }).join('');
  }

  function renderAll() {
    if (!C.draft) return;
    C.els.name.value = C.draft.name || '';
    renderPorts();
    renderLayouts();
    C.els.field.innerHTML = swatchHTML('field', C.draft.flag.field);
    C.els.stripe.innerHTML = swatchHTML('stripe', C.draft.flag.stripe);
    C.els.symcolor.innerHTML = swatchHTML('symcolor', C.draft.flag.symbolColor);
    renderSymbols();
    C.els.sail.innerHTML = swatchHTML('sail', C.draft.colors.sail);
    C.els.hull.innerHTML = swatchHTML('hull', C.draft.colors.hull);
    C.els.trim.innerHTML = swatchHTML('trim', C.draft.colors.trim);
    C.els.pennant.innerHTML = swatchHTML('pennant', C.draft.colors.pennant);
    renderPresets();
    if (C.els.preview) {
      if (W.Render && W.Render.companyFlagSVG) C.els.preview.innerHTML = W.Render.companyFlagSVG(C.draft.flag);
      else C.els.preview.innerHTML = '';
    }
  }

  C.open = function (opts) {
    opts = opts || {};
    build();
    C.opts = opts;
    C.draft = opts.initial ? clone(opts.initial) : defaultDraft();
    if (!C.draft.flag) C.draft.flag = (W.Company && W.Company.defaultFlag) ? W.Company.defaultFlag() : defaultDraft().flag;
    if (!C.draft.colors) C.draft.colors = (W.Company && W.Company.defaultColors) ? W.Company.defaultColors() : defaultDraft().colors;
    C.open = true;
    const ts = $('title-screen');
    if (ts) ts.classList.add('hidden');
    C.els.screen.classList.remove('hidden');
    const btn = C.els.screen.querySelector('[data-act="start"]');
    if (btn) btn.textContent = (opts.startLabel) ? opts.startLabel : 'Start Voyage';
    const title = C.els.screen.querySelector('#cc-title');
    if (title && opts.title) title.textContent = opts.title;
    renderAll();
  };

  C.close = function () {
    C.open = false;
    if (C.els.screen) C.els.screen.classList.add('hidden');
  };

  C.isOpen = function () { return C.open; };

  W.CompanyCreator = C;
})();