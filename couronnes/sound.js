/* Couronnes : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de grande salle de château : cartes qui glissent, sceau de cire, écus, fanfares
   de trompettes, cloche, porte du siège, et un air de luth et de tambourin en option.
   window.CouronnesSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
(function (root) {
  'use strict';
  let ctx = null, dry = null, wet = null, noiseBuf = null;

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
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.008; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dec + 0.2); }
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
  // Carte qui glisse sur la table.
  const swish = (t, vol) => noise(t, 0.16, vol, 'bandpass', 2500, 6000, 0.8, 0.2);
  // Un écu : partiels métalliques.
  const coin = (t, vol, f) => {
    f = f || 2300 + Math.random() * 900;
    [[1, 1], [1.5, 0.6], [2.4, 0.35], [3.8, 0.18]].forEach(([m, a]) => tone(f * m, t, vol * a, 0.3 / m + 0.05, 'sine', { rev: 0.5 }));
  };
  // Trompette : dents de scie filtrées avec une attaque douce.
  const horn = (f, t, vol, dur) => { tone(f, t, vol, dur, 'sawtooth', { a: 0.04, cut: 1800, vib: true, rev: 0.7 }); tone(f * 2, t, vol * 0.25, dur * 0.8, 'square', { a: 0.05, cut: 2400, rev: 0.6 }); };
  const bell = (f, t, vol, dec) => { [[1, 1], [2.0, 0.5], [2.76, 0.3], [5.4, 0.12]].forEach(([m, a]) => tone(f * m, t, vol * a, dec / (m > 1 ? m * 0.5 : 1), 'sine', { rev: 0.9 })); };
  const drum = (t, vol) => { tone(120, t, vol, 0.25, 'sine', { to: 55, rev: 0.4 }); noise(t, 0.12, vol * 0.5, 'lowpass', 1200, 300, 1, 0.3); };

  // Mode dorien de ré (couleur médiévale)
  const NT = { D2: 73.42, A2: 110, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196, A3: 220, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, A5: 880 };

  const SOUNDS = {
    tick: (t, v) => swish(t, 0.05 * v),
    draw: (t, v) => { swish(t, 0.12 * v); swish(t + 0.09, 0.1 * v); },
    card: (t, v) => { swish(t, 0.14 * v); tone(240, t + 0.1, 0.08 * v, 0.08, 'triangle', { rev: 0.2 }); },
    prop: (t, v) => { swish(t, 0.12 * v); drum(t + 0.12, 0.14 * v); tone(NT.A4, t + 0.12, 0.05 * v, 0.3, 'triangle', { rev: 0.5 }); },
    bank: (t, v) => { swish(t, 0.1 * v); for (let i = 0; i < 3; i++) coin(t + 0.1 + i * 0.06, 0.05 * v); },
    coin: (t, v) => coin(t, 0.05 * v),
    pay: (t, v, n) => { n = Math.min(14, n || 4); for (let i = 0; i < n; i++) coin(t + i * 0.05 + Math.random() * 0.02, (0.04 + Math.random() * 0.03) * v); },
    // Domaine achevé : courte fanfare.
    domain: (t, v) => { [NT.D4, NT.A4, NT.D5].forEach((f, i) => horn(f, t + i * 0.12, 0.07 * v, i === 2 ? 0.7 : 0.16)); drum(t, 0.2 * v); drum(t + 0.36, 0.2 * v); },
    // Sceau de cire : action jouée.
    seal: (t, v) => { noise(t, 0.08, 0.25 * v, 'lowpass', 900, 200, 1, 0.3); tone(90, t, 0.25 * v, 0.2, 'sine', { to: 50, rev: 0.4 }); },
    // Veto royal : coup de sceptre et accord ferme.
    veto: (t, v) => { drum(t, 0.3 * v); [NT.D3, NT.A3, NT.D4, NT.F4].forEach(f => horn(f, t + 0.08, 0.05 * v, 0.6)); },
    // Intrigue : notes furtives.
    sneak: (t, v) => { [NT.E4, NT.D4, NT.B3, NT.A3].forEach((f, i) => tone(f, t + i * 0.09, 0.06 * v, 0.14, 'triangle', { cut: 1400, rev: 0.5 })); },
    // Mariage : cloches.
    wed: (t, v) => { bell(NT.A4, t, 0.06 * v, 1.2); bell(NT.D5, t + 0.2, 0.05 * v, 1.4); bell(NT.F4 * 2, t + 0.4, 0.04 * v, 1.5); },
    // Siège : bélier contre la porte.
    siege: (t, v) => { for (let i = 0; i < 3; i++) { tone(70, t + i * 0.32, 0.45 * v, 0.4, 'sine', { to: 38, rev: 0.7 }); noise(t + i * 0.32, 0.35, 0.3 * v, 'lowpass', 1500, 100, 0.8, 0.8); } horn(NT.D3, t + 1, 0.08 * v, 0.9); },
    // Impôt : le percepteur frappe la table.
    tax: (t, v) => { drum(t, 0.25 * v); tone(NT.D3, t, 0.08 * v, 0.4, 'sawtooth', { cut: 700, rev: 0.4 }); tone(NT.A2, t + 0.15, 0.08 * v, 0.5, 'sawtooth', { cut: 600, rev: 0.4 }); },
    build: (t, v) => { for (let i = 0; i < 4; i++) { noise(t + i * 0.1, 0.06, 0.2 * v, 'bandpass', 1800, 900, 2, 0.3); tone(320 - i * 20, t + i * 0.1, 0.1 * v, 0.08, 'triangle', { rev: 0.3 }); } },
    harvest: (t, v) => { swish(t, 0.1 * v); swish(t + 0.1, 0.1 * v); [NT.D5, NT.E5, NT.A5].forEach((f, i) => tone(f, t + 0.15 + i * 0.06, 0.04 * v, 0.3, 'sine', { rev: 0.6 })); },
    turn: (t, v) => { horn(NT.A4, t, 0.06 * v, 0.14); horn(NT.D5, t + 0.16, 0.06 * v, 0.45); },
    alarm: (t, v) => { bell(NT.D5, t, 0.07 * v, 0.6); bell(NT.D5, t + 0.22, 0.06 * v, 0.6); },
    lose1: (t, v) => tone(NT.A3, t, 0.08 * v, 0.4, 'sawtooth', { cut: 800, to: NT.F3, glide: 0.4, rev: 0.5 }),
    count: (t, v) => coin(t, 0.035 * v, 2500 + Math.random() * 1200),
    win: (t, v) => {
      const fan = [[NT.D4, 0.15], [NT.D4, 0.15], [NT.D4, 0.15], [NT.A4, 0.5], [NT.F4, 0.15], [NT.A4, 0.15], [NT.D5, 0.9]];
      let tt = t;
      fan.forEach(([f, d]) => { horn(f, tt, 0.08 * v, d); horn(f * 0.75, tt, 0.04 * v, d); tt += d + 0.03; });
      for (let i = 0; i < 6; i++) drum(t + i * 0.2, 0.18 * v);
      bell(NT.D5, tt, 0.07 * v, 2); bell(NT.A4, tt + 0.3, 0.06 * v, 2);
      for (let i = 0; i < 24; i++) coin(tt + i * 0.05 + Math.random() * 0.04, 0.04 * v);
    },
    lose: (t, v) => { [NT.A4, NT.F4, NT.E4, NT.D4].forEach((f, i) => horn(f, t + i * 0.3, 0.05 * v, 0.45)); bell(NT.D3 * 2, t + 1.3, 0.06 * v, 2.5); },
    err: (t, v) => tone(180, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 })
  };

  /* ===== Musique (désactivée par défaut) =====
     Estampie originale en ré dorien, à 6/8 : bourdon de vielle, luth et tambourin. */
  let mGain = null, mStep = 0;
  const MEL = [
    ['D4', 2], ['E4', 1], ['F4', 2], ['G4', 1], ['A4', 3], ['A4', 2], ['G4', 1],
    ['F4', 2], ['E4', 1], ['D4', 2], ['E4', 1], ['F4', 3], ['E4', 3],
    ['A4', 2], ['B4', 1], ['C5', 2], ['B4', 1], ['A4', 2], ['G4', 1], ['F4', 3],
    ['G4', 2], ['F4', 1], ['E4', 2], ['C4', 1], ['D4', 3], [0, 3]
  ];
  let melI = 0, melT = 0;
  function pluck(f, t, vol, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(wet);
    o.start(t); o.stop(t + dur + 0.05);
  }
  // Bourdon de vielle (ré-la) : une longue note par mesure, très discrète.
  function drone(t, dur) {
    [NT.D3, NT.A3].forEach(f => {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 500;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.012, t + 0.3);
      g.gain.setValueAtTime(0.012, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
      o.connect(fl); fl.connect(g); g.connect(mGain); o.start(t); o.stop(t + dur + 0.3);
    });
  }
  const music = {
    volume: 0.8, fadeIn: 2.5, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; melI = 0; melT = 0; },
    note(t) {
      const e8 = 0.22;
      const pos = mStep % 6, bar = Math.floor(mStep / 6);
      // Tambourin : un battement sur 1 et 4, grelots sur 3 et 6.
      if (pos === 0 || pos === 3) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gg = ctx.createGain(); s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = 400; gg.gain.setValueAtTime(pos ? 0.05 : 0.08, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.15); s.connect(f); f.connect(gg); gg.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.2); }
      if (pos === 2 || pos === 5) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gg = ctx.createGain(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; gg.gain.setValueAtTime(0.025, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); s.connect(f); f.connect(gg); gg.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.15); }
      // Luth : basse sur le premier temps, mélodie un passage sur deux.
      if (pos === 0) { pluck(bar % 4 === 2 ? NT.C3 : NT.D3, t, 0.08, 0.9); drone(t, e8 * 6); }
      if (Math.floor(bar / 8) % 3 !== 2) {
        if (melT <= 0) {
          const [n, d] = MEL[melI % MEL.length];
          if (n) pluck(NT[n], t, 0.06, e8 * d * 1.6);
          melT = d; melI++;
        }
        melT--;
      } else { melI = 0; melT = 0; }
      mStep++;
      return e8;
    }
  };

  root.CouronnesSound = root.TableeAudio.create({
    key: 'couronnes', volume: 0.5,
    reverb: { seconds: 2.2, decay: 3, wet: 0.3 },  // grande salle de pierre
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
