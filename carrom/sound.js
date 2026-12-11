/* Néon Arcade : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance salle d'arcade des années 80 : clacs de palets, bandes, poches qui avalent,
   bips 8 bits, et une musique synthwave en option.
   window.CarromSound.play(nom, volume, délai) ; .muted ; .toggle() ; .music ; .toggleMusic() */
(function (root) {
  'use strict';
  const KEY = 'carrom.sound', MKEY = 'carrom.music';
  let ctx = null, master = null, dry = null, wet = null, noiseBuf = null;
  let muted = false, musicOn = false;
  try { muted = localStorage.getItem(KEY) === 'off'; musicOn = localStorage.getItem(MKEY) === 'on'; } catch (e) {}

  function init() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    // Écho « ping-pong » des années 80 plutôt qu'une salle.
    const dl = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter();
    dl.delayTime.value = 0.28; fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2600;
    wet = ctx.createGain(); wet.gain.value = 0.22;
    wet.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(master);
    dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (musicOn) startMusic();
    return ctx;
  }
  // Les navigateurs n'autorisent le son qu'après un geste de l'utilisateur.
  const unlock = () => { if (init() && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  ['pointerdown', 'keydown'].forEach(ev => root.addEventListener(ev, unlock, { capture: true, passive: true }));

  function out(node, rev) {
    node.connect(dry);
    if (rev) { const s = ctx.createGain(); s.gain.value = rev; node.connect(s); s.connect(wet); }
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
    if (o.detune) osc.detune.value = o.detune;
    env(g, t, o.a || 0.004, vol, dec);
    let last = osc;
    if (o.cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.cut; fl.Q.value = o.q || 1; osc.connect(fl); last = fl; }
    last.connect(g); out(g, o.rev);
    osc.start(t); osc.stop(t + (o.a || 0.004) + dec + 0.05);
  }
  function noise(t, dur, vol, type, f0, f1, q, rev) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, Math.min(0.006, dur / 4), vol, dur);
    s.connect(f); f.connect(g); out(g, rev);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  // Clac de deux disques durs sur un plateau poudré.
  const clack = (t, vol, pitch) => {
    noise(t, 0.03, vol, 'bandpass', 3200 * pitch, 2400 * pitch, 2.5, 0.15);
    tone(900 * pitch, t, vol * 0.35, 0.05, 'triangle', { to: 500 * pitch, rev: 0.1 });
  };

  const N = { A2: 110, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196, A3: 220, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, C6: 1046.5, E6: 1318.5 };

  const SOUNDS = {
    // arg = force du choc (0..1)
    strike: (t, v, s) => { s = s || 0.5; clack(t, (0.12 + 0.3 * s) * v, 0.8); },
    hit: (t, v, s) => { s = s || 0.5; clack(t, (0.06 + 0.25 * s) * v, 1.1 + Math.random() * 0.2); },
    wall: (t, v, s) => { s = s || 0.5; tone(120, t, (0.08 + 0.25 * s) * v, 0.12, 'sine', { to: 70 }); noise(t, 0.05, 0.08 * s * v, 'lowpass', 900, 300, 1, 0); },
    // Le pion file dans la poche : glissando descendant + petite cloche néon.
    pocket: (t, v) => {
      tone(880, t, 0.12 * v, 0.28, 'square', { to: 180, cut: 2200, rev: 0.3 });
      tone(N.E6, t + 0.16, 0.05 * v, 0.35, 'sine', { rev: 0.6 });
      noise(t, 0.2, 0.06 * v, 'lowpass', 1200, 200, 1, 0);
    },
    queen: (t, v) => { [N.A4, N.C5, N.E5, N.A5, N.C6, N.E6].forEach((f, i) => tone(f, t + i * 0.05, 0.07 * v, 0.4, 'square', { cut: 3600, rev: 0.6 })); },
    cover: (t, v) => {
      [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, t + i * 0.09, 0.09 * v, 0.35, 'sawtooth', { cut: 3000, rev: 0.6 }));
      [N.C4, N.G4, N.C5].forEach(f => tone(f, t + 0.36, 0.06 * v, 1.0, 'sawtooth', { a: 0.04, cut: 2200, rev: 0.8 }));
    },
    foul: (t, v) => { tone(160, t, 0.14 * v, 0.22, 'square', { cut: 900 }); tone(110, t + 0.22, 0.14 * v, 0.4, 'square', { cut: 700 }); },
    shoot: (t, v, s) => { s = s || 0.5; noise(t, 0.18 + 0.2 * s, (0.05 + 0.12 * s) * v, 'bandpass', 600, 3200 + 3000 * s, 1.4, 0.2); },
    place: (t, v) => tone(1400 + Math.random() * 200, t, 0.025 * v, 0.03, 'square', { cut: 3000 }),
    charge: (t, v, s) => tone(300 + 900 * (s || 0), t, 0.03 * v, 0.06, 'square', { cut: 2400 }),
    turn: (t, v) => { tone(N.E5, t, 0.06 * v, 0.1, 'square', { cut: 3000, rev: 0.3 }); tone(N.A5, t + 0.09, 0.06 * v, 0.16, 'square', { cut: 3000, rev: 0.4 }); },
    good: (t, v) => { tone(N.C5, t, 0.07 * v, 0.12, 'square', { cut: 3000, rev: 0.3 }); tone(N.G5, t + 0.08, 0.07 * v, 0.2, 'square', { cut: 3000, rev: 0.4 }); },
    board: (t, v) => {
      const arp = [N.A4, N.C5, N.E5, N.A5, N.E5, N.A5, N.C6, N.E6];
      arp.forEach((f, i) => tone(f, t + i * 0.08, 0.07 * v, 0.3, 'square', { cut: 3400, rev: 0.5 }));
      [N.A3, N.E4, N.A4].forEach(f => tone(f, t + 0.65, 0.06 * v, 1.3, 'sawtooth', { a: 0.05, cut: 2000, rev: 0.8 }));
    },
    win: (t, v) => {
      noise(t, 0.5, 0.2 * v, 'highpass', 3000, 9000, 1, 0.4);
      const arp = [N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6, N.C6];
      arp.forEach((f, i) => tone(f, t + 0.1 + i * 0.1, 0.08 * v, 0.35, 'square', { cut: 3600, rev: 0.5 }));
      [N.C4, N.E4, N.G4, N.C5].forEach(f => tone(f, t + 0.95, 0.06 * v, 2.0, 'sawtooth', { a: 0.08, cut: 2400, rev: 1 }));
    },
    lose: (t, v) => { [N.E5, N.D5, N.C5, N.A4].forEach((f, i) => tone(f, t + i * 0.22, 0.08 * v, 0.4, 'square', { cut: 1600, rev: 0.4 })); tone(N.A2, t + 0.9, 0.12 * v, 1.2, 'sawtooth', { cut: 600, to: 80 }); },
    err: (t, v) => tone(180, t, 0.1 * v, 0.14, 'square', { cut: 800 }),
    whoosh: (t, v) => noise(t, 0.4, 0.18 * v, 'bandpass', 400, 4000, 1.2, 0.4)
  };

  /* ===== Musique synthwave (désactivée par défaut) =====
     La mineur, ~104 bpm : grosse caisse, caisse claire réverbérée, basse en croches,
     nappe de synthé et un air original au lead. */
  let mGain = null, mTimer = null, mNext = 0, mStep = 0;
  const PROG = [['A2', ['A3', 'C4', 'E4']], ['F3', ['F3', 'A3', 'C4']], ['C3', ['G3', 'C4', 'E4']], ['G3', ['G3', 'B3', 'D4']]];
  // Mélodie, une note par croche (0 = silence) : 4 mesures de 8 croches.
  const LEAD = [
    'E5', 0, 'A5', 0, 'G5', 'E5', 0, 'C5', 'D5', 0, 'C5', 0, 'A4', 0, 0, 0,
    'C5', 0, 'E5', 0, 'G5', 0, 'A5', 'G5', 'E5', 0, 'D5', 0, 'B4', 0, 'D5', 0,
    'E5', 0, 'A5', 0, 'C6', 0, 'A5', 'G5', 'F5', 0, 'E5', 0, 'C5', 0, 'A4', 0,
    'G4', 0, 'C5', 0, 'E5', 0, 'D5', 0, 'B4', 0, 'G4', 0, 'B4', 0, 'D5', 0
  ];
  function voice(f, t, vol, dur, type, cut, det) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o2.type = type; o.frequency.value = f; o2.frequency.value = f; o2.detune.value = det || 12;
    fl.type = 'lowpass'; fl.frequency.value = cut || 1800;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(mGain);
    return g;
  }
  function musicTick() {
    if (!ctx || !mGain) return;
    const e8 = 60 / 104 / 2;
    while (mNext < ctx.currentTime + 0.5) {
      const t = mNext, bar = Math.floor(mStep / 8), pos = mStep % 8;
      const [bass, chord] = PROG[bar % 4];
      const section = Math.floor(bar / 4) % 4; // 0 : intro, 1-2 : avec le lead, 3 : pause du lead
      // Grosse caisse sur les temps, caisse claire sur 2 et 4.
      if (pos % 2 === 0) { const k = ctx.createOscillator(), g = ctx.createGain(); k.frequency.setValueAtTime(140, t); k.frequency.exponentialRampToValueAtTime(40, t + 0.12); g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18); k.connect(g); g.connect(mGain); k.start(t); k.stop(t + 0.2); }
      if (pos === 2 || pos === 6) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8;
        g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        s.connect(f); f.connect(g); g.connect(mGain); const sw = ctx.createGain(); sw.gain.value = 0.6; g.connect(sw); sw.connect(wet);
        s.start(t, Math.random()); s.stop(t + 0.32);
      }
      // Charleston
      { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; g.gain.setValueAtTime(pos % 2 ? 0.03 : 0.015, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); s.connect(f); f.connect(g); g.connect(mGain); s.start(t, Math.random()); s.stop(t + 0.06); }
      // Basse en croches (octave sur les temps faibles)
      voice(N[bass] / (N[bass] > 150 ? 2 : 1) * (pos % 2 ? 2 : 1), t, 0.07, e8 * 0.9, 'sawtooth', 500, 6);
      // Nappe : un accord par mesure
      if (pos === 0) chord.forEach(n => { const g = voice(N[n], t, 0.022, e8 * 8, 'sawtooth', 1200, 14); const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(wet); });
      if (section === 1 || section === 2) {
        const n = LEAD[(bar % 4) * 8 + pos];
        if (n) { const g = voice(N[n], t, 0.04, e8 * 1.4, 'square', 2600, 8); const s = ctx.createGain(); s.gain.value = 0.7; g.connect(s); s.connect(wet); }
      }
      mNext += e8; mStep++;
    }
  }
  function startMusic() {
    if (!ctx || mGain) return;
    mGain = ctx.createGain(); mGain.gain.value = 0.0001; mGain.connect(master);
    mGain.gain.exponentialRampToValueAtTime(0.7, ctx.currentTime + 2);
    mNext = ctx.currentTime + 0.1; mStep = 0;
    mTimer = setInterval(musicTick, 150);
  }
  function stopMusic() {
    if (!mGain) return;
    const g = mGain; mGain = null; clearInterval(mTimer);
    try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8); } catch (e) {}
    setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 1000);
  }

  const api = {
    get muted() { return muted; },
    get music() { return musicOn; },
    play(name, vol, delay, arg) {
      if (muted || !SOUNDS[name]) return;
      if (!init()) return;
      try { SOUNDS[name](ctx.currentTime + 0.01 + (delay || 0), vol === undefined ? 1 : vol, arg); } catch (e) {}
    },
    toggle() {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch (e) {}
      if (init()) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
      return muted;
    },
    toggleMusic() {
      musicOn = !musicOn;
      try { localStorage.setItem(MKEY, musicOn ? 'on' : 'off'); } catch (e) {}
      if (init()) { if (musicOn) startMusic(); else stopMusic(); }
      return musicOn;
    }
  };
  root.CarromSound = api;
})(window);
