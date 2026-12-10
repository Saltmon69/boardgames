/* Expédition : sons synthétisés avec Web Audio (aucun fichier audio).
   Ambiance « jungle de bois » : marimba, tambours, frottements de cartes, tonnerre.
   window.ExpeditionSound.play(nom, volume) ; .muted ; .toggle() */
(function (root) {
  'use strict';
  const KEY = 'expedition.sound';
  let ctx = null, master = null, noiseBuf = null;
  let muted = false;
  try { muted = localStorage.getItem(KEY) === 'off'; } catch (e) {}

  function init() {
    if (ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { // bruit « brun », plus doux que le blanc
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = i % 2 ? last * 3.5 : w * 0.5 + last * 1.5;
    }
    return ctx;
  }
  // Les navigateurs n'autorisent le son qu'après un geste de l'utilisateur.
  const unlock = () => { if (init() && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  ['pointerdown', 'keydown'].forEach(ev => root.addEventListener(ev, unlock, { capture: true, passive: true }));

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  // Note de marimba : fondamentale + partiel à 4×, attaque sèche.
  function marimba(f, t, vol, dec) {
    dec = dec || 0.6;
    [[1, 1], [4, 0.18], [10, 0.04]].forEach(([m, a]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * m;
      env(g, t, 0.004, vol * a, m === 1 ? dec : dec / (m * 0.8));
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dec + 0.1);
    });
  }
  // Tambour à main : sinus dont la hauteur chute + un peu de bruit.
  function drum(f, t, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.8, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    env(g, t, 0.003, vol, 0.35);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.5);
    noise(t, 0.05, vol * 0.25, 'bandpass', 1800, 900);
  }
  function noise(t, dur, vol, type, f0, f1, q) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = type; f.Q.value = q || 1.2;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, Math.min(0.01, dur / 4), vol, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }

  // Gamme pentatonique (ré majeur) pour que tout sonne ensemble.
  const N = { D4: 293.66, E4: 329.63, F4s: 369.99, A4: 440, B4: 493.88, D5: 587.33, E5: 659.25, F5s: 739.99, A5: 880, B5: 987.77, D6: 1174.66 };

  const SOUNDS = {
    tick: (t, v) => noise(t, 0.03, 0.25 * v, 'highpass', 3000, 5000),
    draw: (t, v) => noise(t, 0.14, 1.5 * v, 'bandpass', 2600, 900, 0.9),
    take: (t, v) => { noise(t, 0.12, 0.45 * v, 'bandpass', 1400, 2800, 0.9); marimba(N.A4, t + 0.08, 0.18 * v, 0.3); },
    discard: (t, v) => { noise(t, 0.09, 0.4 * v, 'lowpass', 1800, 500); drum(120, t + 0.02, 0.35 * v); },
    deal: (t, v) => { for (let i = 0; i < 6; i++) noise(t + i * 0.07, 0.07, 0.8 * v, 'bandpass', 3000, 1200, 0.9); },
    hit: (t, v) => { marimba(N.D5, t, 0.35 * v, 0.4); marimba(N.A5, t + 0.07, 0.3 * v, 0.5); },
    lay: (t, v) => { [N.D5, N.F5s, N.A5, N.D6].forEach((f, i) => marimba(f, t + i * 0.09, 0.38 * v, 0.7)); drum(90, t, 0.3 * v); },
    turn: (t, v) => { marimba(N.A4, t, 0.3 * v, 0.5); marimba(N.E5, t + 0.12, 0.3 * v, 0.7); },
    storm: (t, v) => {
      noise(t, 0.08, 0.6 * v, 'highpass', 2000, 4000); // éclair
      noise(t + 0.05, 1.6, 1.6 * v, 'lowpass', 500, 80, 0.7); // grondement
      noise(t + 0.35, 1.2, 0.9 * v, 'lowpass', 300, 60, 0.7);
    },
    skipped: (t, v) => { drum(160, t, 0.4 * v); drum(110, t + 0.18, 0.4 * v); },
    roundEnd: (t, v) => { [[0, 140], [0.16, 140], [0.32, 100], [0.56, 180], [0.68, 120]].forEach(([d, f]) => drum(f, t + d, 0.5 * v)); },
    win: (t, v) => {
      [N.D4, N.F4s, N.A4, N.D5, N.F5s, N.A5].forEach((f, i) => marimba(f, t + i * 0.1, 0.35 * v, 0.6));
      [N.D5, N.F5s, N.A5, N.D6].forEach(f => marimba(f, t + 0.7, 0.25 * v, 1.4));
      [0, 0.2, 0.4, 0.7].forEach(d => drum(100, t + d, 0.4 * v));
    },
    lose: (t, v) => { [N.A5, N.E5, N.B4, N.A4].forEach((f, i) => marimba(f, t + i * 0.16, 0.3 * v, 0.7)); drum(80, t + 0.64, 0.4 * v); }
  };

  const api = {
    get muted() { return muted; },
    toggle() { muted = !muted; try { localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch (e) {} if (!muted) api.play('turn'); return muted; },
    play(name, vol, delay) {
      if (muted || !SOUNDS[name]) return;
      if (!init() || ctx.state === 'closed') return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      try { SOUNDS[name](ctx.currentTime + 0.01 + (delay || 0), vol === undefined ? 1 : vol); } catch (e) {}
    },
    names: Object.keys(SOUNDS)
  };
  root.ExpeditionSound = api;
})(window);
