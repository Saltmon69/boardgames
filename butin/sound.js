/* Butin : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de taverne de port : gobelet de dés, dés qui roulent sur un tonneau, pièces d'or,
   cloche du navire, canon, et une chanson de marins en option.
   window.ButinSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
(function (root) {
  'use strict';
  const KEY = 'butin.sound', MKEY = 'butin.music';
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
    // Réverbération courte de cale en bois.
    const len = Math.floor(ctx.sampleRate * 1.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
    wet = ctx.createGain(); wet.gain.value = 0.25; wet.connect(conv); conv.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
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
  function noise(t, dur, vol, type, f0, f1, q, rev) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, Math.min(0.01, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // Choc d'un dé en os sur le bois : clic aigu + petit corps résonant.
  const knock = (t, vol) => {
    noise(t, 0.025, vol, 'bandpass', 2600 + Math.random() * 1800, 2000, 3, 0.3);
    tone(380 + Math.random() * 220, t, vol * 0.5, 0.06, 'triangle', { rev: 0.3 });
  };
  // Une pièce d'or : partiels métalliques.
  const coin = (t, vol, f) => {
    f = f || 2200 + Math.random() * 900;
    [[1, 1], [1.52, 0.6], [2.41, 0.4], [3.9, 0.2]].forEach(([m, a]) => tone(f * m, t, vol * a, 0.35 / m + 0.05, 'sine', { rev: 0.5 }));
  };
  // Cloche du navire.
  const bell = (f, t, vol, dec) => {
    [[1, 1], [2.0, 0.5], [2.92, 0.3], [4.1, 0.15]].forEach(([m, a]) => tone(f * m, t, vol * a, dec / (m > 1 ? m * 0.5 : 1), 'sine', { rev: 0.8 }));
  };

  // Ré mineur
  const NT = { D2: 73.42, A2: 110, D3: 146.83, F3: 174.61, A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, Bb4: 466.16, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, A5: 880 };

  const SOUNDS = {
    tick: (t, v) => knock(t, 0.12 * v),
    // Gobelet qu'on secoue : les dés cognent les parois.
    shake: (t, v) => {
      for (let i = 0; i < 14; i++) knock(t + i * 0.035 + Math.random() * 0.02, (0.08 + Math.random() * 0.08) * v);
      noise(t, 0.5, 0.08 * v, 'bandpass', 900, 1600, 1, 0.2);
    },
    // Dés jetés sur le tonneau : rebonds de plus en plus rapprochés et faibles.
    roll: (t, v, n) => {
      n = n || 5;
      for (let d = 0; d < n; d++) {
        let tt = t + Math.random() * 0.08, gap = 0.12 + Math.random() * 0.05, vol = 0.22;
        for (let b = 0; b < 5; b++) { knock(tt, vol * v); tt += gap; gap *= 0.6; vol *= 0.6; }
      }
      noise(t, 0.6, 0.06 * v, 'lowpass', 1400, 400, 1, 0.3);
    },
    hold: (t, v) => { knock(t, 0.2 * v); tone(880, t, 0.05 * v, 0.08, 'triangle', { rev: 0.2 }); },
    release: (t, v) => { knock(t, 0.16 * v); tone(620, t, 0.04 * v, 0.08, 'triangle', { rev: 0.2 }); },
    score: (t, v) => { for (let i = 0; i < 4; i++) coin(t + i * 0.06, 0.06 * v); noise(t, 0.2, 0.08 * v, 'highpass', 5000, 7000, 1, 0.3); },
    coin: (t, v) => coin(t, 0.05 * v),
    zero: (t, v) => { tone(NT.A3, t, 0.12 * v, 0.3, 'sawtooth', { cut: 900, rev: 0.4 }); tone(NT.F3 * 0.95, t + 0.25, 0.12 * v, 0.6, 'sawtooth', { cut: 700, to: NT.D3 * 0.9, glide: 0.6, rev: 0.5 }); },
    good: (t, v) => { coin(t, 0.07 * v, 2600); coin(t + 0.08, 0.07 * v, 3300); },
    combo: (t, v) => { [NT.D5, NT.F5, NT.A5].forEach((f, i) => tone(f, t + i * 0.07, 0.08 * v, 0.4, 'square', { cut: 2400, rev: 0.6 })); for (let i = 0; i < 6; i++) coin(t + 0.2 + i * 0.05, 0.05 * v); },
    bonus: (t, v) => {
      for (let i = 0; i < 22; i++) coin(t + i * 0.045 + Math.random() * 0.03, (0.04 + Math.random() * 0.04) * v);
      [NT.D4, NT.F4, NT.A4, NT.D5].forEach((f, i) => tone(f, t + i * 0.1, 0.09 * v, 0.5, 'sawtooth', { cut: 2000, rev: 0.6 }));
    },
    // Le Kraken surgit : grondement, coup de canon, trompe.
    kraken: (t, v) => {
      tone(55, t, 0.4 * v, 1.6, 'sawtooth', { cut: 220, to: 38, rev: 0.8 });
      noise(t, 1.4, 0.35 * v, 'lowpass', 600, 80, 1, 0.8);
      SOUNDS.cannon(t + 0.2, v);
      [NT.D3, NT.A3, NT.D4].forEach(f => tone(f, t + 0.5, 0.12 * v, 1.4, 'sawtooth', { a: 0.15, cut: 1200, rev: 1 }));
      for (let i = 0; i < 16; i++) coin(t + 0.9 + i * 0.05, 0.05 * v);
    },
    cannon: (t, v) => { tone(90, t, 0.5 * v, 0.6, 'sine', { to: 35, rev: 0.6 }); noise(t, 0.9, 0.45 * v, 'lowpass', 2500, 120, 0.8, 0.9); },
    turn: (t, v) => { bell(NT.A4, t, 0.09 * v, 1.2); bell(NT.A4, t + 0.35, 0.08 * v, 1.4); },
    count: (t, v) => coin(t, 0.035 * v, 2500 + Math.random() * 1200),
    win: (t, v) => {
      SOUNDS.cannon(t, 0.7 * v);
      const arp = [NT.D4, NT.F4, NT.A4, NT.D5, NT.A4, NT.D5, NT.F5, NT.A5];
      arp.forEach((f, i) => tone(f, t + 0.3 + i * 0.11, 0.08 * v, 0.5, 'square', { cut: 2600, rev: 0.6 }));
      [NT.D4, NT.F4, NT.A4].forEach(f => tone(f, t + 1.2, 0.07 * v, 1.8, 'sawtooth', { a: 0.1, cut: 1600, rev: 1 }));
      for (let i = 0; i < 30; i++) coin(t + 0.4 + i * 0.05 + Math.random() * 0.04, 0.045 * v);
    },
    lose: (t, v) => { [NT.A4, NT.F4, NT.E4, NT.D4].forEach((f, i) => tone(f, t + i * 0.24, 0.09 * v, 0.5, 'sawtooth', { cut: 1100, rev: 0.7 })); noise(t + 0.6, 1.6, 0.08 * v, 'lowpass', 800, 300, 1, 1); },
    err: (t, v) => tone(180, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 }),
    whoosh: (t, v) => noise(t, 0.45, 0.22 * v, 'bandpass', 400, 3000, 1.2, 0.4)
  };

  /* ===== Musique (désactivée par défaut) =====
     Chanson de marins en ré mineur, à trois temps : basse, accordéon, et les vagues. */
  let mGain = null, mTimer = null, mNext = 0, mStep = 0;
  // Mélodie : [note, durée en croches] ; 0 = silence. Air original.
  const MEL = [
    ['D4', 2], ['F4', 1], ['A4', 2], ['A4', 1], ['G4', 2], ['F4', 1], ['E4', 3],
    ['C4', 2], ['E4', 1], ['G4', 2], ['G4', 1], ['F4', 2], ['E4', 1], ['D4', 3],
    ['A4', 2], ['Bb4', 1], ['C5', 2], ['A4', 1], ['G4', 2], ['E4', 1], ['F4', 3],
    ['E4', 2], ['F4', 1], ['G4', 2], ['E4', 1], ['D4', 3], [0, 3]
  ];
  const CHORDS = [['D3', 'F3', 'A3'], ['D3', 'F3', 'A3'], ['C4', 'E4', 'G4'], ['A2', 'E4', 'A3'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['A2', 'E4', 'A3'], ['D3', 'F3', 'A3']];
  const BASS = ['D2', 'D2', 'C4', 'A2', 'F3', 'C4', 'A2', 'D2'];
  const NN = Object.assign({}, NT);
  function mnote(f, t, vol, dur, type, cut) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o2.type = type; o.frequency.value = f; o2.frequency.value = f * 1.006;
    fl.type = 'lowpass'; fl.frequency.value = cut || 1600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(mGain);
    const s = ctx.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(wet);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  let melI = 0, melT = 0;
  function musicTick() {
    if (!ctx || !mGain) return;
    const e8 = 0.24; // une croche
    if (mNext < ctx.currentTime) mNext = ctx.currentTime + 0.05; // onglet en arrière-plan : on ne rattrape pas les notes manquées
    while (mNext < ctx.currentTime + 0.6) {
      const t = mNext, bar = Math.floor(mStep / 6), pos = mStep % 6;
      const ci = bar % CHORDS.length;
      // Basse sur le premier temps, accords « oom-pa-pa » sur les temps 2 et 3.
      if (pos === 0) mnote(NN[BASS[ci]] / (NN[BASS[ci]] > 200 ? 2 : 1), t, 0.09, e8 * 1.8, 'triangle', 600);
      if (pos === 2 || pos === 4) CHORDS[ci].forEach(n => mnote(NN[n], t, 0.025, e8 * 0.9, 'sawtooth', 1300));
      // Mélodie (accordéon), une fois sur deux pour laisser respirer.
      if (Math.floor(bar / 8) % 2 === 0) {
        if (melT <= 0) {
          const [n, d] = MEL[melI % MEL.length];
          if (n) mnote(NN[n], t, 0.035, e8 * d * 0.95, 'sawtooth', 2200);
          melT = d; melI++;
        }
        melT--;
      } else { melI = 0; melT = 0; }
      // Vagues
      if (mStep % 24 === 0) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 500;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 2.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 5.5);
        s.connect(f); f.connect(g); g.connect(mGain); s.start(t); s.stop(t + 5.6);
      }
      mNext += e8; mStep++;
    }
  }
  function startMusic() {
    if (!ctx || mGain) return;
    mGain = ctx.createGain(); mGain.gain.value = 0.0001; mGain.connect(master);
    mGain.gain.exponentialRampToValueAtTime(0.8, ctx.currentTime + 2);
    mNext = ctx.currentTime + 0.1; mStep = 0; melI = 0; melT = 0;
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
    play(name, vol, delay, arg) {
      if (muted || !SOUNDS[name]) return;
      if (!init()) return;
      try { SOUNDS[name](ctx.currentTime + 0.01 + (delay || 0), vol === undefined ? 1 : vol, arg); } catch (e) {}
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
  root.ButinSound = api;
})(window);
