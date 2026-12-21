/* Mascarade : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance de bal vénitien la nuit : cloche du campanile, clavecin, battement de cœur,
   frisson de cordes pour un démasquage, chuchotements, plume qui gratte pour un vote,
   et un menuet de clavecin en mineur en option.
   window.MascaradeSound.play(nom, volume, délai, arg) ; .muted ; .toggle() ; .music ; .toggleMusic() */
(function (root) {
  'use strict';
  let ctx = null, dry = null, wet = null, noiseBuf = null, mGain = null, mStep = 0;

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
    env(g, t, Math.min(0.05, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // Corde pincée de clavecin : attaque sèche, partiels brillants.
  function pluck(f, t, vol, dur) {
    tone(f, t, vol, dur || 0.5, 'sawtooth', { cut: 3200, rev: 0.25 });
    tone(f * 2, t, vol * 0.3, (dur || 0.5) * 0.6, 'square', { cut: 4000, rev: 0.2 });
  }
  // Cloche : partiels inharmoniques qui s'éteignent lentement.
  function bell(f, t, vol) {
    [[1, 1], [2.76, 0.5], [5.4, 0.25], [0.5, 0.6]].forEach(([m, v]) => tone(f * m, t, vol * v, 2.8 / Math.sqrt(m), 'sine', { rev: 0.6 }));
  }
  const heart = (t, vol) => { tone(60, t, vol, 0.16, 'sine', { to: 42 }); tone(55, t + 0.22, vol * 0.7, 0.18, 'sine', { to: 40 }); };

  const SOUNDS = {
    click: (t, vol) => tone(900, t, vol * 0.15, 0.04, 'triangle'),
    pick: (t, vol) => pluck(660, t, vol * 0.25, 0.25),
    night: (t, vol) => { bell(196, t, vol * 0.35); bell(196, t + 2.2, vol * 0.25); noise(t, 2.5, vol * 0.05, 'lowpass', 400, 200, 0.6, 0.4); },
    day: (t, vol) => { [392, 494, 587, 784].forEach((f, k) => pluck(f, t + k * 0.09, vol * 0.22, 0.6)); },
    death: (t, vol) => { heart(t, vol * 0.6); heart(t + 0.75, vol * 0.5); tone(147, t + 0.1, vol * 0.18, 2, 'sawtooth', { cut: 900, a: 0.4, rev: 0.5 }); tone(139, t + 0.1, vol * 0.15, 2, 'sawtooth', { cut: 900, a: 0.4, rev: 0.5 }); },
    safe: (t, vol) => { [523, 659, 784].forEach((f, k) => tone(f, t + k * 0.12, vol * 0.18, 0.8, 'sine', { rev: 0.5 })); },
    say: (t, vol) => { pluck(440, t, vol * 0.18, 0.2); pluck(554, t + 0.07, vol * 0.14, 0.2); },
    accuse: (t, vol) => { pluck(220, t, vol * 0.3, 0.35); pluck(233, t + 0.05, vol * 0.3, 0.35); },
    vote: (t, vol) => noise(t, 0.12, vol * 0.18, 'bandpass', 3000, 5000, 2, 0.05),
    voteCall: (t, vol) => { [294, 349, 440].forEach((f, k) => pluck(f, t + k * 0.14, vol * 0.25, 0.7)); },
    unmask: (t, vol) => { tone(110, t, vol * 0.3, 1.6, 'sawtooth', { cut: 1200, to: 82, glide: 1.4, rev: 0.5 }); noise(t, 1.2, vol * 0.12, 'bandpass', 1800, 500, 3, 0.4); },
    whisper: (t, vol) => noise(t, 0.4, vol * 0.08, 'bandpass', 2500, 3500, 4, 0.2),
    shot: (t, vol) => { noise(t, 0.25, vol * 0.4, 'highpass', 3000, 1200, 1, 0.3); tone(1900, t, vol * 0.12, 0.3, 'triangle', { to: 1400 }); },
    tick: (t, vol) => tone(1400, t, vol * 0.07, 0.03, 'square', { cut: 2400 }),
    win: (t, vol) => { [523, 659, 784, 1047].forEach((f, k) => pluck(f, t + k * 0.12, vol * 0.25, 1)); bell(523, t + 0.6, vol * 0.2); },
    lose: (t, vol) => { [392, 370, 311, 262].forEach((f, k) => pluck(f, t + k * 0.22, vol * 0.25, 1)); },
    err: (t, vol) => tone(180, t, vol * 0.2, 0.15, 'square', { cut: 900 })
  };

  // Menuet en la mineur : basse sur les temps, arpège au clavecin.
  const F = n => 440 * Math.pow(2, n / 12);
  const PROG = [[-24, [0, 3, 7]], [-19, [-7, -4, 0]], [-17, [-5, -1, 2]], [-24, [0, 3, 7]], [-26, [-2, 2, 5]], [-19, [-7, -4, 0]], [-17, [-5, -1, 2]], [-24, [0, 3, 7]]];
  function mnote(f, t, vol, dur) {
    const o = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = 2600;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(mGain);
    if (wet) { const s = ctx.createGain(); s.gain.value = 0.35; g.connect(s); s.connect(wet); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  const music = {
    volume: 0.6, fadeIn: 3, lookahead: 0.6, interval: 200,
    start(g) { mGain = g; mStep = 0; },
    note(t) {
      const beat = 0.42, pos = mStep % 6, bar = Math.floor(mStep / 6);
      const [bass, arp] = PROG[bar % PROG.length];
      if (pos === 0) mnote(F(bass), t, 0.05, beat * 2.6);
      if (pos === 4) mnote(F(bass + 7), t, 0.03, beat * 1.4);
      mnote(F(arp[[0, 1, 2, 1, 2, 1][pos]] + 12), t, 0.022, beat * 1.2);
      if (bar % 4 === 3 && pos === 3) mnote(F(arp[2] + 24), t, 0.014, beat * 2);
      mStep++;
      return beat / 2;
    }
  };

  root.MascaradeSound = root.TableeAudio.create({
    key: 'mascarade', volume: 0.5,
    reverb: { seconds: 2.2, decay: 3, wet: 0.3 },   // la grande salle du palais
    noise: { seconds: 2 },
    onInit: k => { ctx = k.ctx; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
    unmuteSound: 'pick',
    sounds: SOUNDS, music
  }).api;
})(window);
