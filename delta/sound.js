/* Delta : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance des bords du Nil : pierres posées sur la dalle, sable qui glisse, sistre (hochet de
   bronze), harpe, flûte de roseau, gong solaire, et un air de harpe et de darbouka en option.
   window.DeltaSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.5; lg.gain.value = f * 0.012; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dec + 0.2); }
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
  // Pierre posée sur la dalle : choc sourd et clic de calcaire.
  const stone = (t, vol) => { tone(140, t, vol * 0.6, 0.12, 'triangle', { to: 90, rev: 0.3 }); noise(t, 0.06, vol, 'bandpass', 2400, 1200, 2.5, 0.3); };
  // Sable qui glisse.
  const sand = (t, vol, dur) => noise(t, dur || 0.3, vol, 'highpass', 3000, 7000, 0.7, 0.2);
  // Sistre : petites cymbales qui cliquettent.
  const sistrum = (t, vol, n) => { for (let i = 0; i < (n || 6); i++) { const tt = t + i * 0.055; tone(3100 + Math.random() * 900, tt, vol * 0.5, 0.09, 'square', { cut: 7000, rev: 0.4 }); noise(tt, 0.05, vol * 0.6, 'highpass', 6000, 9000, 1, 0.3); } };
  // Harpe : cordes pincées.
  const harp = (f, t, vol, dur) => { tone(f, t, vol, dur || 1, 'triangle', { cut: 2800, rev: 0.7 }); tone(f * 2, t, vol * 0.2, (dur || 1) * 0.5, 'sine', { rev: 0.7 }); };
  // Flûte de roseau (ney) : souffle et note tenue.
  const ney = (f, t, vol, dur) => { tone(f, t, vol, dur, 'sine', { a: 0.08, vib: true, rev: 0.8 }); noise(t, dur * 0.8, vol * 0.25, 'bandpass', f * 2, f * 2.2, 4, 0.6); };
  const gong = (t, vol) => { [110, 163, 221, 297].forEach((f, i) => tone(f, t, vol * (1 - i * 0.2), 2.2, 'sine', { rev: 1 })); noise(t, 0.3, vol * 0.3, 'lowpass', 900, 200, 1, 1); };
  const doum = (t, vol) => { tone(95, t, vol, 0.28, 'sine', { to: 55, rev: 0.4 }); };
  const tek = (t, vol) => noise(t, 0.05, vol, 'highpass', 4000, 6000, 1, 0.3);

  // Gamme orientale (mi, fa, sol dièse, la, si, do, ré dièse)
  const NT = { E2: 82.41, B2: 123.47, E3: 164.81, F3: 174.61, G3s: 207.65, A3: 220, B3: 246.94, C4: 261.63, D4s: 311.13,
    E4: 329.63, F4: 349.23, G4s: 415.3, A4: 440, B4: 493.88, C5: 523.25, D5s: 622.25, E5: 659.25 };

  const SOUNDS = {
    tick: (t, v) => stone(t, 0.05 * v),
    pick: (t, v) => { stone(t, 0.08 * v); harp(NT.E5, t, 0.02 * v, 0.3); },
    rot: (t, v) => sand(t, 0.04 * v, 0.12),
    draw: (t, v) => { sand(t, 0.08 * v, 0.35); stone(t + 0.3, 0.12 * v); },
    place: (t, v) => { sand(t, 0.05 * v, 0.15); stone(t + 0.12, 0.26 * v); harp(NT.A4, t + 0.14, 0.03 * v, 0.6); },
    big: (t, v) => { stone(t, 0.26 * v); [NT.E4, NT.G4s, NT.B4].forEach((f, i) => harp(f, t + 0.08 + i * 0.07, 0.05 * v)); },
    pyr: (t, v) => { [NT.E4, NT.A4, NT.C5, NT.E5].forEach((f, i) => harp(f, t + i * 0.09, 0.06 * v, 1.2)); sistrum(t + 0.1, 0.04 * v, 5); },
    bridge: (t, v) => { ney(NT.B4, t, 0.05 * v, 0.35); ney(NT.E5, t + 0.3, 0.05 * v, 0.7); sistrum(t + 0.2, 0.035 * v, 4); },
    sun: (t, v) => { gong(t, 0.16 * v); [NT.E4, NT.G4s, NT.B4, NT.E5].forEach((f, i) => harp(f, t + 0.25 + i * 0.08, 0.06 * v, 1.6)); sistrum(t + 0.3, 0.05 * v, 10); },
    pass: (t, v) => { ney(NT.E4, t, 0.04 * v, 0.25); ney(NT.D4s, t + 0.22, 0.04 * v, 0.5); },
    turn: (t, v) => { ney(NT.B4, t, 0.045 * v, 0.2); ney(NT.E5, t + 0.2, 0.05 * v, 0.45); },
    round: (t, v) => { sistrum(t, 0.05 * v, 8); [NT.E4, NT.F4, NT.G4s, NT.A4, NT.B4].forEach((f, i) => harp(f, t + 0.1 + i * 0.1, 0.05 * v, 1)); },
    win: (t, v) => {
      gong(t, 0.14 * v);
      const mel = [[NT.E4, 0.18], [NT.G4s, 0.18], [NT.B4, 0.36], [NT.A4, 0.18], [NT.B4, 0.18], [NT.E5, 0.9]];
      let tt = t + 0.2;
      mel.forEach(([f, d]) => { ney(f, tt, 0.06 * v, d); tt += d + 0.02; });
      for (let i = 0; i < 8; i++) (i % 4 === 0 ? doum : tek)(t + 0.2 + i * 0.2, (i % 4 === 0 ? 0.25 : 0.06) * v);
      sistrum(tt - 0.3, 0.06 * v, 12);
      [NT.E4, NT.G4s, NT.B4, NT.E5].forEach((f, i) => harp(f, tt + i * 0.08, 0.06 * v, 1.6));
    },
    lose: (t, v) => { [NT.B4, NT.A4, NT.G4s, NT.F4, NT.E4].forEach((f, i) => ney(f, t + i * 0.3, 0.04 * v, 0.4)); sand(t + 1.5, 0.06 * v, 1.2); },
    err: (t, v) => tone(170, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 })
  };

  /* ===== Musique (désactivée par défaut) =====
     Air original en mode oriental, à 4 temps : bourdon grave, harpe, darbouka (doum-tek). */
  let mGain = null, mStep = 0, melI = 0, melT = 0;
  const MEL = [
    ['E4', 2], ['F4', 1], ['G4s', 1], ['A4', 2], ['G4s', 1], ['F4', 1], ['E4', 4],
    ['B4', 2], ['C5', 1], ['B4', 1], ['A4', 2], ['G4s', 2], ['A4', 2], ['B4', 2], ['E4', 4],
    ['E5', 2], ['D5s', 1], ['C5', 1], ['B4', 2], ['A4', 1], ['G4s', 1], ['F4', 2], ['G4s', 1], ['F4', 1], ['E4', 4], [0, 2]
  ];
  function pluck(f, t, vol, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    const s = ctx.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(wet);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function drone(t, dur) {
    [NT.E2, NT.B2].forEach(f => {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 380;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.011, t + 0.4);
      g.gain.setValueAtTime(0.011, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
      o.connect(fl); fl.connect(g); g.connect(mGain); o.start(t); o.stop(t + dur + 0.3);
    });
  }
  function hit(t, hi, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = hi ? 'highpass' : 'lowpass'; f.frequency.value = hi ? 5500 : 300;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (hi ? 0.08 : 0.2));
    s.connect(f); f.connect(g); g.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.25);
  }
  const music = {
    volume: 0.8, fadeIn: 2.5, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; melI = 0; melT = 0; },
    note(t) {
      const e8 = 0.22;
      const pos = mStep % 8, bar = Math.floor(mStep / 8);
      // Rythme maqsoum : doum tek - tek doum - tek -
      if (pos === 0 || pos === 4) hit(t, false, 0.09);
      if (pos === 1 || pos === 3 || pos === 6) hit(t, true, 0.025);
      if (pos === 0) { pluck(bar % 4 === 3 ? NT.B2 : NT.E3, t, 0.08, 1.1); drone(t, e8 * 8); }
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

  root.DeltaSound = root.TableeAudio.create({
    key: 'delta', volume: 0.5,
    reverb: { seconds: 2.2, decay: 3, wet: 0.3 },   // salle de temple
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
