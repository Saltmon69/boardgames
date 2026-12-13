/* Sénat : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de curie romaine : tablettes posées sur le marbre, rumeur de l'assemblée, cornu
   (trompe de bronze), lyre, coup de dague du sicaire, et un air de lyre et de tambourin en option.
   window.SenatSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5; lg.gain.value = f * 0.01; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dec + 0.2); }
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
  // Carte qui glisse, tablette posée sur le marbre.
  const swish = (t, vol) => noise(t, 0.15, vol, 'bandpass', 2200, 5500, 0.8, 0.2);
  const tap = (t, vol) => { noise(t, 0.05, vol, 'bandpass', 1800, 900, 3, 0.4); tone(180, t, vol * 0.5, 0.08, 'triangle', { rev: 0.4 }); };
  // Cornu : trompe de bronze, dents de scie filtrées.
  const horn = (f, t, vol, dur) => { tone(f, t, vol, dur, 'sawtooth', { a: 0.05, cut: 1500, vib: true, rev: 0.8 }); tone(f / 2, t, vol * 0.4, dur, 'sawtooth', { a: 0.06, cut: 700, rev: 0.6 }); };
  // Lyre : cordes pincées.
  const lyre = (f, t, vol, dur) => { tone(f, t, vol, dur || 0.9, 'triangle', { cut: 2600, rev: 0.7 }); tone(f * 2, t, vol * 0.25, (dur || 0.9) * 0.6, 'sine', { rev: 0.7 }); };
  const drum = (t, vol) => { tone(110, t, vol, 0.25, 'sine', { to: 50, rev: 0.5 }); noise(t, 0.1, vol * 0.4, 'lowpass', 1100, 300, 1, 0.3); };
  // Rumeur de l'assemblée : bruit filtré qui monte puis retombe.
  const murmur = (t, vol, dur) => { noise(t, dur || 1, vol, 'bandpass', 400, 700, 0.6, 0.8); noise(t + 0.1, (dur || 1) * 0.9, vol * 0.7, 'bandpass', 650, 450, 0.7, 0.8); };

  // Mode phrygien de mi (couleur antique)
  const NT = { E2: 82.41, B2: 123.47, E3: 164.81, F3: 174.61, G3: 196, A3: 220, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25 };

  const SOUNDS = {
    tick: (t, v) => swish(t, 0.05 * v),
    draw: (t, v) => { swish(t, 0.12 * v); swish(t + 0.08, 0.1 * v); swish(t + 0.16, 0.08 * v); },
    card: (t, v) => { swish(t, 0.12 * v); tap(t + 0.1, 0.18 * v); },
    // Au Sénat : faveur (accord de lyre qui monte) ou disgrâce (accord sombre qui descend).
    up: (t, v) => { tap(t, 0.2 * v); [NT.E4, NT.G4, NT.B4].forEach((f, i) => lyre(f, t + 0.08 + i * 0.07, 0.05 * v)); murmur(t + 0.1, 0.05 * v, 0.7); },
    dn: (t, v) => { tap(t, 0.2 * v); [NT.B3, NT.F3, NT.E3].forEach((f, i) => lyre(f, t + 0.08 + i * 0.09, 0.05 * v)); noise(t + 0.15, 0.6, 0.06 * v, 'bandpass', 500, 250, 0.8, 0.8); },
    dom: (t, v) => { swish(t, 0.12 * v); tap(t + 0.1, 0.2 * v); lyre(NT.A4, t + 0.12, 0.04 * v, 0.5); },
    // Espion : pas furtifs.
    spy: (t, v) => { swish(t, 0.08 * v); [NT.E4, NT.F4, NT.E4].forEach((f, i) => tone(f, t + 0.1 + i * 0.12, 0.04 * v, 0.12, 'triangle', { cut: 1200, rev: 0.5 })); },
    // Sicaire : dague tirée puis coup.
    stab: (t, v) => { noise(t, 0.25, 0.12 * v, 'highpass', 3000, 9000, 1, 0.4); tone(1800, t, 0.05 * v, 0.25, 'sine', { to: 2600, rev: 0.4 }); drum(t + 0.28, 0.35 * v); noise(t + 0.28, 0.2, 0.2 * v, 'lowpass', 1500, 200, 1, 0.5); },
    // Prétorien : le sicaire échoue (bouclier).
    shield: (t, v) => { tone(420, t, 0.15 * v, 0.4, 'square', { cut: 1800, rev: 0.6 }); tone(630, t, 0.08 * v, 0.3, 'square', { cut: 2200, rev: 0.6 }); },
    turn: (t, v) => { horn(NT.E4, t, 0.05 * v, 0.18); horn(NT.B4, t + 0.2, 0.05 * v, 0.5); },
    alarm: (t, v) => { drum(t, 0.25 * v); horn(NT.E3, t + 0.05, 0.06 * v, 0.5); },
    reveal: (t, v) => { murmur(t, 0.1 * v, 1.4); for (let i = 0; i < 6; i++) tap(t + i * 0.08, 0.12 * v); },
    count: (t, v) => tap(t, 0.12 * v),
    win: (t, v) => {
      const fan = [[NT.E4, 0.16], [NT.E4, 0.16], [NT.B4, 0.5], [NT.A4, 0.16], [NT.B4, 0.16], [NT.E5, 0.9]];
      let tt = t;
      fan.forEach(([f, d]) => { horn(f, tt, 0.07 * v, d); tt += d + 0.03; });
      for (let i = 0; i < 6; i++) drum(t + i * 0.22, 0.2 * v);
      murmur(tt - 0.4, 0.14 * v, 2.2);
      [NT.E4, NT.G4, NT.B4, NT.E5].forEach((f, i) => lyre(f, tt + i * 0.08, 0.06 * v, 1.6));
    },
    lose: (t, v) => { [NT.B4, NT.A4, NT.G4, NT.F4, NT.E4].forEach((f, i) => horn(f, t + i * 0.28, 0.045 * v, 0.4)); lyre(NT.E3, t + 1.5, 0.06 * v, 2.2); },
    err: (t, v) => tone(170, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 })
  };

  /* ===== Musique (désactivée par défaut) =====
     Air original en mi phrygien, à 4 temps : bourdon grave, lyre et tambourin. */
  let mGain = null, mStep = 0;
  const MEL = [
    ['E4', 2], ['F4', 1], ['G4', 1], ['A4', 2], ['G4', 2], ['F4', 2], ['E4', 2], [0, 2], ['B3', 2],
    ['E4', 2], ['G4', 1], ['A4', 1], ['B4', 3], ['C5', 1], ['B4', 2], ['A4', 2], ['G4', 4],
    ['A4', 2], ['G4', 1], ['F4', 1], ['E4', 2], ['D4', 2], ['E4', 2], ['F4', 1], ['E4', 1], ['E4', 4]
  ];
  let melI = 0, melT = 0;
  function pluck(f, t, vol, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(3000, t); fl.frequency.exponentialRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    const s = ctx.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(wet);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function drone(t, dur) {
    [NT.E2, NT.B2].forEach(f => {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 420;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.012, t + 0.4);
      g.gain.setValueAtTime(0.012, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2);
      o.connect(fl); fl.connect(g); g.connect(mGain); o.start(t); o.stop(t + dur + 0.3);
    });
  }
  function hit(t, hi, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = hi ? 'highpass' : 'lowpass'; f.frequency.value = hi ? 6500 : 380;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (hi ? 0.1 : 0.16));
    s.connect(f); f.connect(g); g.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.2);
  }
  const music = {
    volume: 0.8, fadeIn: 2.5, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; melI = 0; melT = 0; },
    note(t) {
      const e8 = 0.24;
      const pos = mStep % 8, bar = Math.floor(mStep / 8);
      if (pos === 0 || pos === 3 || pos === 6) hit(t, false, pos ? 0.05 : 0.08);
      if (pos === 2 || pos === 5 || pos === 7) hit(t, true, 0.02);
      if (pos === 0) { pluck(bar % 4 === 3 ? NT.D4 / 2 : NT.E3, t, 0.08, 1.1); drone(t, e8 * 8); }
      if (Math.floor(bar / 8) % 3 !== 2) {
        if (melT <= 0) {
          const [n, d] = MEL[melI % MEL.length];
          if (n) pluck(NT[n], t, 0.055, e8 * d * 1.5);
          melT = d; melI++;
        }
        melT--;
      } else { melI = 0; melT = 0; }
      mStep++;
      return e8;
    }
  };

  root.SenatSound = root.TableeAudio.create({
    key: 'senat', volume: 0.5,
    reverb: { seconds: 2.6, decay: 3, wet: 0.32 },  // curie de marbre
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
