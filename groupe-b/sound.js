/* Groupe B : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de rallye des années 80 : moteur turbo qui monte dans les tours, pétarades,
   dérapages sur la terre, pneu qui éclate, klaxon, clé à chocs, foule au bord de la spéciale,
   feux du départ, et un air de synthé des années 80 en option.
   window.GroupeBSound.play(nom, volume, délai, arg) ; .muted ; .toggle() ; .music ; .toggleMusic() */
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
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, Math.min(0.01, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  // Carte posée sur le capot.
  const flick = (t, vol) => { noise(t, 0.05, vol, 'highpass', 2500, 5000, 0.8, 0.05); tone(180, t, vol * 0.4, 0.05, 'triangle', { to: 120 }); };
  // Moteur turbo : la note monte avec les tours, filtre qui s'ouvre, sifflement du turbo.
  function rev(t, vol, dur, hi) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(55, t); o.frequency.exponentialRampToValueAtTime(hi || 190, t + dur * 0.85);
    o2.frequency.setValueAtTime(27.5, t); o2.frequency.exponentialRampToValueAtTime((hi || 190) / 2, t + dur * 0.85);
    f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); o2.connect(f); f.connect(g); out(g, 0.1);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
    tone(1800, t + 0.1, vol * 0.08, dur * 0.8, 'sine', { to: 4200, glide: dur * 0.7, a: 0.15 });
  }
  // Pétarade de l'anti-lag : détonation sourde.
  const bang = (t, vol) => { noise(t, 0.09, vol, 'lowpass', 1800, 200, 1, 0.2); tone(70, t, vol * 0.8, 0.12, 'sine', { to: 40 }); };
  // Dérapage sur la terre.
  const skid = (t, vol, dur) => { noise(t, dur, vol, 'bandpass', 900, 2600, 3, 0.2); noise(t, dur, vol * 0.6, 'lowpass', 600, 250, 1, 0.1); };
  const thump = (t, vol) => { tone(90, t, vol, 0.3, 'sine', { to: 35 }); noise(t, 0.25, vol * 0.8, 'lowpass', 900, 120, 1, 0.3); };
  // Métal : clé, capot.
  const clank = (t, vol) => { [1, 2.7, 5.1].forEach((r, i) => tone(520 * r, t, vol * 0.3 / (i + 1), 0.35, 'triangle', { rev: 0.2 })); noise(t, 0.04, vol * 0.5, 'highpass', 3000, 6000, 1); };
  const horn = (t, vol, dur) => { [349, 440].forEach(f => tone(f, t, vol, dur || 0.35, 'square', { cut: 1400, a: 0.01 })); };
  const beep = (f, t, vol, dur) => tone(f, t, vol, dur, 'square', { cut: 2600, a: 0.004 });
  const crowd = (t, vol, dur) => { noise(t, dur, vol, 'bandpass', 700, 1300, 0.6, 0.6); noise(t + 0.1, dur * 0.8, vol * 0.5, 'bandpass', 1500, 2500, 0.8, 0.6); };
  const synth = (f, t, vol, dur) => { tone(f, t, vol, dur, 'sawtooth', { cut: 2400, rev: 0.35, a: 0.01 }); tone(f * 1.005, t, vol * 0.6, dur, 'sawtooth', { cut: 2000, rev: 0.35, a: 0.01 }); };

  const F = { A3: 220, C4: 261.63, D4: 293.66, E4: 329.63, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880 };

  const SOUNDS = {
    tick: (t, v) => flick(t, 0.05 * v),
    pick: (t, v) => flick(t, 0.08 * v),
    card: (t, v) => { flick(t, 0.12 * v); flick(t + 0.05, 0.07 * v); },
    draw: (t, v) => noise(t, 0.18, 0.05 * v, 'highpass', 2000, 5000, 0.6, 0.05),
    // arg : km de la carte. Plus l'étape est longue, plus le moteur tire.
    dist: (t, v, km) => {
      const k = Math.min(1, (km || 50) / 200);
      rev(t, 0.11 * v, 0.6 + k * 0.7, 150 + k * 140);
      bang(t + 0.65 + k * 0.7, 0.13 * v);
      if (k >= 0.5) bang(t + 0.8 + k * 0.7, 0.1 * v);
      noise(t + 0.1, 0.5, 0.03 * v, 'bandpass', 1500, 600, 1, 0.1);  // graviers
    },
    acc: (t, v) => { skid(t, 0.09 * v, 0.6); thump(t + 0.55, 0.22 * v); clank(t + 0.62, 0.08 * v); },
    gas: (t, v) => { [0, 0.18, 0.42, 0.75].forEach((d, i) => rev(t + d, (0.07 - i * 0.012) * v, 0.16, 90 - i * 12)); },
    flat: (t, v) => { noise(t, 0.07, 0.2 * v, 'bandpass', 2400, 800, 1, 0.2); for (let i = 0; i < 6; i++) thump(t + 0.12 + i * 0.09, 0.05 * v); },
    stop: (t, v) => { horn(t, 0.05 * v, 0.25); horn(t + 0.32, 0.05 * v, 0.45); },
    fog: (t, v) => { noise(t, 1.1, 0.05 * v, 'lowpass', 500, 200, 0.7, 0.5); tone(110, t, 0.03 * v, 1, 'sine', { a: 0.3, rev: 0.5 }); },
    rep: (t, v) => { noise(t, 0.25, 0.08 * v, 'bandpass', 1400, 1200, 4, 0.1); clank(t + 0.3, 0.1 * v); clank(t + 0.45, 0.07 * v); },
    fuel: (t, v) => { [0, 0.12, 0.24, 0.36].forEach(d => tone(320 + Math.random() * 80, t + d, 0.06 * v, 0.09, 'sine', { to: 180 })); },
    spare: (t, v) => { for (let i = 0; i < 4; i++) noise(t + i * 0.08, 0.06, 0.08 * v, 'bandpass', 1800, 1500, 5); clank(t + 0.36, 0.08 * v); },
    clear: (t, v) => { [F.C5, F.E5, F.G5].forEach((f, i) => tone(f, t + i * 0.06, 0.04 * v, 0.6, 'sine', { rev: 0.5 })); },
    // Feux du départ : trois bips puis un aigu, et le moteur.
    go: (t, v) => { [0, 0.22, 0.44].forEach(d => beep(660, t + d, 0.05 * v, 0.12)); beep(1320, t + 0.66, 0.06 * v, 0.3); rev(t + 0.7, 0.08 * v, 0.6, 200); },
    safe: (t, v) => { [F.A3, F.E4, F.A4].forEach(f => synth(f, t, 0.035 * v, 0.7)); synth(F.C5, t + 0.15, 0.03 * v, 0.6); synth(F.E5, t + 0.3, 0.03 * v, 0.8); },
    cf: (t, v) => { horn(t, 0.06 * v, 0.6); crowd(t + 0.1, 0.12 * v, 1.6); [F.A4, F.C5, F.E5, F.A5].forEach((f, i) => synth(f, t + 0.15 + i * 0.08, 0.03 * v, 0.6)); },
    turn: (t, v) => { clank(t, 0.04 * v); beep(F.E5 * 2, t + 0.08, 0.025 * v, 0.07); beep(F.A5 * 2, t + 0.16, 0.025 * v, 0.1); },
    pass: (t, v) => noise(t, 0.3, 0.04 * v, 'highpass', 2000, 4000, 0.5),
    undo: (t, v) => flick(t, 0.06 * v),
    err: (t, v) => tone(140, t, 0.1 * v, 0.18, 'square', { cut: 700 }),
    round: (t, v) => { crowd(t, 0.06 * v, 1.2); horn(t + 0.2, 0.04 * v, 0.3); },
    finish: (t, v) => { rev(t, 0.1 * v, 0.8, 260); bang(t + 0.85, 0.15 * v); crowd(t + 0.5, 0.14 * v, 2); },
    win: (t, v) => {
      const m = [[F.A4, 0.14], [F.C5, 0.14], [F.E5, 0.14], [F.A5, 0.45], [F.G5, 0.14], [F.A5, 0.8]];
      let tt = t;
      m.forEach(([f, d]) => { synth(f, tt, 0.05 * v, d + 0.3); tt += d + 0.02; });
      [F.A3, F.E4].forEach(f => synth(f, t, 0.03 * v, 1.8));
      crowd(t, 0.12 * v, 2.6); horn(tt - 0.2, 0.05 * v, 0.5);
    },
    lose: (t, v) => { [F.E4, F.D4, F.C4, F.A3].forEach((f, i) => synth(f, t + i * 0.25, 0.035 * v, 0.5)); rev(t + 1, 0.05 * v, 0.5, 70); }
  };

  /* ===== Musique (désactivée par défaut) : air original de synthé des années 80 =====
     La mineur, arpège rapide, basse en croches, caisse claire réverbérée. */
  let mGain = null, mStep = 0;
  const PROG = [[220, [440, 523.25, 659.25]], [174.61, [349.23, 440, 523.25]], [130.81, [392, 523.25, 659.25]], [196, [392, 493.88, 587.33]]];
  const LEAD = ['E5', 0, 'D5', 'E5', 'G5', 0, 'E5', 0, 'C5', 0, 'D5', 'C5', 'A4', 0, 0, 0];
  function mnote(f, t, vol, dur, type, cut) {
    const o = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    if (wet) { const s = ctx.createGain(); s.gain.value = 0.3; g.connect(s); s.connect(wet); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  function snare(t, vol) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    s.connect(f); f.connect(g); g.connect(mGain);
    if (wet) { const r = ctx.createGain(); r.gain.value = 0.8; g.connect(r); r.connect(wet); }
    s.start(t, Math.random()); s.stop(t + 0.3);
  }
  function kick(t, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(mGain); o.start(t); o.stop(t + 0.25);
  }
  const music = {
    volume: 0.7, fadeIn: 2, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const s16 = 0.125;
      const pos = mStep % 16, bar = Math.floor(mStep / 16);
      const [bass, arp] = PROG[bar % PROG.length];
      if (pos % 2 === 0) mnote(bass * (pos % 4 === 2 ? 2 : 1) / 2, t, 0.05, 0.2, 'sawtooth', 600);
      mnote(arp[pos % 3] * (pos >= 8 ? 2 : 1), t, 0.014, 0.12, 'square', 2400);
      if (pos === 0 || pos === 8) kick(t, 0.09);
      if (pos === 4 || pos === 12) snare(t, 0.05);
      if (bar % 8 >= 4) { const n = LEAD[pos]; if (n) mnote(F[n], t, 0.025, s16 * 1.8, 'sawtooth', 2200); }
      mStep++;
      return s16;
    }
  };

  root.GroupeBSound = root.TableeAudio.create({
    key: 'groupeb', volume: 0.5,
    reverb: { seconds: 1.4, decay: 3.5, wet: 0.2 },  // vallée de montagne
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'turn',
    sounds: SOUNDS, music
  }).api;
})(window);
