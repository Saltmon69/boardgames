/* Odyssée : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance d'atelier d'artiste : roue en bois qui cliquette, pas feutrés du pion, papier des cartes,
   piano, boîte à musique, pinceau, et une petite valse au piano en option.
   window.OdysseeSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
  // Piano : fondamentale et harmoniques qui s'éteignent vite.
  const piano = (f, t, vol, dur) => {
    dur = dur || 1.2;
    tone(f, t, vol, dur, 'triangle', { cut: 2600, rev: 0.5 });
    tone(f * 2, t, vol * 0.3, dur * 0.5, 'sine', { rev: 0.5 });
    tone(f * 3, t, vol * 0.1, dur * 0.3, 'sine', { rev: 0.4 });
  };
  // Boîte à musique : notes aiguës, claires.
  const box = (f, t, vol) => { tone(f * 2, t, vol, 0.9, 'sine', { rev: 0.7 }); tone(f * 6.1, t, vol * 0.15, 0.3, 'sine', { rev: 0.6 }); };
  const click = (t, vol) => { noise(t, 0.025, vol, 'bandpass', 3200, 1800, 3, 0.15); tone(900, t, vol * 0.4, 0.03, 'square', { cut: 2000, rev: 0 }); };
  const paper = (t, vol, dur) => noise(t, dur || 0.18, vol, 'highpass', 2500, 7000, 0.7, 0.2);
  const brush = (t, vol, dur) => noise(t, dur || 0.4, vol, 'bandpass', 700, 2200, 0.8, 0.3);
  const thump = (t, vol) => { tone(180, t, vol, 0.09, 'sine', { to: 90, rev: 0.2 }); noise(t, 0.04, vol * 0.4, 'lowpass', 1200, 400, 1, 0.1); };

  const NT = { C3: 130.81, G3: 196, A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880 };
  const arp = (notes, t, vol, gap, fn) => notes.forEach((n, k) => (fn || piano)(NT[n], t + k * gap, vol));

  const SOUNDS = {
    tick: (t, v) => click(t, 0.08 * v),
    pick: (t, v) => click(t, 0.1 * v),
    // La roue : un élan, puis des clics qui ralentissent (dur = durée en secondes, passée en argument).
    spin: (t, v, dur) => {
      dur = dur || 1.7;
      brush(t, 0.06 * v, 0.35);
      let tt = t, k = 0;
      while (tt < t + dur && k < 40) { click(tt, (0.07 - k * 0.0012) * v); const x = (tt - t) / dur; tt += 0.035 + 0.22 * x * x; k++; }
      thump(t + dur, 0.12 * v);
    },
    hop: (t, v) => thump(t, 0.09 * v),
    pay: (t, v) => { box(NT.E5, t, 0.05 * v); box(NT.G5, t + 0.07, 0.05 * v); click(t, 0.05 * v); },
    card: (t, v) => { paper(t, 0.07 * v, 0.16); paper(t + 0.12, 0.05 * v, 0.12); },
    fame: (t, v) => arp(['C5', 'E5', 'G5', 'C5'], t, 0.05 * v, 0.07, box),
    joy: (t, v) => { piano(NT.C4, t, 0.06 * v, 1.4); piano(NT.E4, t + 0.02, 0.05 * v, 1.4); piano(NT.G4, t + 0.04, 0.05 * v, 1.4); },
    loss: (t, v) => { piano(NT.A3, t, 0.07 * v, 1); piano(NT.C3, t + 0.15, 0.06 * v, 1.2); brush(t, 0.04 * v, 0.5); },
    love: (t, v) => { arp(['G4', 'C5', 'E5', 'G5', 'E5', 'C5'], t, 0.05 * v, 0.11, box); },
    baby: (t, v) => arp(['C5', 'D5', 'E5', 'G5', 'E5'], t, 0.045 * v, 0.16, box),
    choose: (t, v) => { click(t, 0.08 * v); piano(NT.G4, t + 0.03, 0.04 * v, 0.5); },
    turn: (t, v) => { piano(NT.G4, t, 0.06 * v, 0.6); piano(NT.C5, t + 0.12, 0.06 * v, 0.9); },
    loan: (t, v) => { piano(NT.F4, t, 0.05 * v, 0.6); piano(NT.D4, t + 0.12, 0.05 * v, 0.8); },
    win: (t, v) => {
      const m = [['C4', 0.18], ['E4', 0.18], ['G4', 0.18], ['C5', 0.5], ['A4', 0.18], ['C5', 0.18], ['E5', 0.9]];
      let tt = t;
      m.forEach(([n, d]) => { piano(NT[n], tt, 0.08 * v, d + 0.8); tt += d; });
      [NT.C3, NT.G3].forEach(f => piano(f, t, 0.06 * v, 2.5));
      arp(['C5', 'E5', 'G5', 'A5'], tt - 0.2, 0.04 * v, 0.09, box);
    },
    lose: (t, v) => { ['E4', 'D4', 'C4', 'A3'].forEach((n, i) => piano(NT[n], t + i * 0.3, 0.06 * v, 1)); },
    err: (t, v) => tone(160, t, 0.1 * v, 0.15, 'square', { cut: 800, rev: 0 })
  };

  /* ===== Musique (désactivée par défaut) : petite valse originale au piano, à trois temps ===== */
  let mGain = null, mStep = 0;
  // Une mesure : basse, puis deux accords ; la mélodie a une note (ou un silence) par temps.
  const BARS = [
    ['C3', ['E4', 'G4'], ['E5', 'G5', 'E5']], ['G3', ['D4', 'G4'], ['D5', 0, 'B4']], ['A3', ['C4', 'E4'], ['C5', 'E5', 'A5']], ['G3', ['D4', 'B4'], ['G5', 0, 0]],
    ['C3', ['E4', 'G4'], ['E5', 'F5', 'G5']], ['A3', ['C4', 'E4'], ['A5', 'G5', 'E5']], ['G3', ['D4', 'G4'], ['D5', 'E5', 'D5']], ['C3', ['E4', 'G4'], ['C5', 0, 0]]
  ];
  function mnote(f, t, vol, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(2400, t); fl.frequency.exponentialRampToValueAtTime(500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    if (wet) { const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(wet); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  const music = {
    volume: 0.8, fadeIn: 2.5, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const beat = 0.36, b = Math.floor(mStep / 3), pos = mStep % 3, bar = BARS[b % BARS.length];
      const melody = Math.floor(b / BARS.length) % 3 !== 2;   // un tour sur trois : accompagnement seul
      if (pos === 0) mnote(NT[bar[0]], t, 0.07, beat * 2.6);
      else bar[1].forEach(n => mnote(NT[n], t, 0.03, beat * 0.9));
      const m = bar[2][pos];
      if (melody && m) mnote(NT[m], t, 0.045, beat * 1.6);
      mStep++;
      return beat;
    }
  };

  root.OdysseeSound = root.TableeAudio.create({
    key: 'odyssee', volume: 0.5,
    reverb: { seconds: 1.6, decay: 3, wet: 0.22 },  // un grand atelier sous verrière
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
