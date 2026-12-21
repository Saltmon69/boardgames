/* Vapeur : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance d'atelier et de gare en 1850 : dés de laiton sur la table, marteau sur l'enclume,
   jet de vapeur, sifflet de locomotive, cloche de quai, tiroir-caisse, et un air de piano
   de music-hall en option.
   window.VapeurSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib; lg.gain.value = f * 0.01; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + dec + 0.3); }
    env(g, t, o.a || 0.005, vol, dec);
    let last = osc;
    if (o.cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.cut; fl.Q.value = o.q || 1; osc.connect(fl); last = fl; }
    last.connect(g); out(g, o.rev);
    osc.start(t); osc.stop(t + (o.a || 0.005) + dec + 0.05);
  }
  function noise(t, dur, vol, type, f0, f1, q, rev, a) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, a || Math.min(0.01, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + (a || 0) + 0.05);
  }
  // Dé de laiton qui roule et cogne.
  const clack = (t, vol) => { noise(t, 0.035, vol, 'bandpass', 3200, 2200, 4, 0.2); tone(900 + Math.random() * 400, t, vol * 0.25, 0.04, 'square', { cut: 3000, rev: 0.1 }); };
  // Marteau sur l'enclume : choc et tintement métallique.
  const anvil = (t, vol) => { noise(t, 0.05, vol, 'bandpass', 1800, 900, 1.5, 0.3); [1250, 1890, 2710].forEach((f, i) => tone(f, t, vol * (0.3 - i * 0.07), 0.5, 'sine', { rev: 0.5 })); };
  const thud = (t, vol) => tone(120, t, vol, 0.18, 'triangle', { to: 70, rev: 0.2 });
  // Jet de vapeur.
  const steam = (t, vol, dur) => noise(t, dur || 0.6, vol, 'highpass', 2500, 5000, 0.6, 0.3, 0.04);
  // Sifflet de locomotive : accord de trois tuyaux, légèrement désaccordés.
  const whistle = (t, vol, dur) => { [523.25, 659.25, 783.99].forEach(f => tone(f, t, vol * 0.33, dur || 0.9, 'sawtooth', { a: 0.06, cut: 1800, vib: 6, rev: 0.6 })); steam(t, vol * 0.4, (dur || 0.9) * 0.9); };
  // Cloche de quai.
  const bell = (f, t, vol) => { tone(f, t, vol, 1.4, 'sine', { rev: 0.8 }); tone(f * 2.76, t, vol * 0.25, 0.6, 'sine', { rev: 0.8 }); tone(f * 5.4, t, vol * 0.1, 0.25, 'sine', { rev: 0.6 }); };
  // Tiroir-caisse : clochette et pièces.
  const till = (t, vol) => { bell(2093, t, vol * 0.5); for (let i = 0; i < 4; i++) tone(3000 + Math.random() * 1500, t + 0.08 + i * 0.04, vol * 0.15, 0.08, 'triangle', { rev: 0.3 }); };
  // Carte qui glisse sur le feutre.
  const card = (t, vol) => noise(t, 0.12, vol, 'bandpass', 1800, 4000, 0.8, 0.2);
  // Piano (notes courtes).
  const piano = (f, t, vol, dur) => { tone(f, t, vol, dur || 0.6, 'triangle', { cut: 2600, rev: 0.4 }); tone(f * 2, t, vol * 0.18, (dur || 0.6) * 0.5, 'sine', { rev: 0.4 }); };

  const NT = { C3: 130.81, G3: 196, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99 };

  const SOUNDS = {
    tick: (t, v) => clack(t, 0.05 * v),
    pick: (t, v) => { clack(t, 0.06 * v); piano(NT.G5, t, 0.02 * v, 0.2); },
    dice: (t, v) => { for (let i = 0; i < 7; i++) clack(t + i * 0.06 + Math.random() * 0.03, (0.14 - i * 0.012) * v); thud(t + 0.45, 0.1 * v); },
    road: (t, v) => { anvil(t, 0.08 * v); anvil(t + 0.16, 0.06 * v); },
    settle: (t, v) => { thud(t, 0.2 * v); anvil(t + 0.05, 0.1 * v); bell(NT.E5, t + 0.2, 0.04 * v); },
    city: (t, v) => { thud(t, 0.25 * v); anvil(t + 0.08, 0.12 * v); steam(t + 0.25, 0.07 * v, 0.8); bell(NT.C5, t + 0.3, 0.05 * v); bell(NT.G5, t + 0.45, 0.04 * v); },
    prod: (t, v) => { card(t, 0.05 * v); piano(NT.E5, t, 0.02 * v, 0.25); },
    card: (t, v) => card(t, 0.08 * v),
    buy: (t, v) => { card(t, 0.08 * v); card(t + 0.1, 0.06 * v); piano(NT.C5, t + 0.1, 0.03 * v); piano(NT.E5, t + 0.18, 0.03 * v); },
    dev: (t, v) => { card(t, 0.08 * v); [NT.C5, NT.E5, NT.G5].forEach((f, i) => piano(f, t + 0.08 + i * 0.07, 0.035 * v, 0.5)); },
    trade: (t, v) => till(t, 0.12 * v),
    robber: (t, v) => { steam(t, 0.1 * v, 0.9); [NT.E4, NT.D4, NT.C4].forEach((f, i) => piano(f / 2, t + i * 0.16, 0.05 * v, 0.5)); },
    steal: (t, v) => { card(t, 0.08 * v); piano(NT.C4, t, 0.04 * v, 0.3); piano(NT.F4 * 0.95, t + 0.12, 0.04 * v, 0.4); },
    seven: (t, v) => { whistle(t, 0.05 * v, 0.35); whistle(t + 0.45, 0.05 * v, 0.35); },
    title: (t, v) => { whistle(t, 0.07 * v, 1.1); bell(NT.C5, t + 0.2, 0.05 * v); },
    turn: (t, v) => { bell(NT.G4, t, 0.06 * v); bell(NT.C5, t + 0.22, 0.06 * v); },
    win: (t, v) => {
      whistle(t, 0.08 * v, 1.4);
      const mel = [[NT.C5, 0.15], [NT.E5, 0.15], [NT.G5, 0.3], [NT.E5, 0.15], [NT.G5, 0.6]];
      let tt = t + 1.2;
      mel.forEach(([f, d]) => { piano(f, tt, 0.06 * v, d * 2); piano(f / 2, tt, 0.03 * v, d * 2); tt += d + 0.02; });
      [NT.C4, NT.E4, NT.G4, NT.C5].forEach((f, i) => bell(f, tt + i * 0.1, 0.05 * v));
    },
    lose: (t, v) => { [NT.G4, NT.F4, NT.E4, NT.D4, NT.C4].forEach((f, i) => piano(f, t + i * 0.25, 0.04 * v, 0.5)); steam(t + 1.2, 0.05 * v, 1.2); },
    err: (t, v) => tone(170, t, 0.12 * v, 0.15, 'square', { cut: 800, rev: 0 })
  };

  /* ===== Musique (désactivée par défaut) =====
     Air original de piano de music-hall, à deux temps : basse et accord en alternance
     (« oum-pa »), mélodie sautillante. */
  let mGain = null, mStep = 0;
  const CH = [['C3', ['E4', 'G4', 'C5']], ['G3', ['D4', 'G4', 'B4']], ['C3', ['E4', 'G4', 'C5']], ['G3', ['D4', 'F4', 'B4']]];
  const MEL = ['E5', 0, 'G5', 'E5', 'D5', 0, 'C5', 0, 'D5', 'E5', 'D5', 'B4', 'G4', 0, 0, 0,
    'C5', 0, 'E5', 'C5', 'A4', 0, 'C5', 'E5', 'D5', 0, 'B4', 'D5', 'C5', 0, 0, 0];
  function key(f, t, vol, dur) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = f;
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(2400, t); fl.frequency.exponentialRampToValueAtTime(500, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    const s = ctx.createGain(); s.gain.value = 0.4; g.connect(s); s.connect(wet);
    o.start(t); o.stop(t + dur + 0.05);
  }
  const music = {
    volume: 0.7, fadeIn: 2, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const e8 = 0.2;
      const bar = Math.floor(mStep / 4) % CH.length, pos = mStep % 4;
      const [bass, chord] = CH[bar];
      if (pos === 0 || pos === 2) key(NT[bass] * (pos === 2 ? 1.5 : 1), t, 0.07, 0.3);
      else chord.forEach(n => key(NT[n] / 2, t, 0.025, 0.18));
      // Mélodie une partie sur deux.
      if (Math.floor(mStep / 32) % 2 === 0) { const n = MEL[mStep % MEL.length]; if (n) key(NT[n], t, 0.045, 0.35); }
      mStep++;
      return e8;
    }
  };

  root.VapeurSound = root.TableeAudio.create({
    key: 'vapeur', volume: 0.5,
    reverb: { seconds: 1.4, decay: 3.5, wet: 0.22 },   // hall de gare
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
