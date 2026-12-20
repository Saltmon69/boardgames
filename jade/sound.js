/* Jade : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de palais : tuiles de jade posées sur une table laquée, soie qui glisse, clochettes,
   gong, cithare (guzheng) pincée, tambour, et un air de cithare pentatonique en option.
   window.JadeSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
    env(g, t, o.a || 0.005, vol, dec);
    let last = osc;
    if (o.cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.cut; osc.connect(fl); last = fl; }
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
  // Tuile de jade posée sur la table : choc clair et sec.
  const clack = (t, vol) => { noise(t, 0.045, vol, 'bandpass', 2600, 1200, 2.5, 0.3); tone(240, t, vol * 0.5, 0.07, 'triangle', { to: 160, rev: 0.3 }); };
  // Soie qui glisse.
  const sand = (t, vol, dur) => noise(t, dur || 0.25, vol, 'highpass', 3000, 6000, 0.6, 0.2);
  // Clochettes de bronze (sons inharmoniques qui tintent longtemps).
  const sistrum = (t, vol) => { [1, 2.76, 5.4].forEach((r, i) => tone(1250 * r, t + i * 0.01, vol * 0.25 / (i + 1), 1.2, 'sine', { rev: 0.8 })); tone(1660, t + 0.09, vol * 0.18, 1, 'sine', { rev: 0.8 }); };
  // Gong : grave, battement lent.
  const gong = (t, vol) => { tone(98, t, vol, 2.6, 'sine', { rev: 0.9 }); tone(101.5, t, vol * 0.7, 2.4, 'sine', { rev: 0.9 }); tone(263, t, vol * 0.25, 1.4, 'triangle', { cut: 1200, rev: 0.9 }); noise(t, 0.5, vol * 0.2, 'bandpass', 500, 300, 1, 0.9); };
  // Cithare : corde pincée.
  const harp = (f, t, vol, dur) => { tone(f, t, vol, dur || 0.9, 'triangle', { cut: 3000, rev: 0.7 }); tone(f * 2, t, vol * 0.2, (dur || 0.9) * 0.5, 'sine', { rev: 0.7 }); };
  const drum = (t, vol) => { tone(120, t, vol, 0.22, 'sine', { to: 60, rev: 0.4 }); noise(t, 0.08, vol * 0.4, 'lowpass', 900, 300, 1, 0.3); };

  // Gamme pentatonique sur ré (ré mi fa# la si), avec des noms de notes courts.
  const NT = { D2: 73.42, A2: 110, D3: 146.83, E3: 164.81, Fs3: 185, A3: 220, B3: 246.94, D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440, B4: 493.88, D5: 587.33, E5: 659.25 };

  const SOUNDS = {
    tick: (t, v) => clack(t, 0.07 * v),
    pick: (t, v) => { clack(t, 0.09 * v); },
    place: (t, v) => { clack(t, 0.18 * v); clack(t + 0.06, 0.1 * v); },
    draw: (t, v) => { sand(t, 0.06 * v, 0.3); clack(t + 0.25, 0.12 * v); },
    play: (t, v) => { [0, 0.07, 0.14].forEach((d, i) => clack(t + d, (0.18 - i * 0.03) * v)); harp(NT.D4, t + 0.1, 0.05 * v, 0.6); },
    first: (t, v) => { gong(t, 0.12 * v); [NT.D4, NT.E4, NT.Fs4, NT.A4, NT.D5].forEach((f, i) => harp(f, t + 0.1 + i * 0.07, 0.06 * v, 1.1)); },
    joker: (t, v) => { noise(t, 0.4, 0.08 * v, 'bandpass', 300, 1400, 3, 0.6); gong(t + 0.05, 0.08 * v); },
    turn: (t, v) => { sistrum(t, 0.14 * v); harp(NT.A4, t + 0.12, 0.05 * v, 0.5); harp(NT.D5, t + 0.24, 0.05 * v, 0.7); },
    pass: (t, v) => sand(t, 0.05 * v, 0.4),
    undo: (t, v) => { sand(t, 0.05 * v, 0.2); clack(t + 0.15, 0.08 * v); },
    err: (t, v) => tone(150, t, 0.12 * v, 0.16, 'square', { cut: 700, rev: 0 }),
    win: (t, v) => {
      gong(t, 0.18 * v);
      const m = [[NT.D4, 0.15], [NT.E4, 0.15], [NT.A4, 0.15], [NT.D5, 0.5], [NT.B4, 0.15], [NT.D5, 0.9]];
      let tt = t;
      m.forEach(([f, d]) => { harp(f, tt, 0.08 * v, d + 0.6); tt += d + 0.03; });
      for (let i = 0; i < 8; i++) drum(t + i * 0.2, (i % 2 ? 0.12 : 0.22) * v);
      sistrum(tt - 0.3, 0.16 * v);
    },
    lose: (t, v) => { [NT.B4, NT.A4, NT.Fs4, NT.E4, NT.D4].forEach((f, i) => harp(f, t + i * 0.26, 0.06 * v, 0.8)); sand(t + 1.3, 0.06 * v, 1.2); }
  };

  /* ===== Musique (désactivée par défaut) : air original de cithare pentatonique, bourdon et tambour ===== */
  let mGain = null, mStep = 0, melI = 0, melT = 0;
  const MEL = [
    ['A4', 2], ['B4', 1], ['A4', 1], ['Fs4', 2], ['E4', 2], ['D4', 2], ['E4', 1], ['Fs4', 1], ['A4', 4],
    ['D5', 2], ['B4', 2], ['A4', 1], ['B4', 1], ['A4', 2], ['Fs4', 2], ['E4', 2], ['D4', 4], [0, 2],
    ['E4', 2], ['Fs4', 1], ['A4', 1], ['B4', 2], ['D5', 2], ['E5', 2], ['D5', 1], ['B4', 1], ['A4', 4], ['Fs4', 2], ['E4', 2], ['D4', 4]
  ];
  function pluck(f, t, vol, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    if (wet) { const s = ctx.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(wet); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  function drone(t, dur) {
    [NT.D2, NT.A2].forEach(f => {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 380;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.011, t + 0.4);
      g.gain.setValueAtTime(0.011, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
      o.connect(fl); fl.connect(g); g.connect(mGain); o.start(t); o.stop(t + dur + 0.3);
    });
  }
  function hit(t, hi, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = hi ? 'highpass' : 'lowpass'; f.frequency.value = hi ? 6000 : 360;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (hi ? 0.1 : 0.16));
    s.connect(f); f.connect(g); g.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.2);
  }
  const music = {
    volume: 0.8, fadeIn: 2.5, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; melI = 0; melT = 0; },
    note(t) {
      const e8 = 0.25;
      const pos = mStep % 8, bar = Math.floor(mStep / 8);
      if (pos === 0 || pos === 3 || pos === 4) hit(t, false, pos ? 0.05 : 0.08);
      if (pos === 2 || pos === 6) hit(t, true, 0.02);
      if (pos === 0) { pluck(NT.D3, t, 0.07, 1.1); drone(t, e8 * 8); }
      if (Math.floor(bar / 8) % 3 !== 2) {
        if (melT <= 0) {
          const [n, d] = MEL[melI % MEL.length];
          if (n) pluck(NT[n], t, 0.05, e8 * d * 1.5);
          melT = d; melI++;
        }
        melT--;
      } else { melI = 0; melT = 0; }
      mStep++;
      return e8;
    }
  };

  root.JadeSound = root.TableeAudio.create({
    key: 'jade', volume: 0.5,
    reverb: { seconds: 2.2, decay: 3, wet: 0.28 },  // grande salle du palais
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
