/* Néocité : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance synthwave : bips carrés, arpèges en dents de scie, grésillements numériques.
   window.NeociteSound.play(nom, volume, délai) ; .muted ; .toggle() */
(function (root) {
  'use strict';
  const KEY = 'neocite.sound';
  let ctx = null, master = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === 'off'; } catch (e) {}

  function init() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.42;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  // Les navigateurs n'autorisent le son qu'après un geste de l'utilisateur.
  const unlock = () => { if (init() && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  ['pointerdown', 'keydown'].forEach(ev => root.addEventListener(ev, unlock, { capture: true, passive: true }));

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  // Note de synthé, avec un filtre passe-bas qui se referme (son « analogique »).
  function tone(f, t, vol, dec, type, o) {
    o = o || {};
    const osc = ctx.createOscillator(), g = ctx.createGain(), flt = ctx.createBiquadFilter();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dec);
    if (o.detune) osc.detune.value = o.detune;
    flt.type = 'lowpass'; flt.Q.value = o.q || 4;
    flt.frequency.setValueAtTime(o.cut || 4200, t);
    flt.frequency.exponentialRampToValueAtTime(o.cutEnd || 700, t + dec);
    env(g, t, o.a || 0.004, vol, dec);
    osc.connect(flt); flt.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + (o.a || 0.004) + dec + 0.05);
  }
  // Deux oscillateurs légèrement désaccordés : la nappe synthwave.
  const saw = (f, t, vol, dec, o) => { tone(f, t, vol * 0.6, dec, 'sawtooth', Object.assign({ detune: -9 }, o)); tone(f, t, vol * 0.6, dec, 'sawtooth', Object.assign({ detune: 9 }, o)); };
  function noise(t, dur, vol, type, f0, f1, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, Math.min(0.005, dur / 4), vol, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  const kick = (t, vol) => tone(150, t, vol, 0.28, 'sine', { to: 45, cut: 900, cutEnd: 200 });

  // La mineur : la, do, ré, mi, sol.
  const NT = { A2: 110, A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, G4: 392, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5 };

  const SOUNDS = {
    tick: (t, v) => tone(1800, t, 0.12 * v, 0.03, 'square', { cut: 6000, cutEnd: 3000 }),
    dice: (t, v) => { for (let i = 0; i < 7; i++) noise(t + i * 0.055 + Math.random() * 0.02, 0.035, (0.5 - i * 0.05) * v, 'bandpass', 2400 + Math.random() * 1600, 1500, 3); tone(NT.E5, t + 0.42, 0.12 * v, 0.08); },
    step: (t, v) => tone(NT.A4 * (1 + Math.random() * 0.02), t, 0.09 * v, 0.06, 'square', { cut: 3000, cutEnd: 900 }),
    salary: (t, v) => { [NT.A4, NT.C5, NT.E5, NT.A5].forEach((f, i) => tone(f, t + i * 0.06, 0.18 * v, 0.18, 'square')); },
    buy: (t, v) => { saw(NT.E5, t, 0.2 * v, 0.2); saw(NT.A5, t + 0.08, 0.22 * v, 0.35); noise(t + 0.08, 0.1, 0.15 * v, 'highpass', 6000, 9000); },
    pay: (t, v) => { tone(NT.E5, t, 0.16 * v, 0.12); tone(NT.C5, t + 0.09, 0.16 * v, 0.12); tone(NT.A4, t + 0.18, 0.16 * v, 0.22); },
    earn: (t, v) => { tone(NT.A5, t, 0.16 * v, 0.1); tone(NT.E6, t + 0.07, 0.14 * v, 0.2); },
    build: (t, v) => { tone(220, t, 0.25 * v, 0.35, 'sawtooth', { to: 1400, cut: 5000, cutEnd: 2000 }); noise(t + 0.3, 0.12, 0.2 * v, 'highpass', 4000, 8000); tone(NT.A5, t + 0.32, 0.15 * v, 0.3, 'triangle'); },
    tower: (t, v) => { [NT.A3, NT.E4, NT.A4, NT.C5, NT.E5, NT.A5].forEach((f, i) => saw(f, t + i * 0.07, 0.18 * v, 0.5)); kick(t, 0.5 * v); kick(t + 0.42, 0.5 * v); },
    sell: (t, v) => tone(1200, t, 0.2 * v, 0.3, 'sawtooth', { to: 200, cut: 3000, cutEnd: 400 }),
    glitch: (t, v) => {
      for (let i = 0; i < 9; i++) tone(200 + Math.random() * 2200, t + i * 0.035, 0.1 * v, 0.03, 'square', { cut: 8000, cutEnd: 3000 });
      noise(t, 0.3, 0.25 * v, 'bandpass', 1200, 6000, 6);
    },
    jail: (t, v) => { for (let i = 0; i < 3; i++) { tone(880, t + i * 0.26, 0.2 * v, 0.12, 'square'); tone(660, t + i * 0.26 + 0.13, 0.2 * v, 0.12, 'square'); } noise(t + 0.8, 0.25, 0.3 * v, 'lowpass', 900, 100); },
    free: (t, v) => { noise(t, 0.2, 0.2 * v, 'highpass', 3000, 9000); [NT.C5, NT.E5, NT.G5, NT.C6].forEach((f, i) => tone(f, t + i * 0.05, 0.14 * v, 0.2, 'triangle')); },
    mort: (t, v) => { tone(NT.D4, t, 0.18 * v, 0.25, 'triangle'); tone(NT.A3, t + 0.12, 0.18 * v, 0.35, 'triangle'); },
    trade: (t, v) => { [NT.E5, NT.G5, NT.E5, NT.A5].forEach((f, i) => tone(f, t + i * 0.09, 0.15 * v, 0.16, 'triangle')); },
    offer: (t, v) => { tone(NT.A5, t, 0.16 * v, 0.1, 'triangle'); tone(NT.A5, t + 0.16, 0.16 * v, 0.2, 'triangle'); },
    refuse: (t, v) => { tone(300, t, 0.18 * v, 0.18, 'square', { cut: 1500 }); tone(220, t + 0.14, 0.18 * v, 0.25, 'square', { cut: 1200 }); },
    turn: (t, v) => { saw(NT.A4, t, 0.16 * v, 0.25); saw(NT.E5, t + 0.1, 0.16 * v, 0.4); },
    bankrupt: (t, v) => { tone(880, t, 0.25 * v, 1.2, 'sawtooth', { to: 40, cut: 4000, cutEnd: 100 }); noise(t + 0.1, 1, 0.25 * v, 'lowpass', 2000, 60); },
    win: (t, v) => {
      const arp = [NT.A3, NT.C4, NT.E4, NT.A4, NT.C5, NT.E5, NT.A5, NT.C6];
      arp.forEach((f, i) => saw(f, t + i * 0.08, 0.16 * v, 0.3));
      [NT.A4, NT.C5, NT.E5, NT.A5].forEach(f => saw(f, t + 0.7, 0.13 * v, 1.6, { a: 0.05, cutEnd: 1200 }));
      [0, 0.35, 0.7, 1.05].forEach(d => kick(t + d, 0.5 * v));
    },
    coins: (t, v) => { for (let i = 0; i < 5; i++) { tone(2400 + i * 180, t + i * 0.06, 0.07 * v, 0.06, 'triangle', { cut: 9000, cutEnd: 5000 }); tone(3600 + i * 150, t + i * 0.06 + 0.02, 0.05 * v, 0.05, 'sine'); } },
    bigrent: (t, v) => { kick(t, 0.7 * v); saw(NT.A2, t, 0.25 * v, 0.6, { cutEnd: 200 }); tone(NT.E4, t + 0.1, 0.18 * v, 0.4, 'square', { to: NT.A3 }); },
    flip: (t, v) => { noise(t, 0.12, 0.3 * v, 'bandpass', 1500, 5000, 2); tone(NT.E5, t + 0.1, 0.1 * v, 0.1, 'triangle'); },
    whoosh: (t, v) => noise(t, 0.45, 0.35 * v, 'bandpass', 400, 4000, 1.5),
    monopoly: (t, v) => {
      [NT.A4, NT.C5, NT.E5, NT.A5].forEach((f, i) => saw(f, t + i * 0.09, 0.17 * v, 0.35));
      [NT.C5, NT.E5, NT.G5, NT.C6].forEach(f => saw(f, t + 0.42, 0.13 * v, 1.1, { a: 0.03, cutEnd: 1500 }));
      kick(t, 0.5 * v); kick(t + 0.42, 0.6 * v); noise(t + 0.42, 0.6, 0.2 * v, 'highpass', 5000, 9000);
    },
    lose: (t, v) => { [NT.E5, NT.D5, NT.C5, NT.A4].forEach((f, i) => saw(f, t + i * 0.18, 0.15 * v, 0.4)); saw(NT.A2, t + 0.72, 0.2 * v, 1.2); }
  };

  /* ===== Musique d'ambiance synthwave, générée en direct (désactivée par défaut) =====
     La mineur → fa → do → sol, basse en croches, nappe douce, charleston léger. */
  const MKEY = 'neocite.music';
  let musicOn = false, mGain = null, mTimer = null, mNext = 0, mStep = 0;
  try { musicOn = localStorage.getItem(MKEY) === 'on'; } catch (e) {}
  const CHORDS = [[110, 220, 261.63, 329.63], [87.31, 174.61, 220, 261.63], [130.81, 196, 261.63, 329.63], [98, 196, 246.94, 293.66]];
  const BPM = 92, S16 = 60 / BPM / 4;
  function mtone(f, t, vol, dec, type, cut) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cut || 900; fl.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(fl); fl.connect(g); g.connect(mGain); o.start(t); o.stop(t + dec + 0.05);
  }
  function musicTick() {
    if (!ctx || !musicOn || muted) return;
    if (mNext < ctx.currentTime) mNext = ctx.currentTime + 0.05; // onglet en arrière-plan : on ne rattrape pas les notes manquées
    while (mNext < ctx.currentTime + 0.25) {
      const bar = Math.floor(mStep / 16) % 4, s = mStep % 16, ch = CHORDS[bar], t = mNext;
      if (s % 2 === 0) mtone(ch[0] * (s % 4 === 2 ? 2 : 1), t, 0.22, S16 * 1.8, 'sawtooth', 600 + 300 * Math.sin(mStep / 10));
      if (s === 0) ch.slice(1).forEach(f => { mtone(f, t, 0.05, S16 * 15, 'sawtooth', 1100); mtone(f * 1.003, t, 0.05, S16 * 15, 'sawtooth', 1100); });
      if (s % 4 === 2) { const n = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(); n.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); n.connect(f); f.connect(g); g.connect(mGain); n.start(t, Math.random() * 0.5); n.stop(t + 0.06); }
      if (s === 0 || s === 8) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2); g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g); g.connect(mGain); o.start(t); o.stop(t + 0.3); }
      if ([3, 6, 11, 14].includes(s) && Math.random() < 0.5) mtone(ch[2 + (s % 2)] * 2, t, 0.04, S16 * 3, 'square', 2200);
      mNext += S16; mStep++;
    }
  }
  function musicSync() {
    const want = musicOn && !muted;
    if (want) {
      if (!init()) return;
      if (!mGain) { mGain = ctx.createGain(); mGain.gain.value = 0.5; mGain.connect(master); }
      mGain.gain.setTargetAtTime(0.5, ctx.currentTime, 0.3);
      if (!mTimer) { mNext = ctx.currentTime + 0.1; mTimer = setInterval(musicTick, 100); }
    } else if (mTimer) {
      clearInterval(mTimer); mTimer = null;
      if (mGain) mGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
    }
  }
  ['pointerdown', 'keydown'].forEach(ev => root.addEventListener(ev, () => { if (musicOn && !mTimer) musicSync(); }, { passive: true }));

  const api = {
    get music() { return musicOn; },
    toggleMusic() { musicOn = !musicOn; try { localStorage.setItem(MKEY, musicOn ? 'on' : 'off'); } catch (e) {} musicSync(); return musicOn; },
    get muted() { return muted; },
    toggle() { muted = !muted; try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch (e) {} musicSync(); if (!muted) api.play('turn'); return muted; },
    play(name, vol, delay) {
      if (muted || !SOUNDS[name]) return;
      if (!init() || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      try { SOUNDS[name](ctx.currentTime + 0.01 + (delay || 0), vol === undefined ? 1 : vol); } catch (e) {}
    },
    names: Object.keys(SOUNDS)
  };
  root.NeociteSound = api;
})(window);
