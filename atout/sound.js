/* Atout : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de café des années 50 : cartes battues et distribuées, carte claquée sur le tapis,
   coupe frappée du poing, pli ramassé, verres qui trinquent, brouhaha du comptoir,
   et une petite valse musette originale à l'accordéon en option.
   window.AtoutSound.play(nom, volume, délai, arg) ; .muted ; .toggle() ; .music ; .toggleMusic() */
(function (root) {
  'use strict';
  let ctx = null, dry = null, wet = null, noiseBuf = null;

  function out(node, rev) {
    node.connect(dry);
    if (rev && wet) { const s = ctx.createGain(); s.gain.value = rev; node.connect(s); s.connect(wet); }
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
    if (!noiseBuf) return;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type || 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0 || 2000, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // Une carte : petit claquement sec sur le feutre.
  const flick = (t, vol) => { noise(t, 0.05, vol, 'highpass', 2500, 5000, 0.7); noise(t, 0.08, vol * 0.6, 'lowpass', 900, 300, 1); };
  const slap = (t, vol) => { noise(t, 0.07, vol, 'bandpass', 1600, 700, 0.9, 0.08); tone(160, t, vol * 0.5, 0.08, 'sine', { to: 80 }); };
  const knock = (t, vol) => { tone(120, t, vol, 0.12, 'sine', { to: 60 }); noise(t, 0.05, vol * 0.6, 'lowpass', 700, 200, 1, 0.1); };
  // Verres qui trinquent.
  const clink = (t, vol) => { [2637, 3520, 4186].forEach((f, i) => tone(f * (1 + Math.random() * 0.01), t + i * 0.004, vol / (i + 1), 0.7, 'sine', { rev: 0.3 })); };
  const murmur = (t, vol, dur) => { noise(t, dur, vol, 'bandpass', 500, 700, 0.7, 0.5); noise(t + 0.15, dur * 0.8, vol * 0.6, 'bandpass', 1100, 900, 0.9, 0.5); };
  // Anche d'accordéon : deux voix légèrement désaccordées (le « musette »).
  const reed = (f, t, vol, dur, dest) => {
    [1, 1.006, 0.995].forEach((k, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
      o.type = i === 2 ? 'square' : 'sawtooth'; o.frequency.value = f * k;
      fl.type = 'lowpass'; fl.frequency.value = 2200;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (i === 2 ? 0.4 : 0.7), t + 0.03);
      g.gain.setValueAtTime(vol * (i === 2 ? 0.4 : 0.7), t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(fl); fl.connect(g);
      if (dest) g.connect(dest); else out(g, 0.25);
      if (wet) { const s = ctx.createGain(); s.gain.value = 0.15; g.connect(s); s.connect(wet); }
      o.start(t); o.stop(t + dur + 0.05);
    });
  };

  const F = { G3: 196, A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880 };

  const SOUNDS = {
    pick: (t, v) => flick(t, 0.06 * v),
    card: (t, v) => slap(t, 0.16 * v),
    cut: (t, v) => { knock(t, 0.2 * v); slap(t + 0.02, 0.18 * v); },
    shuffle: (t, v) => { for (let i = 0; i < 14; i++) flick(t + i * 0.035 + Math.random() * 0.01, (0.03 + Math.random() * 0.02) * v); noise(t + 0.55, 0.12, 0.08 * v, 'bandpass', 1200, 800, 1); },
    deal: (t, v) => { for (let i = 0; i < 8; i++) flick(t + i * 0.09, 0.05 * v); },
    sweep: (t, v) => noise(t, 0.28, 0.06 * v, 'bandpass', 900, 2600, 0.8),
    trick: (t, v) => { noise(t, 0.12, 0.04 * v, 'bandpass', 1400, 900, 1); },
    der: (t, v) => { noise(t, 0.12, 0.04 * v, 'bandpass', 1400, 900, 1); clink(t + 0.1, 0.03 * v); },
    take: (t, v) => { knock(t, 0.18 * v); knock(t + 0.14, 0.14 * v); },
    pass: (t, v) => noise(t, 0.2, 0.03 * v, 'lowpass', 1200, 500, 0.7),
    // arg : vrai pour « rebelote ».
    belote: (t, v, re) => { clink(t, 0.04 * v); if (re) clink(t + 0.18, 0.04 * v); murmur(t, 0.03 * v, 0.9); },
    made: (t, v) => { clink(t, 0.05 * v); clink(t + 0.12, 0.04 * v); murmur(t, 0.05 * v, 1.4); },
    down: (t, v) => { murmur(t, 0.07 * v, 1.2); [F.E4, F.C4].forEach((f, i) => tone(f, t + i * 0.22, 0.04 * v, 0.4, 'triangle', { rev: 0.3 })); },
    tally: (t, v) => { for (let i = 0; i < 4; i++) noise(t + i * 0.12, 0.06, 0.03 * v, 'highpass', 3000, 2000, 2); },
    turn: (t, v) => tone(F.E5, t, 0.03 * v, 0.25, 'sine', { rev: 0.3 }),
    err: (t, v) => tone(150, t, 0.08 * v, 0.18, 'square', { cut: 700 }),
    win: (t, v) => {
      const m = [[F.C5, 0.18], [F.E5, 0.18], [F.G5, 0.18], [F.C5 * 2, 0.5], [F.A5, 0.18], [F.C5 * 2, 0.8]];
      let tt = t;
      m.forEach(([f, d]) => { reed(f, tt, 0.03 * v, d + 0.2); tt += d + 0.02; });
      reed(F.C4, t, 0.02 * v, 2); clink(tt, 0.05 * v); murmur(t, 0.06 * v, 2.4);
    },
    lose: (t, v) => { [F.E4, F.D4, F.C4, F.A3].forEach((f, i) => reed(f, t + i * 0.28, 0.025 * v, 0.5)); }
  };

  /* ===== Musique (désactivée par défaut) : petite valse musette originale =====
     Do majeur à trois temps : basse au premier temps, accord aux deux autres, mélodie à l'accordéon. */
  let mGain = null, mStep = 0;
  const BARS = [[F.C4 / 2, [F.E4, F.G4, F.C5]], [F.G3 / 2, [F.D4, F.G4, F.B4]], [F.G3 / 2, [F.D4, F.F4, F.B4]], [F.C4 / 2, [F.E4, F.G4, F.C5]],
    [F.F4 / 4, [F.F4, F.A4, F.C5]], [F.C4 / 2, [F.E4, F.G4, F.C5]], [F.G3 / 2, [F.D4, F.G4, F.B4]], [F.C4 / 2, [F.E4, F.G4, F.C5]]];
  // Mélodie : 6 croches par mesure (0 : silence).
  const MEL = ['E5', 'D5', 'E5', 'G5', 'E5', 'C5', 'D5', 0, 'B4', 'D5', 'G5', 'F5', 'F5', 'E5', 'D5', 'F5', 'B4', 'D5', 'E5', 0, 'G4', 'C5', 'E5', 0,
    'A4', 'C5', 'F5', 'A5', 'F5', 'C5', 'G5', 'E5', 'C5', 'E5', 'G5', 0, 'D5', 'F5', 'B4', 'D5', 'G5', 'F5', 'E5', 0, 'C5', 0, 0, 0];
  function bass(f, t, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g); g.connect(mGain); o.start(t); o.stop(t + 0.5);
  }
  const music = {
    volume: 0.7, fadeIn: 2, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const e8 = 0.2;
      const pos = mStep % 6, bar = Math.floor(mStep / 6) % BARS.length;
      const [b, ch] = BARS[bar];
      if (pos === 0) bass(b, t, 0.07);
      if (pos === 2 || pos === 4) ch.forEach(f => reed(f, t, 0.006, e8 * 1.4, mGain));
      const n = MEL[(mStep % MEL.length)];
      if (n && Math.floor(mStep / MEL.length) % 2 === 0) reed(F[n], t, 0.012, e8 * 1.6, mGain);
      mStep++;
      return e8;
    }
  };

  root.AtoutSound = root.TableeAudio.create({
    key: 'atout', volume: 0.5,
    reverb: { seconds: 0.9, decay: 4, wet: 0.18 },  // petite salle de café
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'card',
    sounds: SOUNDS, music
  }).api;
})(window);
