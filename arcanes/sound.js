/* Arcanes : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de tour de mage : pages qui tournent, cristaux des autels (plus aigus à chaque carte
   montée), malédictions sourdes, éclair du « Contresort ! », et une musique de harpe et de
   nappes en option.
   window.ArcanesSound.play(nom, volume, délai, arg) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib; lg.gain.value = f * 0.01; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dec + 0.3); }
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
    env(g, t, Math.min(0.02, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // Page qui glisse.
  const swish = (t, vol) => noise(t, 0.15, vol, 'bandpass', 2200, 5200, 0.9, 0.25);
  // Cristal : partiels inharmoniques qui tintent longtemps.
  const crystal = (f, t, vol, dec) => [[1, 1], [2.32, 0.45], [4.25, 0.22], [6.8, 0.1]].forEach(([m, a]) => tone(f * m, t, vol * a, (dec || 1.2) / Math.sqrt(m), 'sine', { rev: 1 }));
  // Gamme mineure harmonique de ré : couleur « mystique ».
  const SC = [146.83, 164.81, 174.61, 196, 220, 233.08, 277.18];
  const deg = n => SC[((n % 7) + 7) % 7] * Math.pow(2, Math.floor(n / 7));

  const SOUNDS = {
    tick: (t, v) => { swish(t, 0.04 * v); tone(1400, t, 0.025 * v, 0.06, 'sine', { rev: 0.3 }); },
    draw: (t, v) => { swish(t, 0.12 * v); tone(520, t + 0.05, 0.03 * v, 0.2, 'triangle', { to: 780, rev: 0.4 }); },
    card: (t, v) => { swish(t, 0.13 * v); tone(330, t + 0.09, 0.07 * v, 0.1, 'triangle', { rev: 0.2 }); },
    discard: (t, v) => { swish(t, 0.1 * v); noise(t + 0.06, 0.25, 0.05 * v, 'lowpass', 900, 200, 1, 0.3); },
    // Autel : un cristal, plus aigu à mesure que la pile monte (arg = rang 1..13).
    altar: (t, v, r) => { const n = 7 + ((r || 1) - 1); crystal(deg(n) * 2, t, 0.09 * v, 1.4); tone(deg(n), t, 0.04 * v, 0.6, 'triangle', { rev: 0.6 }); },
    // Un Archimage ferme un autel : accord qui monte et scintillement.
    king: (t, v) => { [0, 2, 4, 7, 9].forEach((d, k) => crystal(deg(14 + d), t + k * 0.07, 0.07 * v, 1.8)); noise(t, 1.2, 0.04 * v, 'highpass', 6000, 12000, 0.7, 1); },
    // Malédiction : souffle sombre qui descend, grondement.
    curse: (t, v) => {
      noise(t, 0.6, 0.12 * v, 'bandpass', 1600, 180, 2.5, 0.8);
      tone(110, t, 0.12 * v, 0.7, 'sawtooth', { to: 55, cut: 500, rev: 0.6 });
      tone(116, t + 0.02, 0.08 * v, 0.7, 'sawtooth', { to: 52, cut: 400, rev: 0.6 });
    },
    recycle: (t, v) => { for (let k = 0; k < 6; k++) swish(t + k * 0.05, 0.08 * v); tone(220, t + 0.1, 0.05 * v, 0.5, 'sine', { to: 440, rev: 0.7 }); },
    // « Contresort ! » : éclair, impact grave et carillon.
    call: (t, v) => {
      noise(t, 0.35, 0.3 * v, 'highpass', 8000, 1500, 0.8, 0.6);
      tone(80, t, 0.3 * v, 0.6, 'sine', { to: 38, rev: 0.4 });
      tone(1760, t + 0.03, 0.06 * v, 0.4, 'square', { to: 220, cut: 4000, rev: 0.7 });
      [0, 4, 7].forEach((d, k) => crystal(deg(14 + d), t + 0.2 + k * 0.05, 0.08 * v, 1.4));
    },
    // Fausse alerte : le sort fait long feu.
    false: (t, v) => { tone(440, t, 0.06 * v, 0.5, 'sawtooth', { to: 110, cut: 900, rev: 0.4 }); noise(t, 0.4, 0.05 * v, 'lowpass', 2000, 300, 1, 0.3); },
    turn: (t, v) => { crystal(deg(11), t, 0.05 * v, 0.9); crystal(deg(13), t + 0.12, 0.04 * v, 0.9); },
    err: (t, v) => { tone(180, t, 0.08 * v, 0.14, 'square', { cut: 700 }); tone(150, t + 0.1, 0.07 * v, 0.16, 'square', { cut: 600 }); },
    win: (t, v) => {
      [0, 2, 4, 7, 9, 11, 14].forEach((d, k) => crystal(deg(7 + d), t + k * 0.11, 0.08 * v, 1.6));
      [0, 4, 7].forEach(d => tone(deg(d), t + 0.8, 0.06 * v, 2.4, 'triangle', { a: 0.2, rev: 1 }));
      noise(t + 0.7, 1.8, 0.04 * v, 'highpass', 5000, 11000, 0.6, 1);
    },
    lose: (t, v) => { [7, 5, 4, 1, 0].forEach((d, k) => tone(deg(d), t + k * 0.22, 0.06 * v, 0.5, 'triangle', { rev: 0.8 })); }
  };

  /* ===== Musique : harpe sur une nappe, en ré mineur harmonique ===== */
  let mGain = null, mStep = 0;
  const harp = (f, t, vol, dec) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(f * 6, t); fl.frequency.exponentialRampToValueAtTime(f * 1.5, t + dec);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(fl); fl.connect(g); g.connect(mGain); if (wet) { const s = ctx.createGain(); s.gain.value = 0.8; g.connect(s); s.connect(wet); }
    o.start(t); o.stop(t + dec + 0.05);
  };
  const pad = (fs, t, dur) => fs.forEach(f => {
    [1, 1.004].forEach(det => {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.value = f * det;
      fl.type = 'lowpass'; fl.frequency.value = 700;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.006, t + dur * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.6);
      o.connect(fl); fl.connect(g); g.connect(mGain); o.start(t); o.stop(t + dur + 0.7);
    });
  });
  // Accords (degrés de la gamme) : i – VI – iv – V.
  const CHORDS = [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8]];
  const ARP = [0, 1, 2, 3, 2, 1, 2, 4];
  const music = {
    volume: 0.8, fadeIn: 3, lookahead: 0.7, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const e8 = 0.3;
      const pos = mStep % 8, bar = Math.floor(mStep / 8), ch = CHORDS[bar % 4];
      if (pos === 0) pad(ch.map(d => deg(d) / 2), t, e8 * 8);
      // Un passage de harpe sur deux mesures, puis une mesure de silence pour respirer.
      if (bar % 3 !== 2) {
        const a = ARP[pos], d = a < 3 ? ch[a] + 7 : ch[0] + 14;
        harp(deg(d), t, pos === 0 ? 0.05 : 0.035, 1.6);
      } else if (pos === 0) harp(deg(ch[0] + 21), t, 0.02, 2.4);
      mStep++;
      return e8;
    }
  };

  root.ArcanesSound = root.TableeAudio.create({
    key: 'arcanes', volume: 0.5,
    reverb: { seconds: 3, decay: 3.5, wet: 0.35 },  // haute tour de pierre
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
