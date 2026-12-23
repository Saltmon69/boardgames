/* Azulejo : sons synthétisés avec Web Audio (aucun fichier audio).
   Un patio andalou : guitare à cordes pincées, castagnettes, palmas, dé sur la faïence, eau de
   la fontaine, et un air de guitare en option.
   window.AzulejoSound.play(nom, volume, délai, arg) ; .muted ; .toggle() ; .music ; .toggleMusic() */
(function (root) {
  'use strict';
  let ctx = null, dry = null, wet = null, noiseBuf = null;

  function out(node, rev) {
    node.connect(dry);
    if (rev !== 0 && wet) { const s = ctx.createGain(); s.gain.value = rev === undefined ? 1 : rev; node.connect(s); s.connect(wet); }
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
    env(g, t, o.a || 0.004, vol, dec);
    let last = osc;
    if (o.cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.cut; osc.connect(fl); last = fl; }
    last.connect(g); out(g, o.rev);
    osc.start(t); osc.stop(t + (o.a || 0.004) + dec + 0.05);
  }
  function noise(t, dur, vol, type, f0, f1, q, rev) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, Math.min(0.006, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  // Corde pincée (Karplus-Strong) : une salve de bruit qui tourne dans une ligne à retard. Une note calculée une fois.
  const strings = {};
  function stringBuf(f) {
    const key = Math.round(f * 10);
    if (strings[key]) return strings[key];
    const sr = ctx.sampleRate, n = Math.floor(sr * 1.6), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
    const p = Math.max(2, Math.round(sr / f - 0.5)), ring = new Float32Array(p);
    let last = 0;
    for (let i = 0; i < p; i++) { last = 0.55 * last + 0.45 * (Math.random() * 2 - 1); ring[i] = last; }
    const damp = f > 500 ? 0.994 : 0.997;
    for (let i = 0, j = 0; i < n; i++) {
      const k = j + 1 === p ? 0 : j + 1, x = ring[j];
      d[i] = x * Math.min(1, (n - i) / (sr * 0.1));
      ring[j] = damp * 0.5 * (x + ring[k]);
      j = k;
    }
    return (strings[key] = b);
  }
  function pluckTo(dest, f, t, vol, dur, rev) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), len = Math.min(1.5, dur || 1);
    s.buffer = stringBuf(f);
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(g);
    if (dest) { g.connect(dest); if (wet) { const w = ctx.createGain(); w.gain.value = 0.35; g.connect(w); w.connect(wet); } }
    else out(g, rev === undefined ? 0.5 : rev);
    s.start(t); s.stop(t + len + 0.02);
  }
  const gtr = (f, t, vol, dur) => pluckTo(null, f, t, vol * 5, dur || 0.9);
  // Accord raclé, corde après corde (rasgueado).
  const strum = (fs, t, vol, gap) => fs.forEach((f, i) => gtr(f, t + i * (gap || 0.022), vol, 1.2));
  // Castagnette et palmas.
  const cast = (t, vol) => { tone(1500, t, vol * 0.5, 0.03, 'triangle', { to: 1100, rev: 0.3 }); noise(t, 0.025, vol, 'bandpass', 2600, 1900, 5, 0.3); };
  const palma = (t, vol) => { noise(t, 0.05, vol, 'bandpass', 1300, 900, 1.6, 0.5); noise(t + 0.008, 0.04, vol * 0.6, 'bandpass', 2100, 1500, 1.8, 0.4); };
  // Pion de céramique posé sur un carreau.
  const clink = (t, vol, f) => { tone(f || 1250, t, vol * 0.5, 0.07, 'sine', { rev: 0.3 }); noise(t, 0.018, vol, 'bandpass', 3200, 2400, 3, 0.2); };
  const drop = (t, vol) => { const f = 700 + Math.random() * 700; tone(f, t, vol, 0.09, 'sine', { to: f * 1.7, glide: 0.07, rev: 0.8 }); };
  const rattle = (t, vol) => { for (let i = 0; i < 8; i++) clink(t + i * 0.065 + Math.random() * 0.02, vol * (1 - i * 0.09), 900 + Math.random() * 900); };

  // Mode andalou de mi (phrygien, tierce majeure).
  const NT = { E2: 82.41, F2: 87.31, G2: 98, A2: 110, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196, Gs3: 207.65, A3: 220, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, Gs4: 415.3, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Gs5: 830.61, A5: 880 };
  const CH = {
    Am: ['A2', 'E3', 'A3', 'C4', 'E4'], G: ['G2', 'D3', 'G3', 'B3', 'G4'], F: ['F2', 'C3', 'F3', 'A3', 'C4', 'F4'], E: ['E2', 'B2', 'E3', 'Gs3', 'B3', 'E4']
  };
  const chord = c => CH[c].map(n => NT[n]);
  const run = (names, t, vol, gap, dur) => names.forEach((n, i) => gtr(NT[n], t + i * gap, vol, dur));

  const SOUNDS = {
    tick: (t, v) => cast(t, 0.05 * v),
    pick: (t, v) => { clink(t, 0.06 * v, 1500); gtr(NT.E5, t, 0.03 * v, 0.4); },
    roll: (t, v) => rattle(t, 0.1 * v),
    five: (t, v) => run(['E4', 'Gs4', 'B4'], t, 0.05 * v, 0.06, 0.6),
    six: (t, v) => { run(['A4', 'C5', 'E5'], t, 0.05 * v, 0.06, 0.7); cast(t + 0.2, 0.06 * v); cast(t + 0.28, 0.06 * v); },
    step: (t, v) => clink(t, 0.07 * v, 1150 + Math.random() * 200),
    out: (t, v) => { strum(chord('Am'), t, 0.035 * v); palma(t + 0.18, 0.12 * v); },
    land: (t, v) => { clink(t, 0.1 * v, 950); gtr(NT.A3, t, 0.03 * v, 0.4); },
    wall: (t, v) => { cast(t, 0.1 * v); cast(t + 0.09, 0.1 * v); gtr(NT.E3, t, 0.06 * v, 0.8); },
    cap: (t, v) => { strum(chord('E'), t, 0.06 * v, 0.012); palma(t, 0.2 * v); palma(t + 0.16, 0.16 * v); palma(t + 0.32, 0.2 * v); },
    captured: (t, v) => run(['F4', 'E4', 'D4', 'C4'], t, 0.045 * v, 0.1, 0.5),
    bonus: (t, v) => { run(['B4', 'C5', 'D5', 'E5'], t, 0.045 * v, 0.055, 0.6); for (let i = 0; i < 4; i++) cast(t + i * 0.055, 0.04 * v); },
    climb: (t, v) => { clink(t, 0.05 * v, 1500); drop(t, 0.03 * v); },
    home: (t, v) => { for (let i = 0; i < 9; i++) drop(t + i * 0.06, 0.05 * v); strum(chord('Am').map(f => f * 2), t + 0.1, 0.045 * v, 0.04); },
    three: (t, v) => { run(['A4', 'G4', 'F4', 'E4'], t, 0.055 * v, 0.13, 0.7); strum(chord('E'), t + 0.55, 0.05 * v, 0.03); },
    nomove: (t, v) => { cast(t, 0.05 * v); gtr(NT.F3, t + 0.08, 0.045 * v, 0.5); },
    turn: (t, v) => { gtr(NT.E4, t, 0.045 * v, 0.5); gtr(NT.A4, t + 0.1, 0.045 * v, 0.7); },
    win: (t, v) => {
      ['Am', 'G', 'F', 'E'].forEach((c, i) => strum(chord(c), t + i * 0.42, 0.05 * v, 0.018));
      for (let i = 0; i < 14; i++) if (i % 3 !== 1) palma(t + i * 0.14, 0.12 * v);
      run(['E5', 'F5', 'E5', 'D5', 'C5', 'B4', 'A4'], t + 1.75, 0.05 * v, 0.1, 0.7);
      strum(chord('Am'), t + 2.5, 0.06 * v, 0.02);
    },
    lose: (t, v) => { run(['C5', 'B4', 'A4', 'Gs4', 'F4', 'E4'], t, 0.045 * v, 0.2, 0.9); strum(chord('E'), t + 1.3, 0.04 * v, 0.05); },
    err: (t, v) => tone(170, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 })
  };

  /* ===== Musique (désactivée par défaut) =====
     Air original de guitare en boucle, à 12 temps, sur la cadence andalouse (la, sol, fa, mi). */
  let mGain = null, mStep = 0;
  const BARS = ['Am', 'G', 'F', 'E', 'Am', 'G', 'F', 'E'];
  // Arpège sous la mélodie : indice de la corde pincée à chaque pulsation.
  const ARP = [0, 2, 3, 4, 3, 2, 0, 2, 3, 4, 3, 2];
  const MEL = [
    ['E5', 0, 0, 'D5', 'C5', 0, 'B4', 0, 'A4', 0, 0, 0], ['B4', 0, 0, 'C5', 'D5', 0, 'B4', 0, 'G4', 0, 0, 0],
    ['A4', 0, 'B4', 'C5', 0, 0, 'A4', 0, 'F4', 0, 0, 0], ['Gs4', 0, 'F4', 'E4', 0, 0, 0, 0, 0, 0, 0, 0],
    ['A4', 'B4', 'C5', 'E5', 0, 0, 'D5', 0, 'C5', 0, 0, 0], ['D5', 0, 'C5', 'B4', 0, 0, 'G4', 0, 0, 0, 0, 0],
    ['C5', 0, 'B4', 'A4', 0, 0, 'F4', 0, 'A4', 0, 0, 0], ['Gs4', 0, 0, 'B4', 0, 0, 'E4', 0, 0, 0, 0, 0]
  ];
  function mpalma(t, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 1.6;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(f); f.connect(g); g.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.1);
  }
  const music = {
    volume: 0.8, fadeIn: 2.5, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const pos = mStep % 12, bar = Math.floor(mStep / 12), c = CH[BARS[bar % BARS.length]];
      pluckTo(mGain, NT[c[Math.min(ARP[pos], c.length - 1)]], t, pos === 0 ? 0.26 : 0.13, 1.1);
      const n = MEL[bar % MEL.length][pos];
      if (n && Math.floor(bar / 8) % 3 !== 2) pluckTo(mGain, NT[n], t, 0.24, 1.2);
      // Palmas douces sur les accents du compás.
      if (Math.floor(bar / 4) % 2 === 1 && (pos === 2 || pos === 5 || pos === 7 || pos === 9 || pos === 11)) mpalma(t, 0.03);
      mStep++;
      return 0.21;
    }
  };

  root.AzulejoSound = root.TableeAudio.create({
    key: 'azulejo', volume: 0.5,
    reverb: { seconds: 1.8, decay: 3, wet: 0.24 },   // cour carrelée
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
