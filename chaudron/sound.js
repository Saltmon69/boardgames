/* Chaudron : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance d'atelier d'alchimiste : bulles, fioles qui tintent, carillons, fumée, avec une réverbération de crypte.
   window.ChaudronSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
(function (root) {
  'use strict';
  const KEY = 'chaudron.sound', MKEY = 'chaudron.music';
  let ctx = null, master = null, dry = null, wet = null, noiseBuf = null;
  let muted = false, musicOn = false;
  try { muted = localStorage.getItem(KEY) === 'off'; musicOn = localStorage.getItem(MKEY) === 'on'; } catch (e) {}

  function init() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    // Réverbération : réponse impulsionnelle fabriquée avec du bruit qui décroît.
    const len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
    wet = ctx.createGain(); wet.gain.value = 0.32; wet.connect(conv); conv.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (musicOn) startMusic();
    return ctx;
  }
  // Les navigateurs n'autorisent le son qu'après un geste de l'utilisateur.
  const unlock = () => { if (init() && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  ['pointerdown', 'keydown'].forEach(ev => root.addEventListener(ev, unlock, { capture: true, passive: true }));

  function out(node, rev) {
    node.connect(dry);
    if (rev !== 0) { const s = ctx.createGain(); s.gain.value = rev === undefined ? 1 : rev; node.connect(s); s.connect(wet); }
  }
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function tone(f, t, vol, dec, type, o) {
    o = o || {};
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dec));
    if (o.detune) osc.detune.value = o.detune;
    env(g, t, o.a || 0.005, vol, dec);
    let last = osc;
    if (o.cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.cut; fl.Q.value = o.q || 1; osc.connect(fl); last = fl; }
    last.connect(g); out(g, o.rev);
    osc.start(t); osc.stop(t + (o.a || 0.005) + dec + 0.05);
  }
  // Clochette de verre : quelques partiels inharmoniques.
  function bell(f, t, vol, dec, rev) {
    [[1, 1], [2.76, 0.45], [5.4, 0.25], [8.93, 0.12]].forEach(([m, a]) => tone(f * m, t, vol * a, dec / (m > 1 ? m * 0.6 : 1), 'sine', { rev }));
  }
  function noise(t, dur, vol, type, f0, f1, q, rev) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, Math.min(0.02, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // Une bulle : sinus court dont la hauteur monte vite.
  const bubble = (t, vol, f) => { f = f || 300 + Math.random() * 500; tone(f, t, vol, 0.07, 'sine', { to: f * (1.8 + Math.random()), glide: 0.06, rev: 0.4 }); };
  const bubbles = (t, n, vol, spread) => { for (let i = 0; i < n; i++) bubble(t + Math.random() * spread, vol * (0.5 + Math.random() * 0.5)); };

  // Ré dorien : ré, mi, fa, sol, la, si, do.
  const NT = { D3: 146.83, A3: 220, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, A5: 880, D6: 1174.66 };

  const SOUNDS = {
    tick: (t, v) => tone(2400, t, 0.06 * v, 0.03, 'triangle', { rev: 0 }),
    deal: (t, v) => { for (let i = 0; i < 10; i++) noise(t + i * 0.05, 0.05, 0.16 * v, 'bandpass', 2500, 4500, 2, 0.2); },
    flip: (t, v) => { noise(t, 0.09, 0.22 * v, 'bandpass', 1800, 5200, 1.6, 0.2); tone(NT.A5, t + 0.05, 0.05 * v, 0.25, 'triangle'); },
    draw: (t, v) => { noise(t, 0.18, 0.2 * v, 'bandpass', 1200, 4200, 1.4, 0.3); },
    take: (t, v) => { bubbles(t, 4, 0.12 * v, 0.15); noise(t + 0.05, 0.2, 0.15 * v, 'lowpass', 900, 3000, 1, 0.5); },
    swap: (t, v) => { noise(t, 0.08, 0.2 * v, 'bandpass', 900, 2500, 2, 0.2); bell(NT.E5, t + 0.04, 0.09 * v, 0.6, 0.6); },
    plop: (t, v) => { tone(180, t, 0.28 * v, 0.18, 'sine', { to: 70, rev: 0.6 }); bubbles(t + 0.05, 5, 0.1 * v, 0.3); },
    dump: (t, v) => { tone(160, t, 0.25 * v, 0.2, 'sine', { to: 60, rev: 0.6 }); noise(t + 0.03, 0.35, 0.15 * v, 'lowpass', 2500, 300, 1, 0.6); bubbles(t + 0.1, 6, 0.1 * v, 0.4); },
    reveal: (t, v) => { noise(t, 0.08, 0.2 * v, 'bandpass', 2200, 5000, 1.6, 0.2); bell(NT.D5, t + 0.05, 0.07 * v, 0.7); },
    good: (t, v) => { bell(NT.A5, t, 0.08 * v, 0.9); bell(NT.D6, t + 0.08, 0.06 * v, 1.1); },
    bad: (t, v) => { tone(NT.D3, t, 0.18 * v, 0.5, 'sawtooth', { cut: 500, rev: 0.6 }); tone(NT.D3 * 1.06, t, 0.12 * v, 0.5, 'sawtooth', { cut: 500, rev: 0.6 }); },
    distill: (t, v) => {
      bubbles(t, 18, 0.13 * v, 0.9);
      noise(t + 0.1, 1.1, 0.22 * v, 'bandpass', 300, 5000, 1.2, 0.8);
      [NT.D5, NT.F5, NT.A5, NT.D6].forEach((f, i) => bell(f, t + 0.35 + i * 0.09, 0.08 * v, 1.4));
    },
    turn: (t, v) => { bell(NT.A4, t, 0.09 * v, 1.2); bell(NT.D5, t + 0.12, 0.08 * v, 1.4); },
    lastcall: (t, v) => {
      tone(NT.D3, t, 0.25 * v, 1.6, 'triangle', { a: 0.05, rev: 1 });
      tone(NT.A3, t + 0.05, 0.18 * v, 1.6, 'triangle', { a: 0.05, rev: 1 });
      bell(NT.D5, t + 0.2, 0.1 * v, 1.8); bell(NT.F5, t + 0.45, 0.08 * v, 1.8);
    },
    count: (t, v) => tone(1400 + Math.random() * 300, t, 0.05 * v, 0.05, 'triangle', { rev: 0.2 }),
    doubled: (t, v) => {
      tone(220, t, 0.25 * v, 0.6, 'sawtooth', { to: 110, cut: 900, rev: 0.7 });
      tone(233, t, 0.2 * v, 0.6, 'sawtooth', { to: 116, cut: 900, rev: 0.7 });
      noise(t, 0.6, 0.2 * v, 'lowpass', 1200, 150, 1, 0.6);
    },
    roundEnd: (t, v) => { [NT.D4, NT.F4, NT.A4, NT.D5].forEach((f, i) => bell(f, t + i * 0.12, 0.08 * v, 1.5)); bubbles(t, 8, 0.08 * v, 0.8); },
    win: (t, v) => {
      const arp = [NT.D4, NT.F4, NT.A4, NT.D5, NT.E5, NT.F5, NT.A5, NT.D6];
      arp.forEach((f, i) => bell(f, t + i * 0.09, 0.09 * v, 1.6));
      [NT.D4, NT.A4, NT.F5].forEach(f => tone(f, t + 0.8, 0.07 * v, 2.2, 'triangle', { a: 0.15, rev: 1 }));
      bubbles(t + 0.2, 26, 0.1 * v, 1.6);
      noise(t + 0.75, 1.3, 0.12 * v, 'highpass', 4000, 9000, 1, 1);
    },
    lose: (t, v) => { [NT.A4, NT.F4, NT.E4, NT.D4].forEach((f, i) => tone(f, t + i * 0.22, 0.1 * v, 0.6, 'triangle', { rev: 0.8 })); tone(NT.D3, t + 0.9, 0.14 * v, 1.6, 'triangle', { rev: 1 }); },
    err: (t, v) => tone(200, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 }),
    whoosh: (t, v) => noise(t, 0.5, 0.25 * v, 'bandpass', 400, 3500, 1.4, 0.5)
  };

  /* ===== Musique d'ambiance (désactivée par défaut) =====
     Une nappe grave en ré dorien, des notes de harpe au hasard et le chaudron qui bouillonne. */
  let mGain = null, mTimer = null, mNext = 0, mStep = 0;
  const HARP = [NT.D4, NT.E4, NT.F4, NT.A4, NT.B4, NT.C5, NT.D5, NT.E5, NT.F5, NT.A5];
  const DRONES = [[73.42, 110, 146.83], [65.41, 98, 130.81], [87.31, 130.81, 174.61], [73.42, 110, 164.81]];
  function mnote(f, t, vol, dec, type, a) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 1400;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + (a || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    const s = ctx.createGain(); s.gain.value = 0.8; g.connect(s); s.connect(wet);
    o.start(t); o.stop(t + dec + 0.05);
  }
  function musicTick() {
    if (!ctx || !mGain) return;
    const beat = 0.5;
    if (mNext < ctx.currentTime) mNext = ctx.currentTime + 0.05; // onglet en arrière-plan : on ne rattrape pas les notes manquées
    while (mNext < ctx.currentTime + 0.6) {
      const t = mNext, bar = Math.floor(mStep / 16), pos = mStep % 16;
      if (pos === 0) DRONES[bar % 4].forEach(f => { mnote(f, t, 0.05, beat * 16 + 0.5, 'triangle', 1.2); mnote(f * 1.003, t, 0.03, beat * 16 + 0.5, 'sine', 1.5); });
      if (Math.random() < 0.38) mnote(HARP[Math.floor(Math.random() * HARP.length)], t, 0.045, 2.2, 'triangle');
      if (Math.random() < 0.12) { const f = 250 + Math.random() * 400; const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 2.2, t + 0.06); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); o.connect(g); g.connect(mGain); o.start(t); o.stop(t + 0.1); }
      mNext += beat; mStep++;
    }
  }
  function startMusic() {
    if (!ctx || mGain) return;
    mGain = ctx.createGain(); mGain.gain.value = 0.0001; mGain.connect(master);
    mGain.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 2);
    mNext = ctx.currentTime + 0.1; mStep = 0;
    mTimer = setInterval(musicTick, 200);
  }
  function stopMusic() {
    if (!mGain) return;
    const g = mGain; mGain = null; clearInterval(mTimer);
    try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8); } catch (e) {}
    setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 1000);
  }

  const api = {
    get muted() { return muted; },
    get music() { return musicOn; },
    play(name, vol, delay) {
      if (muted || !SOUNDS[name]) return;
      if (!init()) return;
      try { SOUNDS[name](ctx.currentTime + 0.01 + (delay || 0), vol === undefined ? 1 : vol); } catch (e) {}
    },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch (e) {}
      if (init()) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
      return muted;
    },
    toggleMusic() {
      musicOn = !musicOn;
      try { localStorage.setItem(MKEY, musicOn ? 'on' : 'off'); } catch (e) {}
      if (init()) { if (musicOn) startMusic(); else stopMusic(); }
      return musicOn;
    }
  };
  root.ChaudronSound = api;
})(window);
