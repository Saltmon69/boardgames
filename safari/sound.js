/* Safari : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de la savane au couchant : dé qui roule dans une calebasse, sabots sur la terre sèche,
   djembé, kalimba, shaker, chants d'oiseaux, barrissement d'éléphant, et un air de kalimba en option.
   window.SafariSound.play(nom, volume, délai, arg) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib; lg.gain.value = f * (o.depth || 0.02); l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dec + 0.3); }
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
  // Djembé : basse (doum), tonique (claqué au bord).
  const bass = (t, vol) => tone(80, t, vol, 0.3, 'sine', { to: 50, rev: 0.25 });
  const slap = (t, vol) => { tone(330, t, vol * 0.5, 0.08, 'triangle', { to: 220, rev: 0.2 }); noise(t, 0.05, vol * 0.6, 'bandpass', 1800, 900, 2, 0.2); };
  // Kalimba : lame pincée, brillante et courte.
  const kal = (f, t, vol, dur) => { tone(f, t, vol, dur || 0.7, 'sine', { rev: 0.5 }); tone(f * 5.4, t, vol * 0.12, 0.08, 'sine', { rev: 0.3 }); };
  const shaker = (t, vol, dur) => noise(t, dur || 0.08, vol, 'highpass', 5000, 8000, 0.8, 0.15);
  // Sabot sur la terre sèche.
  const hoof = (t, vol) => { tone(120, t, vol * 0.6, 0.05, 'triangle', { to: 70, rev: 0.1 }); noise(t, 0.035, vol, 'bandpass', 900, 500, 1.5, 0.1); };
  // Oiseau : petites glissades aiguës.
  const bird = (t, vol, n) => { for (let i = 0; i < (n || 3); i++) { const f = 2600 + Math.random() * 1400; tone(f, t + i * 0.11, vol, 0.08, 'sine', { to: f * 1.35, glide: 0.07, rev: 0.6 }); } };
  // Barrissement : trompe qui monte et grince.
  const trumpet = (t, vol) => {
    tone(260, t, vol, 0.7, 'sawtooth', { a: 0.06, to: 520, glide: 0.35, vib: 18, depth: 0.03, cut: 1800, q: 4, rev: 0.6 });
    tone(390, t + 0.02, vol * 0.5, 0.6, 'square', { a: 0.06, to: 760, glide: 0.35, cut: 2400, rev: 0.5 });
  };
  // Dé qui roule dans une calebasse.
  const rattle = (t, vol) => { for (let i = 0; i < 7; i++) { const tt = t + i * 0.06 + Math.random() * 0.02; noise(tt, 0.03, vol * (1 - i * 0.1), 'bandpass', 1500 + Math.random() * 1500, 900, 3, 0.15); } tone(180, t + 0.48, vol * 0.5, 0.08, 'triangle', { rev: 0.2 }); };

  // Gamme pentatonique majeure de do (kalimba)
  const NT = { C3: 130.81, G3: 196, A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, G4: 392, A4: 440, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, C6: 1046.5 };

  const SOUNDS = {
    tick: (t, v) => kal(NT.E5, t, 0.03 * v, 0.25),
    pick: (t, v) => { kal(NT.G5, t, 0.04 * v, 0.3); shaker(t, 0.03 * v); },
    roll: (t, v) => rattle(t, 0.12 * v),
    six: (t, v) => { [NT.C5, NT.E5, NT.G5].forEach((f, i) => kal(f, t + i * 0.07, 0.05 * v, 0.6)); shaker(t, 0.05 * v, 0.2); },
    // Un pas par case : arg = nombre de pas.
    step: (t, v) => hoof(t, 0.12 * v),
    out: (t, v) => { bass(t, 0.22 * v); slap(t + 0.12, 0.12 * v); bird(t + 0.2, 0.025 * v, 2); },
    land: (t, v) => { bass(t, 0.12 * v); shaker(t, 0.04 * v, 0.12); },
    cap: (t, v) => { trumpet(t, 0.07 * v); bass(t, 0.25 * v); bass(t + 0.18, 0.2 * v); },
    captured: (t, v) => { [NT.E4, NT.D4, NT.C4].forEach((f, i) => kal(f, t + i * 0.12, 0.05 * v, 0.4)); },
    climb: (t, v) => { kal(NT.A4, t, 0.05 * v, 0.4); kal(NT.C5, t + 0.08, 0.05 * v, 0.5); },
    home: (t, v) => { [NT.C5, NT.D5, NT.E5, NT.G5, NT.A5, NT.C6].forEach((f, i) => kal(f, t + i * 0.07, 0.06 * v, 0.9)); bird(t + 0.3, 0.03 * v, 4); },
    nomove: (t, v) => { slap(t, 0.08 * v); kal(NT.D4, t + 0.1, 0.04 * v, 0.4); },
    turn: (t, v) => { kal(NT.G4, t, 0.05 * v, 0.3); kal(NT.C5, t + 0.12, 0.05 * v, 0.5); },
    win: (t, v) => {
      trumpet(t, 0.06 * v);
      const mel = [[NT.C5, 0.15], [NT.E5, 0.15], [NT.G5, 0.3], [NT.E5, 0.15], [NT.G5, 0.15], [NT.C6, 0.8]];
      let tt = t + 0.35;
      mel.forEach(([f, d]) => { kal(f, tt, 0.07 * v, d + 0.4); tt += d + 0.02; });
      for (let i = 0; i < 12; i++) ((i % 4 === 0) ? bass : slap)(t + 0.35 + i * 0.15, (i % 4 === 0 ? 0.22 : 0.1) * v);
      bird(tt, 0.04 * v, 5);
    },
    lose: (t, v) => { [NT.G4, NT.E4, NT.D4, NT.C4].forEach((f, i) => kal(f, t + i * 0.28, 0.05 * v, 0.6)); bass(t + 1.2, 0.15 * v); },
    err: (t, v) => tone(170, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 })
  };

  /* ===== Musique (désactivée par défaut) =====
     Air original de kalimba en boucle, sur un rythme de djembé et de shaker à 12 pulsations. */
  let mGain = null, mStep = 0;
  const PAT = ['C5', 0, 'E5', 'G5', 0, 'E5', 'A5', 0, 'G5', 'E5', 0, 'D5',
               'C5', 0, 'E5', 'G5', 0, 'A5', 'G5', 0, 'E5', 'D5', 0, 'C5',
               'A4', 0, 'C5', 'E5', 0, 'C5', 'D5', 0, 'E5', 'G5', 0, 'E5',
               'C5', 0, 'D5', 'E5', 0, 'G4', 'A4', 0, 'C5', 0, 0, 0];
  const BASS = ['C3', 'C3', 'A3', 'G3'];
  function mk(f, t, vol, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(mGain);
    if (wet) { const s = ctx.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(wet); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  function mhit(t, kind, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = kind === 'sh' ? 'highpass' : 'lowpass'; f.frequency.value = kind === 'sh' ? 6000 : 260;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'sh' ? 0.05 : 0.22));
    s.connect(f); f.connect(g); g.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.25);
  }
  const music = {
    volume: 0.8, fadeIn: 2.5, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const e = 0.17;
      const pos = mStep % 12, bar = Math.floor(mStep / 12);
      if (pos === 0 || pos === 7) mhit(t, 'dm', 0.1);
      if (pos % 3 === 2) mhit(t, 'sh', 0.02);
      if (pos === 0) mk(NT[BASS[bar % 4]], t, 0.07, 1.6);
      const n = PAT[mStep % PAT.length];
      if (n && Math.floor(bar / 8) % 3 !== 2) mk(NT[n], t, 0.045, 0.6);
      mStep++;
      return e;
    }
  };

  root.SafariSound = root.TableeAudio.create({
    key: 'safari', volume: 0.5,
    reverb: { seconds: 1.6, decay: 3.5, wet: 0.22 },   // plein air, un peu d'écho
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
