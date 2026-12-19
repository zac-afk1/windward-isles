/* Windward · all sound is made with the Web Audio API (no audio files) */
(function () {
  'use strict';
  const W = (window.W = window.W || {});

  const A = {
    ctx: null,
    master: null,
    muted: false,
    noiseBuf: null,
    ambGain: null,
    ambFilter: null,
    sailLevel: 0
  };

  try { A.muted = localStorage.getItem(W.MUTE_KEY) === '1'; } catch (e) { A.muted = false; }

  A.init = function () {
    if (A.ctx) {
      if (A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (e) {} }
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain();
      A.master.gain.value = A.muted ? 0 : 0.9;
      A.master.connect(A.ctx.destination);

      /* soft wind-and-sea noise buffer */
      const len = A.ctx.sampleRate * 2;
      const buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        d[i] = last * 3.2;
      }
      A.noiseBuf = buf;

      const src = A.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const lp = A.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.4;
      const g = A.ctx.createGain();
      g.gain.value = 0;
      src.connect(lp); lp.connect(g); g.connect(A.master);
      src.start();

      /* slow swell on the filter so the sea breathes */
      const lfo = A.ctx.createOscillator();
      lfo.frequency.value = 0.16;
      const lg = A.ctx.createGain();
      lg.gain.value = 130;
      lfo.connect(lg); lg.connect(lp.frequency);
      lfo.start();

      A.ambGain = g; A.ambFilter = lp;
      A.setSail(A.sailLevel);
    } catch (e) { A.ctx = null; }
  };

  A.blip = function (o) {
    if (!A.ctx || A.muted) return;
    try {
      const t0 = A.ctx.currentTime + (o.delay || 0);
      const osc = A.ctx.createOscillator();
      const g = A.ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.f, t0);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t0 + o.dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.vol || 0.15, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g); g.connect(A.master);
      osc.start(t0); osc.stop(t0 + o.dur + 0.04);
    } catch (e) {}
  };

  A.hit = function (dur, vol, freq) {
    if (!A.ctx || A.muted || !A.noiseBuf) return;
    try {
      const t0 = A.ctx.currentTime;
      const src = A.ctx.createBufferSource();
      src.buffer = A.noiseBuf;
      const f = A.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = freq;
      const g = A.ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(A.master);
      src.start(t0); src.stop(t0 + dur + 0.02);
    } catch (e) {}
  };

  A.play = function (name) {
    if (!A.ctx || A.muted) return;
    switch (name) {
      case 'click':
        A.blip({ f: 620, f2: 500, type: 'triangle', dur: 0.07, vol: 0.14 });
        break;
      case 'buy':
        A.blip({ f: 880, type: 'sine', dur: 0.1, vol: 0.15 });
        A.blip({ f: 1100, type: 'sine', dur: 0.16, vol: 0.12, delay: 0.07 });
        break;
      case 'sell':
        A.blip({ f: 1175, type: 'sine', dur: 0.09, vol: 0.15 });
        A.blip({ f: 1568, type: 'sine', dur: 0.12, vol: 0.13, delay: 0.07 });
        A.blip({ f: 1976, type: 'sine', dur: 0.22, vol: 0.11, delay: 0.14 });
        break;
      case 'deny':
        A.blip({ f: 190, f2: 135, type: 'sawtooth', dur: 0.17, vol: 0.08 });
        break;
      case 'bell':
        A.blip({ f: 784, type: 'sine', dur: 0.9, vol: 0.16 });
        A.blip({ f: 1175, type: 'sine', dur: 0.55, vol: 0.06, delay: 0.02 });
        A.blip({ f: 1568, type: 'sine', dur: 0.4, vol: 0.04, delay: 0.03 });
        break;
      case 'thud':
        A.hit(0.28, 0.3, 220);
        A.blip({ f: 95, f2: 45, type: 'sine', dur: 0.3, vol: 0.28 });
        break;
      case 'save':
        A.blip({ f: 523, type: 'triangle', dur: 0.1, vol: 0.12 });
        A.blip({ f: 784, type: 'triangle', dur: 0.2, vol: 0.12, delay: 0.09 });
        break;
      case 'alarm':
        A.blip({ f: 196, f2: 147, type: 'sawtooth', dur: 0.4, vol: 0.09 });
        A.blip({ f: 233, f2: 175, type: 'square', dur: 0.36, vol: 0.05, delay: 0.04 });
        A.blip({ f: 196, f2: 147, type: 'sawtooth', dur: 0.5, vol: 0.09, delay: 0.42 });
        break;
      case 'cannon':
        A.hit(0.5, 0.45, 170);
        A.blip({ f: 120, f2: 38, type: 'sine', dur: 0.5, vol: 0.32 });
        break;
    }
  };

  A.setMuted = function (m) {
    A.muted = !!m;
    try { localStorage.setItem(W.MUTE_KEY, A.muted ? '1' : '0'); } catch (e) {}
    if (A.master && A.ctx) {
      try { A.master.gain.setTargetAtTime(A.muted ? 0 : 0.9, A.ctx.currentTime, 0.03); } catch (e) { A.master.gain.value = A.muted ? 0 : 0.9; }
    }
  };
  A.toggleMute = function () { A.setMuted(!A.muted); return A.muted; };

  /* level: 0 at rest in port, up to ~1 at full speed */
  A.setSail = function (level) {
    A.sailLevel = level;
    if (!A.ctx || !A.ambGain) return;
    try {
      const t = A.ctx.currentTime;
      A.ambGain.gain.setTargetAtTime(W.clamp(level, 0, 1) * 0.085, t, 0.5);
      if (A.ambFilter) A.ambFilter.frequency.setTargetAtTime(260 + W.clamp(level, 0, 1) * 420, t, 0.6);
    } catch (e) {}
  };

  W.Audio = A;
})();
