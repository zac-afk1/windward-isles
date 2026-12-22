/* Windward · canvas rendering: sea, waves, islands, ports, flags, ship */
(function () {
  'use strict';
  const W = (window.W = window.W || {});
  const R = { waves: null, pings: [], fx: [], shakeT: 0 };
  let canvas, ctx, dpr = 1, cssW = 0, cssH = 0;

  R.init = function (cv) {
    canvas = cv;
    ctx = canvas.getContext('2d');
    const rng = W.rng(424242);
    R.waves = [];
    for (let i = 0; i < 700; i++) {
      R.waves.push({
        x: rng() * W.WORLD.w, y: rng() * W.WORLD.h,
        len: 8 + rng() * 12, ph: rng() * 6.283, sp: 12 + rng() * 18, tilt: (rng() - 0.5) * 0.5
      });
    }
  };

  R.resize = function () {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cssW = canvas.clientWidth || window.innerWidth || 1;
    cssH = canvas.clientHeight || window.innerHeight || 1;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
  };

  R.scaleFor = function () {
    return W.clamp(Math.max(cssW / 1500, cssH / 1080), 0.44, 1.0);
  };
  R.getView = function () { return { w: cssW, h: cssH }; };

  R.screenToWorld = function (sx, sy, cam) {
    const scale = R.scaleFor();
    return { x: (sx - cssW / 2) / scale + cam.x, y: (sy - cssH / 2) / scale + cam.y };
  };
  R.pingAt = function (x, y) { R.pings.push({ x: x, y: y, t: 0 }); };

  /* cannon shot: a ball in flight, smoke at the gun and at the target */
  R.shot = function (x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const dur = W.clamp(d / 520, 0.22, 0.7);
    R.fx.push({ type: 'ball', x0: x0, y0: y0, x1: x1, y1: y1, t: 0, dur: dur, delay: 0 });
    R.fx.push({ type: 'puff', x: x0, y: y0, t: 0, dur: 0.5, delay: 0, r: 15 });
    R.fx.push({ type: 'puff', x: x1, y: y1, t: 0, dur: 0.65, delay: dur, r: 26 });
  };
  R.shake = function (s) { R.shakeT = Math.max(R.shakeT, s || 0.25); };

  /* ---------- flags ---------- */
  function drawFlagShape(g, x, y, w, h, nation, wave) {
    const path = function () {
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w * 0.5, y + wave, x + w, y + wave * 1.3);
      g.lineTo(x + w, y + h + wave * 1.3);
      g.quadraticCurveTo(x + w * 0.5, y + h + wave, x, y + h);
      g.closePath();
    };
    g.save();
    path(); g.clip();
    g.fillStyle = '#f4efe2'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
    if (nation === 'england') {
      g.fillStyle = '#c0282d';
      g.fillRect(x + w * 0.4, y - 1, w * 0.2, h + 2);
      g.fillRect(x - 1, y + h * 0.38, w + 2, h * 0.24);
    } else if (nation === 'spain') {
      g.fillStyle = '#f1c232'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
      g.fillStyle = '#b5222a';
      g.fillRect(x - 1, y - 1, w + 2, h * 0.28);
      g.fillRect(x - 1, y + h * 0.72, w + 2, h * 0.28);
      g.fillStyle = '#8a1c1c'; g.fillRect(x + w * 0.38, y + h * 0.36, w * 0.24, h * 0.28);
    } else if (nation === 'france') {
      g.fillStyle = '#1f4fa0'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
      g.fillStyle = '#f3efe2';
      g.fillRect(x + w * 0.42, y - 1, w * 0.16, h + 2);
      g.fillRect(x - 1, y + h * 0.42, w + 2, h * 0.16);
    } else if (nation === 'denmark') {
      g.fillStyle = '#c60c30'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
      g.fillStyle = '#f5f1e6';
      g.fillRect(x + w * 0.3, y - 2, w * 0.16, h + 4);
      g.fillRect(x - 1, y + h * 0.42, w + 2, h * 0.16);
    } else if (nation === 'pirates') {
      g.fillStyle = '#1a1a1a'; g.fillRect(x - 1, y - 2, w + 2, h + 4);
      g.fillStyle = '#f4ecd8';
      g.beginPath(); g.arc(x + w * 0.5, y + h * 0.45, w * 0.18, 0, Math.PI * 2); g.fill();
      g.fillRect(x + w * 0.46, y + h * 0.62, w * 0.08, h * 0.24);
    } else {
      g.fillStyle = '#e8722a'; g.fillRect(x - 1, y - 2, w + 2, h / 3 + 1);
      g.fillStyle = '#f5f1e6'; g.fillRect(x - 1, y + h / 3 - 1, w + 2, h / 3 + 1);
      g.fillStyle = '#21468b'; g.fillRect(x - 1, y + 2 * h / 3 - 1, w + 2, h / 3 + 2);
    }
    g.restore();
    g.save();
    path();
    g.strokeStyle = 'rgba(20,12,6,0.72)'; g.lineWidth = 1.6; g.stroke();
    g.restore();
  }

  R.flagSVG = function (nation) {
    let inner;
    if (nation === 'england') {
      inner = '<rect width="44" height="30" fill="#f4efe2"/><rect x="17.6" width="8.8" height="30" fill="#c0282d"/><rect y="11.4" width="44" height="7.2" fill="#c0282d"/>';
    } else if (nation === 'spain') {
      inner = '<rect width="44" height="30" fill="#f1c232"/><rect width="44" height="8" fill="#b5222a"/><rect y="22" width="44" height="8" fill="#b5222a"/><rect x="16.5" y="10.5" width="11" height="9" fill="#8a1c1c"/>';
    } else if (nation === 'france') {
      inner = '<rect width="44" height="30" fill="#1f4fa0"/><rect x="18.5" width="7" height="30" fill="#f3efe2"/><rect y="11.5" width="44" height="7" fill="#f3efe2"/>';
    } else if (nation === 'denmark') {
      inner = '<rect width="44" height="30" fill="#c60c30"/><rect x="13" width="7" height="30" fill="#f5f1e6"/><rect y="11.5" width="44" height="7" fill="#f5f1e6"/>';
    } else if (nation === 'pirates') {
      inner = '<rect width="44" height="30" fill="#1a1a1a"/><circle cx="22" cy="13" r="6" fill="#f4ecd8"/><rect x="20.5" y="19" width="3" height="7" fill="#f4ecd8"/>';
    } else {
      inner = '<rect width="44" height="30" fill="#f5f1e6"/><rect width="44" height="10" fill="#e8722a"/><rect y="20" width="44" height="10" fill="#21468b"/>';
    }
    return '<svg viewBox="0 0 44 30" preserveAspectRatio="none" aria-hidden="true">' + inner + '</svg>';
  };

  function symbolSVG(id, color) {
    const c = color || '#f4efe2';
    switch (id) {
      case 'anchor': return '<path d="M50 12 L50 82 M26 34 L74 34 M50 82 C24 82 20 56 34 50 M50 82 C76 82 80 56 66 50" stroke="' + c + '" stroke-width="8" fill="none" stroke-linecap="round"/>';
      case 'star': return '<polygon points="50,6 61,36 95,36 68,58 79,92 50,70 21,92 32,58 5,36 39,36" fill="' + c + '"/>';
      case 'sun': return '<circle cx="50" cy="50" r="16" fill="' + c + '"/><g stroke="' + c + '" stroke-width="6" stroke-linecap="round"><line x1="50" y1="8" x2="50" y2="24"/><line x1="50" y1="76" x2="50" y2="92"/><line x1="8" y1="50" x2="24" y2="50"/><line x1="76" y1="50" x2="92" y2="50"/><line x1="20" y1="20" x2="32" y2="32"/><line x1="68" y1="68" x2="80" y2="80"/><line x1="80" y1="20" x2="68" y2="32"/><line x1="20" y1="80" x2="32" y2="68"/></g>';
      case 'moon': return '<path d="M62 12 A34 34 0 1 0 62 88 A26 26 0 1 1 62 12 Z" fill="' + c + '"/>';
      case 'lion': return '<circle cx="50" cy="44" r="24" fill="' + c + '"/><circle cx="38" cy="40" r="4" fill="#1a1a1a"/><circle cx="62" cy="40" r="4" fill="#1a1a1a"/><path d="M42 56 Q50 62 58 56" stroke="#1a1a1a" stroke-width="3" fill="none"/>';
      case 'skull': return '<circle cx="50" cy="40" r="24" fill="' + c + '"/><rect x="34" y="58" width="32" height="22" rx="6" fill="' + c + '"/><circle cx="40" cy="38" r="5" fill="#1a1a1a"/><circle cx="60" cy="38" r="5" fill="#1a1a1a"/><rect x="42" y="62" width="4" height="12" fill="#1a1a1a"/><rect x="50" y="62" width="4" height="12" fill="#1a1a1a"/><rect x="58" y="62" width="4" height="12" fill="#1a1a1a"/>';
      case 'crown': return '<path d="M18 72 L18 40 L34 56 L50 24 L66 56 L82 40 L82 72 Z" fill="' + c + '"/>';
      case 'swords': return '<g stroke="' + c + '" stroke-width="6" stroke-linecap="round"><line x1="20" y1="20" x2="80" y2="80"/><line x1="80" y1="20" x2="20" y2="80"/><rect x="44" y="44" width="12" height="12" fill="' + c + '"/></g>';
      case 'wheel': return '<circle cx="50" cy="50" r="30" fill="none" stroke="' + c + '" stroke-width="8"/><circle cx="50" cy="50" r="8" fill="' + c + '"/><g stroke="' + c + '" stroke-width="6"><line x1="50" y1="20" x2="50" y2="80"/><line x1="20" y1="50" x2="80" y2="50"/><line x1="28" y1="28" x2="72" y2="72"/><line x1="72" y1="28" x2="28" y2="72"/></g>';
      case 'compass': return '<circle cx="50" cy="50" r="34" fill="none" stroke="' + c + '" stroke-width="6"/><polygon points="50,20 58,50 50,80 42,50" fill="' + c + '"/>';
      case 'parrot': return '<path d="M30 70 Q20 40 40 24 Q60 12 74 30 Q84 44 70 60 Q60 68 44 66" fill="' + c + '"/><circle cx="62" cy="30" r="4" fill="#1a1a1a"/>';
      case 'palm': return '<rect x="46" y="40" width="8" height="46" fill="' + c + '"/><path d="M50 40 Q20 30 24 12 Q40 28 50 40 Q60 28 76 12 Q80 30 50 40" fill="' + c + '"/>';
      case 'snake': return '<path d="M20 70 Q30 40 50 40 Q70 40 70 24 Q70 12 58 12" stroke="' + c + '" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="58" cy="12" r="6" fill="' + c + '"/>';
      case 'bull': return '<ellipse cx="50" cy="54" rx="26" ry="20" fill="' + c + '"/><path d="M28 40 Q18 24 30 20 M72 40 Q82 24 70 20" stroke="' + c + '" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="42" cy="50" r="3" fill="#1a1a1a"/><circle cx="58" cy="50" r="3" fill="#1a1a1a"/>';
      case 'eagle': return '<path d="M50 20 L70 40 L90 34 L74 56 L50 80 L26 56 L10 34 L30 40 Z" fill="' + c + '"/>';
      case 'fleur': return '<path d="M50 10 Q62 26 50 40 Q38 26 50 10 M30 44 Q44 52 50 70 Q56 52 70 44 Q60 60 50 86 Q40 60 30 44" fill="' + c + '"/>';
      case 'cannon': return '<rect x="20" y="44" width="60" height="22" rx="6" fill="' + c + '"/><circle cx="26" cy="68" r="8" fill="' + c + '"/><circle cx="74" cy="68" r="8" fill="' + c + '"/><rect x="74" y="38" width="12" height="12" rx="3" fill="' + c + '"/>';
      case 'chest': return '<rect x="22" y="40" width="56" height="36" rx="6" fill="' + c + '"/><rect x="22" y="34" width="56" height="12" rx="4" fill="' + c + '"/><rect x="44" y="46" width="12" height="10" fill="#1a1a1a"/>';
      case 'mermaid': return '<circle cx="50" cy="26" r="12" fill="' + c + '"/><path d="M50 38 L40 58 L30 86 L70 86 L60 58 Z" fill="' + c + '"/>';
      case 'shell': return '<path d="M50 16 L74 60 Q50 84 26 60 Z" fill="' + c + '"/><path d="M50 16 L50 80" stroke="#1a1a1a" stroke-width="3"/>';
      case 'cross': return '<rect x="40" y="16" width="20" height="68" fill="' + c + '"/><rect x="20" y="36" width="60" height="20" fill="' + c + '"/>';
      case 'diamond': return '<polygon points="50,12 84,50 50,88 16,50" fill="' + c + '"/>';
      case 'lightning': return '<polygon points="58,8 34,52 50,52 42,92 74,44 58,44" fill="' + c + '"/>';
      case 'heart': return '<path d="M50 86 Q16 60 16 36 Q16 16 34 16 Q50 16 50 32 Q50 16 66 16 Q84 16 84 36 Q84 60 50 86 Z" fill="' + c + '"/>';
      case 'turtle': return '<ellipse cx="50" cy="52" rx="26" ry="20" fill="' + c + '"/><circle cx="78" cy="52" r="10" fill="' + c + '"/><circle cx="82" cy="49" r="2" fill="#1a1a1a"/>';
      case 'whale': return '<path d="M16 56 Q30 30 56 40 Q76 46 84 34 L84 70 Q70 60 56 60 Q30 66 16 56 Z" fill="' + c + '"/>';
      default: return '<circle cx="50" cy="50" r="20" fill="' + c + '"/>';
    }
  }

  R.companyFlagSVG = function (flag) {
    const f = flag || {};
    const field = f.field || '#1f3b73';
    const stripe = f.stripe || '#d4a017';
    const symbol = f.symbol || 'anchor';
    const symbolColor = f.symbolColor || '#f4efe2';
    const layout = f.layout || 'plain';
    let inner = '<rect width="120" height="80" fill="' + field + '"/>';
    if (layout === 'stripes2') inner += '<rect y="26" width="120" height="28" fill="' + stripe + '"/>';
    else if (layout === 'cross') { inner += '<rect x="50" width="20" height="80" fill="' + stripe + '"/><rect y="30" width="120" height="20" fill="' + stripe + '"/>'; }
    else if (layout === 'quartered') { inner += '<rect width="60" height="40" fill="' + stripe + '"/><rect x="60" y="40" width="60" height="40" fill="' + stripe + '"/>'; }
    else if (layout === 'diagonal') inner += '<polygon points="0,0 120,0 0,80" fill="' + stripe + '"/>';
    else if (layout === 'chevron') inner += '<polygon points="0,0 60,40 0,80" fill="' + stripe + '"/><polygon points="120,0 60,40 120,80" fill="' + stripe + '"/>';
    inner += '<g transform="translate(60,40) scale(0.42) translate(-50,-50)">' + symbolSVG(symbol, symbolColor) + '</g>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" preserveAspectRatio="xMidYMid meet">' + inner + '</svg>';
  };

  R.symbolSVG = symbolSVG;
  R.companyFlagImage = function (flag) {
    R._flagImg = R._flagImg || {};
    const key = JSON.stringify(flag || {});
    if (R._flagImg[key]) return R._flagImg[key];
    const img = new Image();
    const svg = R.companyFlagSVG(flag);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    R._flagImg[key] = img;
    return img;
  };

  /* ---------- cities: real towns drawn on the islands near each port ---------- */
  const CITY = {
    small: { w: 62, h: 62, rows: 1, church: false, fort: false, wall: false },
    mid: { w: 92, h: 96, rows: 2, church: true, fort: true, wall: false },
    major: { w: 126, h: 132, rows: 3, church: true, fort: true, wall: true }
  };
  const WALLS = ['#efe3c8', '#e9d6b2', '#f4eee0', '#dcc59c', '#e7d0a8', '#f0e0c0'];
  const ROOFS = ['#b5532f', '#c4623a', '#a5492a', '#c97a45', '#96502f', '#b8603b'];
  const STONE = '#c9bfa8';

  /* The town is drawn once for each port and kept as a small picture, turned so that
     it lies along the shore behind the pier. The part nearest the sea is at the top. */
  function buildCitySprite(port) {
    const cfg = CITY[port.size] || CITY.mid;
    /* the town never grows past the island it stands on */
    const Wd = Math.max(40, Math.min(cfg.w, (port.cityHalf || cfg.w) - 4));
    const top = 34;
    const H = Math.max(34, Math.min(cfg.h, (port.cityDir || 90) - 32));
    const S = 2.2;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(Wd * 2 * S);
    cv.height = Math.ceil((top + H) * S);
    const g = cv.getContext('2d');
    g.scale(S, S);
    g.translate(Wd, top);
    const rng = W.rng(port.seed * 77 + 3);
    const hw = Wd - 12;
    const ymax = H - 6;

    /* packed earth under the streets */
    g.fillStyle = 'rgba(214,190,140,0.5)';
    g.beginPath(); g.ellipse(0, ymax * 0.45, hw + 4, ymax * 0.62, 0, 0, Math.PI * 2); g.fill();

    /* lanes along the shore and one lane up from the pier */
    g.fillStyle = '#d8bf8b';
    for (let y = 6; y < ymax; y += 26) g.fillRect(-hw, y, hw * 2, 5);
    g.fillRect(-3.2, -top + 6, 6.4, ymax + top);
    g.strokeStyle = 'rgba(120,90,50,0.35)'; g.lineWidth = 0.7;
    for (let y = 6; y < ymax; y += 26) {
      g.beginPath(); g.moveTo(-hw, y); g.lineTo(hw, y); g.moveTo(-hw, y + 5); g.lineTo(hw, y + 5); g.stroke();
    }

    function house(x, y, w, d) {
      g.save(); g.translate(x, y); g.rotate((rng() - 0.5) * 0.16);
      g.fillStyle = 'rgba(20,32,16,0.4)'; g.fillRect(-w / 2 + 2.2, -d / 2 + 2.8, w, d);
      g.fillStyle = WALLS[Math.floor(rng() * WALLS.length)];
      g.fillRect(-w / 2, -d / 2, w, d);
      g.strokeStyle = 'rgba(70,45,20,0.6)'; g.lineWidth = 0.9; g.strokeRect(-w / 2, -d / 2, w, d);
      g.fillStyle = ROOFS[Math.floor(rng() * ROOFS.length)];
      g.fillRect(-w / 2 + 1, -d / 2 + 1, w - 2, d * 0.62);
      g.strokeStyle = 'rgba(60,25,12,0.5)'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(-w / 2 + 1, -d * 0.19 + 1); g.lineTo(w / 2 - 1, -d * 0.19 + 1); g.stroke();
      g.restore();
    }

    /* rows of houses; the middle of the town stays open as a plaza */
    for (let r = 0, y = 6; y < ymax && r < cfg.rows + 1; r++, y += 26) {
      const y0 = y + 5;
      let x = -hw + 2;
      if (y0 + 12 > ymax) break;
      while (x < hw - 12) {
        const w = 11 + rng() * 9, d = 9 + rng() * Math.max(2, Math.min(6, ymax - y0 - 8));
        if (x + w > hw) break;
        const cx = x + w / 2, cy = y0 + d / 2 + 1;
        const inPlaza = r === Math.floor((ymax - 6) / 52) && Math.abs(cx) < 14;
        if (!inPlaza && Math.abs(cx) > 7 + w / 2) house(cx, cy, w, d);
        x += w + 1.5 + rng() * 4;
      }
    }

    /* church with a bell tower and a cross */
    if (cfg.church) {
      const cy = Math.min(ymax - 18, 30);
      g.save(); g.translate(0, cy);
      g.fillStyle = 'rgba(20,32,16,0.4)'; g.fillRect(-9, -4, 22, 13);
      g.fillStyle = '#f2e8d0'; g.fillRect(-11, -6, 22, 13);
      g.strokeStyle = 'rgba(70,45,20,0.6)'; g.lineWidth = 1; g.strokeRect(-11, -6, 22, 13);
      g.fillStyle = '#a5492a'; g.fillRect(-11, -6, 22, 7);
      g.fillStyle = '#8f3e22'; g.beginPath(); g.moveTo(-12, -6); g.lineTo(0, -13); g.lineTo(12, -6); g.closePath(); g.fill();
      g.fillStyle = '#e8dcc0'; g.fillRect(11, -2, 8, 9);
      g.strokeRect(11, -2, 8, 9);
      g.fillStyle = '#7a3620'; g.beginPath(); g.moveTo(10.5, -2); g.lineTo(15, -7); g.lineTo(19.5, -2); g.closePath(); g.fill();
      g.strokeStyle = '#3a2512'; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(15, -7); g.lineTo(15, -11); g.moveTo(13.2, -9.4); g.lineTo(16.8, -9.4); g.stroke();
      g.restore();
    }

    /* stone fort with bastions by the shore */
    if (cfg.fort) {
      g.save(); g.translate(hw - 18, -2);
      g.fillStyle = 'rgba(20,32,16,0.4)'; g.fillRect(-9, -5, 20, 18);
      g.fillStyle = STONE;
      g.beginPath();
      g.moveTo(-11, -6); g.lineTo(-5, -6); g.lineTo(-5, -9); g.lineTo(5, -9); g.lineTo(5, -6);
      g.lineTo(11, -6); g.lineTo(11, 0); g.lineTo(14, 3); g.lineTo(11, 6); g.lineTo(11, 11);
      g.lineTo(5, 11); g.lineTo(4, 8); g.lineTo(-4, 8); g.lineTo(-5, 11); g.lineTo(-11, 11);
      g.lineTo(-11, 6); g.lineTo(-14, 3); g.lineTo(-11, 0); g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(70,55,35,0.75)'; g.lineWidth = 0.9; g.stroke();
      g.fillStyle = 'rgba(60,45,28,0.35)'; g.fillRect(-5, -4, 9, 8);
      g.restore();
    }

    /* city wall on the landward side */
    if (cfg.wall) {
      g.strokeStyle = '#b9ad93'; g.lineWidth = 4.2; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-hw + 2, 2); g.lineTo(-hw + 2, ymax - 4);
      g.lineTo(hw - 2, ymax - 4); g.lineTo(hw - 2, 2);
      g.stroke();
      g.strokeStyle = 'rgba(70,55,35,0.7)'; g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-hw + 4.2, 2); g.lineTo(-hw + 4.2, ymax - 6);
      g.lineTo(hw - 4.2, ymax - 6); g.lineTo(hw - 4.2, 2);
      g.stroke();
      for (let k = -1; k <= 1; k++) {
        const tx = k * (hw - 2), ty = ymax - 4;
        g.fillStyle = '#c9bfa8'; g.fillRect(tx - 5, ty - 5, 10, 10);
        g.strokeStyle = 'rgba(70,55,35,0.75)'; g.lineWidth = 0.9; g.strokeRect(tx - 5, ty - 5, 10, 10);
        g.fillStyle = '#a5492a'; g.beginPath(); g.moveTo(tx - 6, ty - 5); g.lineTo(tx, ty - 10); g.lineTo(tx + 6, ty - 5); g.closePath(); g.fill();
      }
    }

    port._citySprite = { cv: cv, top: top, h: top + H, w: Wd };
  }

  function drawCity(g, port) {
    if (!port.city) return;
    if (!port._citySprite) buildCitySprite(port);
    const s = port._citySprite;
    g.save();
    g.translate(port.city.x, port.city.y);
    g.rotate(port.dockAngle + Math.PI / 2);
    g.drawImage(s.cv, -s.w, -s.top, s.w * 2, s.h);
    g.restore();
  }

  /* ---------- port ---------- */
  function drawNamePlate(g, text, x, y, nation, near) {
    g.font = '700 23px Georgia, "Times New Roman", serif';
    const tw = g.measureText(text).width;
    const w = tw + 64, h = 40;
    const x0 = x - w / 2, y0 = y - h / 2;
    W.rr(g, x0, y0, w, h, 11);
    g.fillStyle = 'rgba(32,20,10,0.9)'; g.fill();
    g.lineWidth = near ? 2.6 : 1.7;
    g.strokeStyle = near ? '#ffd873' : 'rgba(226,178,74,0.8)';
    g.stroke();
    drawFlagShape(g, x0 + 11, y0 + 9, 28, 22, nation, 0);
    g.fillStyle = '#f8ebc8';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(text, x0 + 48, y + 1);
  }

  function drawPort(g, port, t, near) {
    const d = port.dock, sh = port.shore, ang = port.dockAngle;

    /* the city on the island */
    drawCity(g, port);

    /* pier */
    g.save();
    g.translate(sh.x, sh.y); g.rotate(ang);
    const len = Math.hypot(d.x - sh.x, d.y - sh.y) + 12;
    g.fillStyle = '#6b4523'; g.fillRect(-8, -8, len, 16);
    g.fillStyle = '#8a5c30';
    for (let i = 2; i < len; i += 11) g.fillRect(i - 8, -8, 3, 16);
    g.strokeStyle = '#3a2512'; g.lineWidth = 1.6; g.strokeRect(-8, -8, len, 16);
    g.fillStyle = '#3a2512';
    g.fillRect(len - 12, -10, 5, 5); g.fillRect(len - 12, 5, 5, 5);
    g.restore();

    /* dock ring */
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + port.x * 0.013);
    g.beginPath(); g.arc(d.x, d.y, 30 + pulse * 7, 0, Math.PI * 2);
    if (near) { g.fillStyle = 'rgba(255,214,110,0.14)'; g.fill(); }
    g.strokeStyle = near ? 'rgba(255,214,110,' + (0.65 + pulse * 0.3).toFixed(3) + ')' : 'rgba(255,228,160,' + (0.22 + pulse * 0.16).toFixed(3) + ')';
    g.lineWidth = near ? 3.2 : 2; g.stroke();

    /* flag pole near pier root */
    const px = sh.x - Math.sin(ang) * 24 + Math.cos(ang) * 6;
    const py = sh.y + Math.cos(ang) * 24 + Math.sin(ang) * 6;
    g.strokeStyle = '#2a1a0c'; g.lineWidth = 3.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - 54); g.stroke();
    g.fillStyle = '#e2b24a'; g.beginPath(); g.arc(px, py - 56, 4, 0, Math.PI * 2); g.fill();
    drawFlagShape(g, px + 2, py - 54, 36, 24, port.nation, Math.sin(t * 3 + port.x) * 3.5);

    /* town name plate on the island, just inland behind the town */
    const lp = port.label || { x: port.x, y: port.y };
    drawNamePlate(g, port.name, lp.x, lp.y, port.nation, near);
  }

  /* ---------- ship ---------- */
  function drawSail(g, x0, half, bulge, fill, edge) {
    g.beginPath();
    g.moveTo(x0, -half);
    g.quadraticCurveTo(x0 + bulge * 0.28, 0, x0, half);
    g.quadraticCurveTo(x0 + bulge, 0, x0, -half);
    g.closePath();
    g.fillStyle = fill; g.fill();
    g.strokeStyle = edge; g.lineWidth = 1.6; g.stroke();
    g.strokeStyle = 'rgba(150,125,80,0.4)'; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x0 + bulge * 0.42, -half * 0.55);
    g.quadraticCurveTo(x0 + bulge * 0.62, 0, x0 + bulge * 0.42, half * 0.55);
    g.stroke();
  }

  const MERCHANT = {
    hull: '#5d3a1d', hullEdge: '#241407', deck: '#b88549', deckStroke: 'rgba(60,35,15,0.55)',
    deckLine: 'rgba(70,40,18,0.25)', rail: 'rgba(255,220,150,0.3)',
    sail1: '#f7ead0', sail2: '#f1e0bd', sailEdge: '#a98f5f',
    mast: '#3a2410', pole: '#2a1a0c', pennant: '#b3242b', pennantEdge: '#ffd873'
  };
  const CORSAIR = {
    hull: '#332a27', hullEdge: '#120b09', deck: '#5f4b3d', deckStroke: 'rgba(18,11,8,0.6)',
    deckLine: 'rgba(0,0,0,0.25)', rail: 'rgba(220,190,160,0.22)',
    sail1: '#3b3431', sail2: '#2a2523', sailEdge: '#151110',
    mast: '#1b1310', pole: '#0f0b0a', pennant: '#151010', pennantEdge: '#e2463a'
  };

  function drawVessel(g, ship, t, pal) {
    if (R.vesselDrawer) { R.vesselDrawer(g, ship, t, pal); return; }
    const _type = (ship && (ship.type || ship.typeId)) || 'sloop';
    const _scale = ({ sloop: 0.82, schooner: 0.92, brig: 1.0, frigate: 1.15, galleon: 1.35 })[_type] || 1;
    const _masts = ({ sloop: 1, schooner: 2, brig: 2, frigate: 3, galleon: 3 })[_type] || 2;
    g.save();
    g.translate(ship.x, ship.y);

    /* shadow */
    g.save(); g.rotate(ship.heading); g.scale(_scale, _scale);
    g.fillStyle = 'rgba(0,0,0,0.24)';
    g.beginPath(); g.ellipse(0, 8, 46, 15, 0, 0, Math.PI * 2); g.fill();
    g.restore();

    g.rotate(ship.heading + Math.sin(t * 1.6) * 0.02);
    g.scale(_scale, _scale);
    const rock = 1 + Math.sin(t * 2.0) * 0.012;
    g.scale(rock, rock);

    /* bowsprit */
    g.strokeStyle = pal.mast; g.lineWidth = 3.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(38, 0); g.lineTo(62, 0); g.stroke();

    /* hull */
    g.beginPath();
    g.moveTo(-42, 0);
    g.bezierCurveTo(-38, -11, -18, -16, 6, -15);
    g.quadraticCurveTo(29, -12, 46, 0);
    g.quadraticCurveTo(29, 12, 6, 15);
    g.bezierCurveTo(-18, 16, -38, 11, -42, 0);
    g.closePath();
    g.fillStyle = pal.hull; g.fill();
    g.lineWidth = 2.4; g.strokeStyle = pal.hullEdge; g.stroke();

    /* deck */
    g.beginPath();
    g.moveTo(-32, 0);
    g.bezierCurveTo(-29, -7, -13, -9.5, 5, -8.5);
    g.quadraticCurveTo(23, -6.5, 35, 0);
    g.quadraticCurveTo(23, 6.5, 5, 8.5);
    g.bezierCurveTo(-13, 9.5, -29, 7, -32, 0);
    g.closePath();
    g.fillStyle = pal.deck; g.fill();
    g.strokeStyle = pal.deckStroke; g.lineWidth = 1; g.stroke();
    g.strokeStyle = pal.deckLine;
    for (let x = -24; x <= 26; x += 10) {
      g.beginPath(); g.moveTo(x, -6.5); g.lineTo(x, 6.5); g.stroke();
    }

    /* rails */
    g.strokeStyle = pal.rail; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(-28, -9); g.quadraticCurveTo(4, -14, 34, -4); g.stroke();
    g.beginPath(); g.moveTo(-28, 9); g.quadraticCurveTo(4, 14, 34, 4); g.stroke();

    /* guns */
    const _guns = (ship && isFinite(ship.baseGuns)) ? ship.baseGuns : 0;
    g.fillStyle = pal.hullEdge;
    for (let _gi = 0; _gi < _guns; _gi++) {
      const _gx = -10 + _gi * 9;
      g.fillRect(_gx, -15, 3, 2);
      g.fillRect(_gx, 13, 3, 2);
    }

    /* sails */
    drawSail(g, -8, 19, 17, pal.sail1, pal.sailEdge);
    if (_masts >= 2) drawSail(g, 17, 11.5, 12, pal.sail2, pal.sailEdge);

    /* masts */
    g.fillStyle = pal.mast;
    g.beginPath(); g.arc(-8, 0, 2.6, 0, Math.PI * 2); g.fill();
    if (_masts >= 2) { g.beginPath(); g.arc(17, 0, 2.2, 0, Math.PI * 2); g.fill(); }
    if (_masts >= 3) { g.beginPath(); g.arc(28, 0, 2.0, 0, Math.PI * 2); g.fill(); }

    /* stern company flag */
    const wv = Math.sin(t * 6) * 3;
    g.strokeStyle = pal.pole; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(-42, 0); g.lineTo(-58, 0); g.stroke();
    const fx = -74, fy = -9 + wv, fw = 26, fh = 17;
    const flagImg = (ship && ship.flag && typeof R.companyFlagImage === 'function') ? R.companyFlagImage(ship.flag) : null;
    if (flagImg && flagImg.complete && flagImg.naturalWidth) {
      g.drawImage(flagImg, fx, fy, fw, fh);
    } else {
      g.fillStyle = pal.pennant; g.fillRect(fx, fy, fw, fh);
    }
    g.strokeStyle = 'rgba(20,12,6,0.72)'; g.lineWidth = 1.2; g.strokeRect(fx, fy, fw, fh);

    g.restore();
  }

  function drawShip(g, ship, t) { drawVessel(g, ship, t, (ship && ship.palette) ? ship.palette : MERCHANT); }

  function drawPirate(g, p, t) {
    /* a sunken ship sinks and fades out */
    if (p.dead) {
      const k = W.clamp((p.sinkT || 0) / 1.4, 0, 1);
      g.save();
      g.globalAlpha = Math.max(0, k);
      g.translate(p.x, p.y);
      g.rotate(0.45 * (1 - k));
      g.scale(0.55 + 0.45 * k, 0.55 + 0.45 * k);
      g.translate(-p.x, -p.y);
      drawVessel(g, p, t, CORSAIR);
      g.restore();
      return;
    }
    const battle = p.state === 'battle';
    if (p.hot) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.5);
      g.save();
      g.translate(p.x, p.y);
      g.strokeStyle = 'rgba(255,96,72,' + (0.5 + pulse * 0.4).toFixed(3) + ')';
      g.lineWidth = 3.2;
      g.beginPath(); g.arc(0, 0, 62 + pulse * 9, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    drawVessel(g, p, t, CORSAIR);
    if (p.hot) {
      const label = (battle ? 'Enemy · ' : 'Pirate · ') + p.name;
      g.font = '800 19px "Avenir Next", "Segoe UI", Arial, sans-serif';
      const tw = g.measureText(label).width;
      const w = tw + 28, h = 32;
      const x0 = p.x - w / 2, y0 = p.y - (battle ? 150 : 104);
      W.rr(g, x0, y0, w, h, 9);
      g.fillStyle = 'rgba(64,12,10,0.92)'; g.fill();
      g.strokeStyle = '#ff8266'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#ffe3d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, p.x, y0 + h / 2 + 1);
      /* enemy hull bar in a sea battle */
      if (battle && p.maxHull) {
        const bw = 138, bh = 13, bx = p.x - bw / 2, by = y0 + h + 6;
        W.rr(g, bx, by, bw, bh, 6);
        g.fillStyle = 'rgba(20,10,8,0.86)'; g.fill();
        g.strokeStyle = '#ff9a78'; g.lineWidth = 2; g.stroke();
        const f = W.clamp(p.hull / p.maxHull, 0, 1);
        if (f > 0) {
          W.rr(g, bx + 2, by + 2, Math.max(4, (bw - 4) * f), bh - 4, 4);
          g.fillStyle = '#ff7a5c'; g.fill();
        }
      }
    }
  }

  /* Navigation mark set on the sea chart: a coral flag and a guide line from the ship */
  function drawMark(g, ship, mark, t) {
    g.save();
    g.setLineDash([6, 12]);
    g.lineDashOffset = -t * 24;
    g.strokeStyle = 'rgba(255,150,110,0.62)';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(ship.x, ship.y);
    g.lineTo(mark.x, mark.y);
    g.stroke();
    g.restore();

    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    g.save();
    g.translate(mark.x, mark.y);
    g.fillStyle = 'rgba(255,150,110,0.2)';
    g.beginPath(); g.arc(0, 0, 20 + pulse * 9, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,150,110,' + (0.55 + pulse * 0.4).toFixed(3) + ')';
    g.lineWidth = 3.2;
    g.beginPath(); g.arc(0, 0, 20 + pulse * 9, 0, Math.PI * 2); g.stroke();
    /* pole and coral pennant */
    g.strokeStyle = '#2a1a0c'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -44); g.stroke();
    const wv = Math.sin(t * 5) * 3;
    g.beginPath();
    g.moveTo(0, -44); g.lineTo(34, -35 + wv); g.lineTo(0, -25); g.closePath();
    g.fillStyle = '#ff7a52'; g.fill();
    g.strokeStyle = '#5a1e10'; g.lineWidth = 1.8; g.stroke();
    /* label */
    g.font = '800 17px "Avenir Next", "Segoe UI", Arial, sans-serif';
    const tw = g.measureText('Mark').width;
    const w = tw + 18, h = 24;
    W.rr(g, -w / 2, 26, w, h, 8);
    g.fillStyle = 'rgba(64,20,12,0.88)'; g.fill();
    g.strokeStyle = 'rgba(255,150,110,0.9)'; g.lineWidth = 1.6; g.stroke();
    g.fillStyle = '#ffe3d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Mark', 0, 26 + h / 2 + 1);
    g.restore();
  }

  /* Battle aids on the water: the reach of your guns either side of the ship, and a lock mark
     on the enemy when she is in your broadside */
  function drawBattleAids(g, st, b, t) {
    const ship = st.ship, p = b && b.p;
    if (!ship || !p) return;
    const CFG = W.Battle.CFG;
    const a = W.Battle.state();
    if (!a) return;
    const inArc = a.inRange && a.broadside;
    const ready = b.reload <= 0;
    const side = a.broadside ? (Math.sin(W.angleDiff(ship.heading, a.bearing)) >= 0 ? 1 : -1) : 0;
    for (let k = -1; k <= 1; k += 2) {
      const mid = ship.heading + k * Math.PI / 2;
      const hitSide = inArc && side === k;
      g.beginPath();
      g.moveTo(ship.x, ship.y);
      g.arc(ship.x, ship.y, CFG.RANGE, mid - CFG.ARC, mid + CFG.ARC);
      g.closePath();
      g.fillStyle = hitSide ? (ready ? 'rgba(255,170,110,0.10)' : 'rgba(255,225,170,0.055)') : 'rgba(255,235,190,0.025)';
      g.fill();
      g.beginPath();
      g.arc(ship.x, ship.y, CFG.RANGE, mid - CFG.ARC, mid + CFG.ARC);
      g.strokeStyle = hitSide ? 'rgba(255,170,110,0.8)' : 'rgba(255,235,190,0.3)';
      g.lineWidth = hitSide ? 3 : 1.8;
      g.setLineDash([14, 12]);
      g.stroke();
      g.setLineDash([]);
    }
    if (inArc) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      g.strokeStyle = 'rgba(255,150,110,' + (0.65 + pulse * 0.3).toFixed(3) + ')';
      g.lineWidth = 3;
      g.beginPath(); g.arc(p.x, p.y, 62 + pulse * 6, 0, Math.PI * 2); g.stroke();
    }
  }

  /* ---------- main render ---------- */
  R.render = function (st, t, dt, opt) {
    const scale = R.scaleFor();
    const cam = st.cam;
    const wind = st.wind || { dir: 0 };
    opt = opt || {};

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const grad = ctx.createLinearGradient(0, 0, 0, cssH);
    grad.addColorStop(0, '#0c5072');
    grad.addColorStop(0.55, '#0f5e80');
    grad.addColorStop(1, '#0c5375');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cssW, cssH);

    R.shakeT = Math.max(0, R.shakeT - dt);
    let shx = 0, shy = 0;
    if (R.shakeT > 0) {
      const a = R.shakeT * 28;
      shx = (Math.random() - 0.5) * a; shy = (Math.random() - 0.5) * a;
    }
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (cssW / 2 - cam.x * scale + shx), dpr * (cssH / 2 - cam.y * scale + shy));
    const halfW = cssW / 2 / scale, halfH = cssH / 2 / scale;
    const vx0 = cam.x - halfW, vx1 = cam.x + halfW, vy0 = cam.y - halfH, vy1 = cam.y + halfH;

    /* waves drift with the wind */
    const wdx = Math.cos(wind.dir), wdy = Math.sin(wind.dir);
    for (let i = 0; i < R.waves.length; i++) {
      const w = R.waves[i];
      w.x += wdx * w.sp * dt; w.y += wdy * w.sp * dt;
      if (w.x < -40) w.x += W.WORLD.w + 80; else if (w.x > W.WORLD.w + 40) w.x -= W.WORLD.w + 80;
      if (w.y < -40) w.y += W.WORLD.h + 80; else if (w.y > W.WORLD.h + 40) w.y -= W.WORLD.h + 80;
      if (w.x < vx0 - 30 || w.x > vx1 + 30 || w.y < vy0 - 30 || w.y > vy1 + 30) continue;
      const alpha = 0.10 + 0.09 * Math.sin(t * 1.4 + w.ph);
      if (alpha <= 0.02) continue;
      const a = wind.dir + Math.PI / 2 + w.tilt;
      const ax = Math.cos(a), ay = Math.sin(a);
      const L = w.len;
      ctx.strokeStyle = 'rgba(214,240,250,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(w.x - ax * L, w.y - ay * L);
      ctx.quadraticCurveTo(w.x - ay * 5, w.y + ax * 5, w.x + ax * L, w.y + ay * L);
      ctx.stroke();
    }

    /* islands */
    for (let i = 0; i < W.World.islands.length; i++) {
      const isl = W.World.islands[i];
      if (isl.x + isl.pad < vx0 || isl.x - isl.pad > vx1 || isl.y + isl.pad < vy0 || isl.y - isl.pad > vy1) continue;
      ctx.drawImage(isl.sprite, isl.x - isl.pad, isl.y - isl.pad, isl.pad * 2, isl.pad * 2);
    }

    /* ports */
    const nearId = opt.nearPort ? opt.nearPort.id : null;
    for (let i = 0; i < W.PORTS.length; i++) {
      const p = W.PORTS[i];
      /* A port's city, pier and name plate can sit far from the island centre
         (Havana on Cuba), so cull by every part of the port, not the centre. */
      const xs = [p.x, p.dock.x, p.city.x, (p.label || p).x, p.shore.x];
      const ys = [p.y, p.dock.y, p.city.y, (p.label || p).y, p.shore.y];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let j = 0; j < xs.length; j++) {
        if (xs[j] < minX) minX = xs[j];
        if (xs[j] > maxX) maxX = xs[j];
        if (ys[j] < minY) minY = ys[j];
        if (ys[j] > maxY) maxY = ys[j];
      }
      if (maxX + 520 < vx0 || minX - 520 > vx1 || maxY + 520 < vy0 || minY - 520 > vy1) continue;
      drawPort(ctx, p, t, nearId === p.id);
    }

    /* wake */
    const wake = st.wake || [];
    for (let i = 0; i < wake.length; i++) {
      const w = wake[i];
      const life = W.clamp(w.life, 0, 1);
      const r = w.r + (1 - life) * 15;
      ctx.fillStyle = 'rgba(232,246,252,' + (life * 0.4).toFixed(3) + ')';
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, r * 1.35, r, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    /* sea battle: gun arcs and a lock mark on the enemy */
    if (opt.battle) drawBattleAids(ctx, st, opt.battle, t);

    /* course line and marker */
    const ship = st.ship;
    const markIsTarget = st.mark && ship.target && Math.hypot(ship.target.x - st.mark.x, ship.target.y - st.mark.y) < 2;
    if (ship.target && opt.mode === 'sailing' && !markIsTarget) {
      ctx.save();
      ctx.setLineDash([10, 16]);
      ctx.lineDashOffset = -t * 30;
      ctx.strokeStyle = 'rgba(255,224,150,0.4)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(ship.target.x, ship.target.y);
      ctx.stroke();
      ctx.restore();

      const tx = ship.target.x, ty = ship.target.y;
      ctx.save();
      ctx.translate(tx, ty); ctx.rotate(t * 1.2);
      ctx.strokeStyle = 'rgba(255,216,115,0.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(25, 0); ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,216,115,0.95)';
      ctx.beginPath(); ctx.arc(tx, ty, 3.5, 0, Math.PI * 2); ctx.fill();
    }

    /* navigation mark from the sea chart */
    if (st.mark && opt.mode === 'sailing') drawMark(ctx, ship, st.mark, t);

    /* nation ships */
    const nations = (st.nations && Array.isArray(st.nations.list)) ? st.nations.list : [];
    for (let i = 0; i < nations.length; i++) {
      const ns = nations[i];
      if (!ns) continue;
      if (ns.x < vx0 - 120 || ns.x > vx1 + 120 || ns.y < vy0 - 140 || ns.y > vy1 + 140) continue;
      drawShip(ctx, ns, t);
    }

    /* pirates */
    const pirates = (st.pirates && st.pirates.list) || [];
    for (let i = 0; i < pirates.length; i++) {
      const p = pirates[i];
      if (p.x < vx0 - 120 || p.x > vx1 + 120 || p.y < vy0 - 140 || p.y > vy1 + 140) continue;
      drawPirate(ctx, p, t);
    }

    /* route ships (player-owned ships sailing on their own) */
    const routes = (st.routes && Array.isArray(st.routes)) ? st.routes : [];
    const drawnShips = {};
    for (let ri = 0; ri < routes.length; ri++) {
      const rr = routes[ri];
      const rsh = st.ships && st.ships[rr.shipIndex];
      if (!rsh) continue;
      drawnShips[rr.shipIndex] = true;
      drawShip(ctx, rsh, t);
      ctx.save();
      ctx.fillStyle = 'rgba(255,230,180,0.95)';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(rr.name || 'Route ship', rsh.x, rsh.y - 36);
      ctx.restore();
    }

    /* escort ships following those routes */
    const escortSeen = {};
    for (let ri = 0; ri < routes.length; ri++) {
      const rr = routes[ri];
      const eIdxs = (W.Routes && typeof W.Routes.escortIndices === 'function') ? W.Routes.escortIndices(st, rr) : (rr.escorts || []);
      for (let ei = 0; ei < eIdxs.length; ei++) {
        const idx = eIdxs[ei];
        if (escortSeen[idx] || drawnShips[idx]) continue;
        if (idx === st.activeShip) continue;
        const esh = st.ships && st.ships[idx];
        if (!esh) continue;
        escortSeen[idx] = true;
        drawShip(ctx, esh, t);
        ctx.save();
        ctx.fillStyle = 'rgba(200,230,255,0.95)';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Escort', esh.x, esh.y - 36);
        ctx.restore();
      }
    }

    if (ship) drawShip(ctx, ship, t);

    /* cannon shots: balls in flight and smoke puffs */
    for (let i = R.fx.length - 1; i >= 0; i--) {
      const f = R.fx[i];
      f.t += dt;
      if (f.t < f.delay) continue;
      const k = (f.t - f.delay) / f.dur;
      if (k >= 1) { R.fx.splice(i, 1); continue; }
      if (f.type === 'ball') {
        const x = f.x0 + (f.x1 - f.x0) * k, y = f.y0 + (f.y1 - f.y0) * k;
        const lift = Math.sin(k * Math.PI) * Math.min(30, Math.hypot(f.x1 - f.x0, f.y1 - f.y0) * 0.08);
        ctx.fillStyle = 'rgba(52,36,22,0.9)';
        ctx.beginPath(); ctx.arc(x, y - lift, 3.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,224,150,0.9)';
        ctx.beginPath(); ctx.arc(x - 1, y - lift - 1, 1.5, 0, Math.PI * 2); ctx.fill();
      } else {
        const rr = f.r * (1 + k * 1.7);
        ctx.fillStyle = 'rgba(238,234,222,' + (0.55 * (1 - k)).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(f.x, f.y, rr, 0, Math.PI * 2); ctx.fill();
      }
    }

    /* tap ripples */
    for (let i = R.pings.length - 1; i >= 0; i--) {
      const p = R.pings[i];
      p.t += dt;
      const k = p.t / 0.6;
      if (k >= 1) { R.pings.splice(i, 1); continue; }
      ctx.strokeStyle = 'rgba(255,236,180,' + ((1 - k) * 0.8).toFixed(3) + ')';
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, 8 + k * 40, 0, Math.PI * 2); ctx.stroke();
    }

    /* soft vignette */
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const vg = ctx.createRadialGradient(cssW / 2, cssH / 2, Math.min(cssW, cssH) * 0.42, cssW / 2, cssH / 2, Math.max(cssW, cssH) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4,14,22,0.34)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, cssW, cssH);
  };

  /* detailed ship art lives in js/shipdraw.js: it registers R.vesselDrawer, used by drawVessel above */
  if (!R.vesselDrawer && typeof document !== 'undefined' && typeof document.write === 'function') {
    document.write('<script src="js/shipdraw.js"><\/script>');
  }

  W.Render = R;
})();
