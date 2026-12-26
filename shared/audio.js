// Tablée : moteur de son commun (Web Audio, aucun fichier audio).
//
// Ce module gère tout ce qui est pareil d'un jeu à l'autre : création du contexte audio au premier
// geste du joueur, volume général et compresseur, réverbération et bruit de base (au choix),
// réglages « son » et « musique » gardés dans le navigateur et communs à tous les jeux, et l'ordonnanceur de la musique
// (qui ne rattrape pas les notes manquées quand l'onglet était en arrière-plan).
// Chaque jeu garde dans son sound.js ce qui fait son ambiance : ses sons et sa musique.
//
//   const A = TableeAudio.create({
//     key:'butin',                                     // anciens réglages du jeu : butin.sound, butin.music
//     volume:0.5,                                      // volume général
//     reverb:{ seconds:1.2, decay:4, wet:0.25 },       // facultatif : branche « wet » de réverbération
//     noise:{ seconds:2, brown:false },                // facultatif : tampon de bruit réutilisable
//     onInit:k => { ctx = k.ctx; master = k.master; dry = k.dry; wet = k.wet; noiseBuf = k.noiseBuf; },
//     sounds:{ nom:(t, volume, arg) => { ... } },      // t = instant de départ (secondes du contexte)
//     unmuteSound:'turn',                              // facultatif : joué quand on réactive le son
//     music:{ volume:0.8, fadeIn:2, lookahead:0.6, interval:200,
//             start(gain){ ... },                      // remise à zéro ; gain = sortie de la musique
//             note(t){ ...; return durée }}            // programme un pas à l'instant t
//   });
//   window.ButinSound = A.api;   // .play(nom, volume, délai, arg) .muted .toggle() .music .toggleMusic() .names
(function(root){
'use strict';

function create(o){
  const KEY = o.key + '.sound', MKEY = o.key + '.music';
  const VOL = o.volume ?? 0.5, M = o.music || null, SOUNDS = o.sounds || {};
  let ctx = null, master = null, dry = null, wet = null, noiseBuf = null;
  let muted = false, musicOn = false;
  // Réglages communs à tous les jeux (tablee.sound, tablee.music). Tant qu'ils n'ont pas été touchés, l'ancien réglage du jeu compte.
  try{
    const S = localStorage;
    muted = (S.getItem('tablee.sound') ?? S.getItem(KEY)) === 'off';
    musicOn = !!M && (S.getItem('tablee.music') ?? S.getItem(MKEY)) === 'on';
  }catch(e){}
  const remember = (k, v) => { try{ localStorage.setItem(k, v); }catch(e){} };

  function init(){
    if(ctx) return ctx;
    const AC = root.AudioContext || root.webkitAudioContext;
    if(!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOL;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    dry = master;
    if(o.reverb){
      // Réverbération : réponse impulsionnelle fabriquée avec du bruit qui décroît.
      const r = o.reverb, len = Math.floor(ctx.sampleRate * (r.seconds || 1.5)), ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for(let ch = 0; ch < 2; ch++){ const d = ir.getChannelData(ch); for(let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, r.decay || 3); }
      const conv = ctx.createConvolver(); conv.buffer = ir;
      dry = ctx.createGain(); dry.gain.value = 1; dry.connect(master);
      wet = ctx.createGain(); wet.gain.value = r.wet ?? 0.25; wet.connect(conv); conv.connect(master);
    }
    if(o.noise){
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (o.noise.seconds || 1)), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      if(o.noise.brown){ // bruit « brun », plus doux que le blanc
        let last = 0;
        for(let i = 0; i < d.length; i++){ const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = i % 2 ? last * 3.5 : w * 0.5 + last * 1.5; }
      } else for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if(o.onInit) o.onInit({ ctx, master, dry, wet, noiseBuf });
    syncMusic();
    return ctx;
  }
  // Les navigateurs n'autorisent le son qu'après un geste de l'utilisateur.
  const unlock = () => { if(init() && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  ['pointerdown', 'keydown'].forEach(ev => root.addEventListener(ev, unlock, { capture:true, passive:true }));

  /* ===== Musique : ordonnanceur commun ===== */
  let mGain = null, mTimer = null, mNext = 0;
  function tick(){
    if(!ctx || !mGain) return;
    const ahead = M.lookahead || 0.6;
    if(mNext < ctx.currentTime) mNext = ctx.currentTime + 0.05; // onglet en arrière-plan : on ne rattrape pas les notes manquées
    let guard = 0;
    while(mNext < ctx.currentTime + ahead && guard++ < 64) mNext += Math.max(0.01, M.note(mNext) || 0.25);
  }
  function startMusic(){
    if(!ctx || mGain) return;
    mGain = ctx.createGain(); mGain.gain.value = 0.0001; mGain.connect(master);
    mGain.gain.exponentialRampToValueAtTime(M.volume ?? 0.8, ctx.currentTime + (M.fadeIn ?? 2));
    mNext = ctx.currentTime + 0.1;
    if(M.start) M.start(mGain);
    mTimer = setInterval(tick, M.interval || 200);
  }
  function stopMusic(){
    if(!mGain) return;
    const g = mGain; mGain = null; clearInterval(mTimer); mTimer = null;
    try{ g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.8); }catch(e){}
    setTimeout(() => { try{ g.disconnect(); }catch(e){} }, 1000);
  }
  // Son coupé ou musique arrêtée : on n'ordonnance plus rien (moins de calcul).
  function syncMusic(){ if(!M || !ctx) return; if(musicOn && !muted) startMusic(); else stopMusic(); }

  const api = {
    get muted(){ return muted; },
    get music(){ return musicOn; },
    names:Object.keys(SOUNDS),
    play(name, vol, delay, arg){
      if(muted || !SOUNDS[name]) return;
      if(!init() || ctx.state === 'closed') return;
      if(ctx.state === 'suspended') ctx.resume().catch(() => {});
      try{ SOUNDS[name](ctx.currentTime + 0.01 + (delay || 0), vol === undefined ? 1 : vol, arg); }catch(e){}
    },
    toggle(){
      muted = !muted;
      remember('tablee.sound', muted ? 'off' : 'on');
      if(init()) master.gain.setTargetAtTime(muted ? 0 : VOL, ctx.currentTime, 0.05);
      syncMusic();
      if(!muted && o.unmuteSound) api.play(o.unmuteSound);
      return muted;
    },
    toggleMusic(){
      if(!M) return false;
      musicOn = !musicOn;
      remember('tablee.music', musicOn ? 'on' : 'off');
      if(init()) syncMusic();
      return musicOn;
    }
  };
  return { api, init };
}

root.TableeAudio = { create };
})(window);
