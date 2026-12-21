// Tablée : le multijoueur en ligne commun à tous les jeux (Supabase Realtime + sauvegarde en base).
//
// Principe (inchangé) : l'hôte garde l'état complet de la partie dans son navigateur, fait jouer
// les bots et envoie à chaque joueur sa propre vue ; les invités envoient leurs actions.
//
// Nouveau :
// - une seule connexion par joueur : le canal de la partie passe par le client de shared/tablee.js ;
// - l'hôte sauvegarde la partie en base (fonction room_save de supabase/schema.sql) ;
// - si l'hôte disparaît plus de quelques secondes, le joueur restant au plus petit identifiant
//   recharge la sauvegarde et devient l'hôte. Les absents sont remplacés par un bot, et reprennent
//   leur place à leur retour (y compris l'ancien hôte, qui revient comme simple joueur).
//
// Utilisation dans un jeu : voir l'appel TableeNet.create({...}) dans butin/index.html.
// Le jeu garde ses variables G (état complet), V (vue reçue), NET (salon) et MODE ;
// le module les lit et les modifie par A.get() / A.set().
(function(){
'use strict';

const { rid } = window.TableeUtil;   // shared/util.js
const TAKEOVER_MS = 9000;   // absence de l'hôte avant reprise (laisse le temps à un simple rechargement)
const SAVE_MS = 900;        // au plus une sauvegarde en base toutes les 0,9 s
const RESEND_MS = 2500;     // renvoi d'une action restée sans réponse
const REBIND_MS = 12000;    // un joueur revenu avec une autre clé la récupère après 12 s sans l'ancienne

// Connexion : celle de shared/room.js (la connexion unique du joueur, voir shared/tablee.js).
const makeClient = () => window.TableeRoom ? window.TableeRoom.client() : null;

/* ===== Chiffrement des messages de partie =====
   Le canal d'une partie est public : quiconque connaît le code reçoit TOUS les messages.
   Sans chiffrement, un joueur malin (outils du navigateur) lirait la main des autres, ainsi que
   le secret du salon, et pourrait jouer à la place d'un autre.
   Chaque joueur a donc une paire de clés (ECDH P-256, WebCrypto) et publie sa clé publique
   dans la présence. L'hôte et chaque joueur en tirent une clé AES commune :
   - la vue d'un joueur (sa main, le secret du salon) n'est lisible que par lui ;
   - une action ne peut venir que du joueur assis à cette place (clé retenue au départ de la partie).
   Sans WebCrypto (page en http:// hors localhost, très vieux navigateur), le jeu marche comme avant, en clair. */
const SUB = (window.crypto && window.crypto.subtle) || null;
const ECDH = { name:'ECDH', namedCurve:'P-256' };
const b64 = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const utf8 = s => new TextEncoder().encode(s);

// Paire de clés du joueur : reprise de la sauvegarde de l'onglet (rec.kp) ou créée.
async function loadKeys(saved){
  if(!SUB) return null;
  try{
    if(saved && saved.pub && saved.priv){
      const priv = await SUB.importKey('jwk', saved.priv, ECDH, true, ['deriveKey']);
      return { pub:saved.pub, priv, jwk:saved.priv };
    }
    const kp = await SUB.generateKey(ECDH, true, ['deriveKey']);
    return { pub:b64(await SUB.exportKey('raw', kp.publicKey)), priv:kp.privateKey, jwk:await SUB.exportKey('jwk', kp.privateKey) };
  }catch(e){ console.warn('Tablée : chiffrement indisponible', e); return null; }
}
const aesCache = new Map();
function aesKey(K, pub){
  const id = K.pub + '|' + pub;
  if(!aesCache.has(id)){
    aesCache.set(id, SUB.importKey('raw', unb64(pub), ECDH, false, [])
      .then(pk => SUB.deriveKey({ name:'ECDH', public:pk }, K.priv, { name:'AES-GCM', length:256 }, false, ['encrypt', 'decrypt'])));
  }
  return aesCache.get(id);
}
// tag lie le message à son sens et à son joueur (« v:<pid> » pour une vue, « a:<pid> » pour une action).
async function seal(K, pub, obj, tag){
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await SUB.encrypt({ name:'AES-GCM', iv, additionalData:utf8(tag) }, await aesKey(K, pub), utf8(JSON.stringify(obj)));
  return { iv:b64(iv), c:b64(c) };
}
async function unseal(K, pub, box, tag){
  try{
    if(!box || typeof box.iv!=='string' || typeof box.c!=='string' || typeof pub!=='string') return null;
    const d = await SUB.decrypt({ name:'AES-GCM', iv:unb64(box.iv), additionalData:utf8(tag) }, await aesKey(K, pub), unb64(box.c));
    return JSON.parse(new TextDecoder().decode(d));
  }catch(e){ return null; }
}

// Une vue ne contient que des nombres, des identifiants et des textes du moteur : jamais de « < » ni de « " ».
// Une vue qui en contient vient d'un hôte trafiqué qui tente d'injecter du code dans la page : refusée.
const unsafe = (o, d) => (d || 0) > 30 || (typeof o==='string' ? /[<"]/.test(o)
  : !!o && typeof o==='object' && Object.keys(o).some(k => /[<"]/.test(k) || unsafe(o[k], (d || 0) + 1)));
// Pseudo affiché aux autres : sans caractères HTML.
const cleanNick = n => String(n || 'Joueur').replace(/[<>"'&`]/g, '').trim().slice(0, 20) || 'Joueur';

function createLocal(A){
  const extras = A.extras || {};
  const canReclaim = A.canReclaim || (() => true);
  const st = () => A.get();
  let saveT = null, saveAt = 0, saved = '', takeT = null, noDb = false;

  /* ===== Ouvrir / quitter un salon ===== */
  function open(rec){
    const NET = { code:rec.code, pid:rec.pid || rid() + rid(), nick:rec.nick || 'Joueur', host:!!rec.host, bots:rec.bots ?? 0,
                  key:rec.key || null, epoch:rec.epoch || 0, kp:rec.kp || null, K:null, hp:null,
                  sb:null, ch:null, shared:false, peers:[], seen:[], pending:null, lastPres:'', status:'connexion', lost:false, noServer:rec.noServer || '' };
    for(const k in extras) NET[k] = extras[k](rec);
    const G = rec.host ? (rec.G || null) : null;
    if(NET.host){
      NET.key = NET.key || (G && G.key) || rid() + rid() + rid();
      if(G){ G.key = NET.key; NET.epoch = Math.max(NET.epoch, G.epoch || 0); G.epoch = NET.epoch; }
    }
    A.set({ NET, G, V:null, MODE:G ? 'multi' : 'lobby' });
    saved = '';
    A.save();
    // Clés du joueur : prêtes (et sauvegardées dans l'onglet) AVANT d'entrer dans le salon, pour que
    // la présence annonce dès le départ la clé définitive. Sinon l'hôte pouvait retenir pour la place
    // une clé absente ou provisoire, et ce joueur ne recevait plus rien de lisible.
    const keys = loadKeys(NET.kp).then(K => {
      NET.K = K; NET.kp = K ? { pub:K.pub, priv:K.jwk } : null;
      if(st().NET===NET) A.save();
    });
    later(() => keys);
    const c = makeClient();
    if(!c){ NET.status = 'erreur'; A.render(); return; }
    NET.sb = c.sb; NET.shared = c.shared;
    const ch = c.sb.channel(A.game + '-' + NET.code.toLowerCase(), { config:{ presence:{ key:NET.pid }, broadcast:{ self:false } } });
    NET.ch = ch;
    const cur = () => st().NET === NET;
    ch.on('presence', { event:'sync' }, () => { if(cur()) onPresence(); });
    ch.on('broadcast', { event:'view' }, ({ payload }) => { if(cur()) onView(payload); });
    ch.on('broadcast', { event:'act' }, ({ payload }) => { if(cur()) onAct(payload); });
    ch.on('broadcast', { event:'chat' }, ({ payload }) => { if(cur()) onChat(payload); });
    ch.on('broadcast', { event:'hello' }, ({ payload }) => { if(cur() && NET.host && payload) sendView(payload.from); });
    const go = () => ch.subscribe(s => {
      if(!cur()) return;
      if(s==='SUBSCRIBED'){
        NET.status = 'ok'; NET.lastPres = ''; pushPresence(true);
        if(!NET.host) send('hello', { from:NET.pid });
        else { broadcastViews(); persist(true); }
      }
      else if(s==='CHANNEL_ERROR' || s==='TIMED_OUT'){ NET.status = 'erreur'; }
      A.render();
    });
    A.render();
    if(G){
      // Un hôte qui revient (page rechargée) vérifie d'abord qu'un autre joueur n'a pas repris la partie.
      load(NET).then(r => {
        if(!cur()) return;
        const g = st().G;
        if(g && r && r.gid===g.gid && (r.epoch || 0) > (g.epoch || 0)) demote();
        keys.then(go);
        if(st().G) A.scheduleBot();
      });
    } else keys.then(go);
  }

  function leave(){
    const { NET } = st();
    if(NET){
      const { sb, ch, shared } = NET;
      try{ if(ch) ch.untrack(); }catch(e){}
      if(sb && ch) sb.removeChannel(ch).catch(() => {});
      if(sb && !shared){ try{ sb.realtime.disconnect(); }catch(e){} }
    }
    clearTimeout(saveT); clearTimeout(takeT); saveT = takeT = null; saved = '';
    A.set({ NET:null, G:null, V:null, MODE:'menu' });
    if(A.onLeave) A.onLeave();
    A.render();
  }

  // Ferme le canal sans toucher à l'affichage : un invité va réessayer le serveur de jeu.
  async function pause(){
    const { NET } = st();
    clearTimeout(saveT); clearTimeout(takeT); saveT = takeT = null;
    if(!NET || !NET.ch) return;
    const { sb, ch, shared } = NET;
    NET.status = 'connexion';
    try{ await ch.untrack(); }catch(e){}
    try{ await sb.removeChannel(ch); }catch(e){}
    if(!shared){ try{ sb.realtime.disconnect(); }catch(e){} }
  }

  // Ce qu'un jeu garde en sessionStorage pour retrouver sa place après un rechargement.
  function record(){
    const { NET, G } = st();
    const r = { code:NET.code, pid:NET.pid, nick:NET.nick, host:NET.host, bots:NET.bots, key:NET.key, epoch:NET.epoch, kp:NET.kp, G:NET.host ? G : null };
    for(const k in extras) r[k] = NET[k];
    return r;
  }

  /* ===== Messages ===== */
  function send(event, payload){
    const { NET } = st();
    if(NET && NET.ch && NET.status==='ok') NET.ch.send({ type:'broadcast', event, payload }).catch(() => {});
  }
  // File d'attente : chiffrer et déchiffrer prend un instant ; on garde l'ordre des messages.
  let queue = Promise.resolve();
  function later(f){ queue = queue.then(f).catch(e => console.warn('Tablée :', e)); }

  function sendAct(){
    const { NET } = st();
    if(!NET || !NET.pending) return;
    const msg = { a:NET.pending.a, ver:NET.pending.ver };
    later(async () => {
      // Clé de l'hôte : celle de la dernière vue authentique reçue (pas celle qu'un intrus afficherait).
      const h = hostPeer(), hp = NET.hp || (h && typeof h.pk==='string' ? h.pk : null);
      if(st().NET!==NET) return;
      if(NET.K && hp) send('act', { from:NET.pid, box:await seal(NET.K, hp, msg, 'a:' + NET.pid) });
      else send('act', Object.assign({ from:NET.pid }, msg));
    });
  }

  function pushPresence(force){
    const { NET, G, V } = st();
    if(!NET || NET.status!=='ok') return;
    const p = { g:A.game, pid:NET.pid, nick:cleanNick(NET.nick), host:NET.host };
    if(NET.K) p.pk = NET.K.pub;
    if(NET.host){
      p.gid = G ? G.gid : null; p.ep = G ? (G.epoch || 0) : NET.epoch;
      p.lobby = lobbySeats().map(s => s.name);
      for(const k in extras) p[k] = NET[k];
    } else if(V) p.gid = V.gid;   // sert à choisir qui reprend la partie si l'hôte part
    const j = JSON.stringify(p);
    if(!force && j===NET.lastPres) return;
    NET.lastPres = j; NET.ch.track({ p }).catch(() => {});
  }

  // Clé publique retenue pour une place au départ de la partie (null : joueur sans chiffrement).
  const bound = pid => { const { G } = st(); return (G && G.pks && typeof G.pks[pid]==='string') ? G.pks[pid] : null; };
  // Un joueur n'est « présent » que si sa présence porte la bonne clé : un intrus qui reprend son identifiant ne compte pas.
  const present = pid => {
    const { NET } = st();
    if(!NET) return false;
    if(pid===NET.pid) return true;
    const b = bound(pid);
    return NET.peers.some(x => x.pid===pid && (!b || x.pk===b));
  };
  // Présence la plus récente annoncée pour cet identifiant (la dernière arrivée).
  const lastPeer = pid => { const { NET } = st(); const a = NET ? NET.peers.filter(p => p.pid===pid) : []; return a[a.length - 1] || null; };
  const hostPeer = () => {
    const { NET } = st();
    return NET && NET.peers.filter(p => p.host).sort((a, b) => ((b.ep || 0) - (a.ep || 0)) || (a.pid < b.pid ? -1 : 1))[0];
  };

  function onPresence(){
    const { NET, G } = st();
    const S = NET.ch.presenceState();
    // Toutes les présences, même si deux connexions annoncent le même identifiant (l'une peut être un intrus).
    NET.peers = [].concat(...Object.values(S).map(a => a.map(m => m && m.p))).filter(p => p && p.g===A.game && typeof p.pid==='string');
    NET.peers.forEach(p => { if(!NET.seen.includes(p.pid)) NET.seen.push(p.pid); });
    if(NET.host){
      if(G){
        // Un autre joueur a repris cette partie pendant notre absence : on redevient simple joueur.
        const ep = G.epoch || 0;
        // Seul un joueur de la partie (avec la clé retenue pour sa place) peut être un rival : pas un intrus.
        const rival = NET.peers.find(p => p.host && p.pid!==NET.pid && p.gid===G.gid && (!G.pks || (bound(p.pid) && p.pk===bound(p.pid)))
          && ((p.ep || 0) > ep || ((p.ep || 0)===ep && p.pid < NET.pid)));
        if(rival){ demote(); send('hello', { from:NET.pid }); pushPresence(); A.render(); return; }
        if(rebind(G)) return;
        // Un joueur remplacé par un bot qui revient reprend sa place.
        let ch = false;
        G.players.forEach(p => { if(p.sub && present(p.pid) && canReclaim(p)){ p.bot = false; p.sub = false; ch = true; } });
        if(ch){ A.changed(); return; }
      }
      pushPresence(); broadcastViews();
    } else {
      const h = hostPeer();
      if(h && st().V && h.gid!==st().V.gid){ A.set({ V:null, MODE:'lobby' }); if(A.resetUI) A.resetUI(); }
      if(h && h.gid && !st().V) send('hello', { from:NET.pid });
      pushPresence();
      watchHost();
    }
    A.render();
  }

  // Un joueur peut revenir avec une autre clé (onglet rouvert, clé perdue par le navigateur, clé
  // retenue trop tôt). Sans rien faire, il resterait « déconnecté » pour toujours et ne pourrait plus
  // lire ses vues. Si la clé retenue pour sa place n'est plus annoncée par personne pendant REBIND_MS
  // alors que ce joueur est là, on retient sa nouvelle clé. Un intrus ne peut donc pas voler la place
  // d'un joueur connecté (sa clé est toujours annoncée) ; au pire celle d'un absent, comme un bot.
  let rebindT = null;
  function rebind(G){
    const { NET } = st();
    if(!G.pks) return false;
    NET.mis = NET.mis || {};
    const now = Date.now(); let changed = false, wait = 0;
    G.players.forEach(pl => {
      const pid = pl.pid, b = bound(pid);
      if(!pid || pid===NET.pid || !b) return;
      const mine = NET.peers.filter(x => x.pid===pid);
      if(!mine.length || mine.some(x => x.pk===b)){ delete NET.mis[pid]; return; }
      if(!NET.mis[pid]){
        NET.mis[pid] = now;
        console.warn('Tablée : ' + pl.name + ' est revenu avec une autre clé de chiffrement ; nouvelle clé retenue dans ' + (REBIND_MS / 1000) + ' s s\'il ne reprend pas l\'ancienne.');
      }
      const left = NET.mis[pid] + REBIND_MS - now;
      if(left > 0){ wait = Math.max(wait, left); return; }
      const nk = mine[mine.length - 1].pk;
      if(typeof nk==='string') G.pks[pid] = nk; else delete G.pks[pid];
      delete NET.mis[pid]; changed = true;
      console.info('Tablée : nouvelle clé retenue pour ' + pl.name + '.');
    });
    clearTimeout(rebindT); rebindT = null;
    if(wait) rebindT = setTimeout(() => { const s = st(); if(s.NET===NET && NET.host && s.G) onPresence(); }, wait + 50);
    if(changed){
      G.players.forEach(p => { if(p.sub && present(p.pid) && canReclaim(p)){ p.bot = false; p.sub = false; } });
      A.changed();
    }
    return changed;
  }

  function demote(){
    const { NET } = st();
    NET.host = false; NET.pending = null;
    clearTimeout(saveT); saveT = null;
    A.set({ G:null, V:null, MODE:'multi' });
    A.scheduleBot();   // annule un tour de bot en attente (plus hôte, plus de bots à faire jouer)
    A.save();
  }

  /* ===== Reprise de la partie quand l'hôte part ===== */
  function watchHost(){
    const { NET, V } = st();
    const need = NET && !NET.host && V && NET.key && NET.status==='ok' && !hostPeer();
    if(!need){ clearTimeout(takeT); takeT = null; return; }
    if(takeT) return;
    takeT = setTimeout(() => { takeT = null; takeover(); }, TAKEOVER_MS);
  }

  async function takeover(){
    const { NET, V } = st();
    if(!NET || NET.host || !V || !NET.key || hostPeer()) return;
    // Le joueur présent au plus petit identifiant reprend ; les autres attendent son arrivée.
    const cands = NET.peers.filter(p => !p.host && p.gid===V.gid).map(p => p.pid).concat(NET.pid).sort();
    if(cands[0]!==NET.pid){ watchHost(); return; }
    const r = await load(NET);
    if(st().NET!==NET || NET.host || hostPeer()) return;
    const G = r && r.state;
    if(!G || r.gid!==V.gid || !Array.isArray(G.players) || !G.players.some(p => p.pid===NET.pid)){ NET.lost = true; A.render(); return; }
    NET.epoch = (r.epoch || 0) + 1;
    G.epoch = NET.epoch; G.key = NET.key;
    NET.host = true; NET.pending = null; NET.lastPres = '';
    // Les joueurs absents (dont l'ancien hôte) sont remplacés par un bot jusqu'à leur retour.
    G.players.forEach(p => { if(!p.bot && p.pid && !present(p.pid) && canReclaim(p)){ p.bot = true; p.sub = true; } });
    A.set({ G, V:null, MODE:'multi' });
    if(A.resetUI) A.resetUI();
    if(A.onTakeover) A.onTakeover();
    pushPresence(true);
    persist(true);
    A.changed();
  }

  /* ===== Sauvegarde en base ===== */
  async function load(NET){
    if(!NET.sb || !NET.key) return null;
    try{
      const { data, error } = await NET.sb.rpc('room_load', { p_game:A.game, p_code:NET.code, p_secret:NET.key });
      if(error){ console.warn('Tablée : lecture de la sauvegarde impossible', error.message); return null; }
      return data || null;
    }catch(e){ return null; }
  }

  function persist(force){
    const { NET, G } = st();
    if(!NET || !NET.host || !G || !NET.sb || noDb) return;
    if(!G.key) G.key = NET.key;
    const tag = G.gid + ':' + G.ver + ':' + (G.epoch || 0);
    if(!force && tag===saved) return;
    if(saveT) return;   // une sauvegarde est déjà prévue : elle prendra l'état le plus récent
    saveT = setTimeout(() => {
      saveT = null;
      const s = st();
      if(s.NET!==NET || !NET.host || !s.G) return;
      const g = s.G, t = g.gid + ':' + g.ver + ':' + (g.epoch || 0);
      saveAt = Date.now(); saved = t;
      NET.sb.rpc('room_save', { p_game:A.game, p_code:NET.code, p_secret:NET.key, p_gid:g.gid, p_epoch:g.epoch || 0, p_state:g })
        .then(({ data, error }) => {
          if(error){
            NET.saveErr = error.message; console.warn('Tablée : sauvegarde impossible', error.message);
            // Fonction absente (SQL pas encore lancé) : on joue sans sauvegarde, sans réessayer.
            if(error.code==='PGRST202' || /room_save/.test(error.message || '')) noDb = true;
            return;
          }
          NET.saveErr = null;
          // Une version plus récente de cette partie existe (reprise par un autre joueur) : on rend la main.
          if(data==='stale' && st().NET===NET && NET.host){ demote(); send('hello', { from:NET.pid }); pushPresence(); A.render(); }
        }, () => {});
    }, Math.max(0, saveAt + SAVE_MS - Date.now()));
  }

  /* ===== Hôte : vues et actions ===== */
  function lobbySeats(){
    const { NET } = st();
    if(!NET) return [];
    const humans = [{ name:cleanNick(NET.nick), pid:NET.pid, pk:NET.K ? NET.K.pub : null }].concat(
      NET.seen.filter(pid => pid!==NET.pid).map(pid => lastPeer(pid)).filter(p => p && !p.host)
        .map(p => ({ name:cleanNick(p.nick), pid:p.pid, pk:typeof p.pk==='string' ? p.pk : null })));
    const h = humans.slice(0, A.maxPlayers);
    const nb = Math.max(0, Math.min(NET.bots, A.maxPlayers - h.length));
    return h.concat(A.bots.slice(0, nb).map(b => ({ name:b, bot:true })));
  }

  function startOnline(){
    const { NET } = st();
    const all = lobbySeats();
    if(all.length < 2) return;
    // La clé publique de chaque place est retenue : seules ses actions seront acceptées.
    const pks = {};
    const seats = all.map(s => { if(s.pid && s.pk) pks[s.pid] = s.pk; const c = Object.assign({}, s); delete c.pk; return c; });
    const G = A.newGame(seats);
    G.gid = rid(); G.key = NET.key; G.epoch = NET.epoch || 0; G.pks = pks;
    A.set({ G, MODE:'multi' });
    if(A.resetUI) A.resetUI();
    pushPresence(); A.changed();
  }

  function sendView(pid, err){
    const { NET, G } = st();
    if(!NET || !NET.host || !G) return;
    const i = G.players.findIndex(p => p.pid===pid);
    const head = { to:pid, gid:G.gid, e:G.epoch || 0 };
    if(i < 0){ later(() => send('view', Object.assign(head, { v:null, err:null, k:null }))); return; }
    // La vue est calculée tout de suite (état du moment), puis chiffrée pour ce seul joueur.
    const body = { v:A.engine.view(G, i), err:err || null, k:NET.key };
    const pub = keyOf(pid);
    later(async () => {
      if(st().NET!==NET) return;
      const box = NET.K && pub ? await seal(NET.K, pub, body, 'v:' + pid) : null;
      if(st().NET!==NET) return;
      if(box) send('view', Object.assign(head, { hp:NET.K.pub, box }));
      else send('view', Object.assign(head, body));   // joueur (ou hôte) sans chiffrement : en clair, comme avant
    });
  }
  // Clé publique d'un joueur : celle retenue au départ (G.pks) ; pour une partie commencée avant
  // ce correctif (sans G.pks), celle de sa présence.
  function keyOf(pid){
    const { G } = st();
    if(!G || !G.pks) return peerKey(pid);
    // Joueur dont la clé n'était pas encore annoncée au départ : on retient la première vue.
    if(!bound(pid) && G.players.some(p => p.pid===pid && !p.bot)){ const k = peerKey(pid); if(k){ G.pks[pid] = k; A.save(); } }
    return bound(pid);
  }
  function peerKey(pid){ const { NET } = st(); const p = NET && NET.peers.find(x => x.pid===pid && typeof x.pk==='string'); return p ? p.pk : null; }
  function broadcastViews(){
    const { NET, G } = st();
    if(!NET || !G) return;
    G.players.forEach(p => { if(p.pid && p.pid!==NET.pid && present(p.pid)) sendView(p.pid); });
    persist();
  }

  function onView(m){
    const { NET } = st();
    if(!m || m.to!==NET.pid) return;
    if(m.box){
      later(async () => {
        if(st().NET!==NET) return;
        const d = NET.K ? await unseal(NET.K, m.hp, m.box, 'v:' + NET.pid) : null;
        if(!d){
          // L'hôte chiffre pour une autre clé que la nôtre : il retiendra la nouvelle d'ici quelques secondes.
          if(!NET.warnedBox){ NET.warnedBox = true; console.warn('Tablée : vue de l\'hôte illisible avec la clé de cet onglet (' + (NET.K ? 'clé différente' : 'pas de clé') + ') ; en attente de l\'hôte…'); }
          return;
        }
        NET.warnedBox = false;
        if(st().NET!==NET) return;
        // Seul un vrai hôte connaît le secret du salon : une vue signée d'un autre secret est d'un intrus.
        if(NET.key && d.k && d.k!==NET.key) return;
        if(d.k) NET.hp = m.hp;
        showView({ to:m.to, gid:m.gid, e:m.e, v:d.v, err:d.err, k:d.k });
      });
      return;
    }
    // Vue en clair : acceptée seulement si l'un de nous deux n'a pas le chiffrement.
    const h = hostPeer();
    if(m.v && NET.K && h && typeof h.pk==='string') return;
    if(NET.key && m.k && m.k!==NET.key) return;
    later(() => { if(st().NET===NET) showView(m); });
  }

  function showView(m){
    const { NET } = st();
    if(m.v && unsafe(m.v)){ console.warn('Tablée : vue refusée (contenu suspect)'); return; }
    const e = m.e || 0;
    if(e < (NET.epoch || 0)) return;            // message d'un ancien hôte
    const newer = e > (NET.epoch || 0);
    let dirty = false;
    if(newer){ NET.epoch = e; dirty = true; }
    if(m.k && m.k!==NET.key){ NET.key = m.k; dirty = true; }
    if(!m.v){ NET.full = true; A.render(); return; }
    let V = st().V;
    if(!newer && V && V.gid===m.gid && m.v.ver < V.ver) return;
    if(!V || V.gid!==m.gid || m.v.ver!==V.ver || m.err) NET.pending = null;
    V = Object.assign(m.v, { gid:m.gid });
    NET.lost = false;
    A.set({ V, MODE:'multi' });
    if(dirty) A.save();
    pushPresence();
    watchHost();
    A.onView(m.err || null);
  }

  function onAct(m){
    const { NET } = st();
    if(!NET.host || !m || typeof m.from!=='string') return;
    const b = keyOf(m.from);
    if(m.box){
      if(!b) return;
      later(async () => {
        if(st().NET!==NET || !NET.host || !NET.K) return;
        // Déchiffrable seulement avec la clé du joueur assis à cette place : personne ne peut jouer à sa place.
        const d = await unseal(NET.K, b, m.box, 'a:' + m.from);
        if(d && st().NET===NET) applyAct({ from:m.from, a:d.a, ver:d.ver });
      });
    } else if(!b) applyAct(m);   // joueur sans chiffrement : en clair, comme avant
  }

  function applyAct(m){
    const { NET, G } = st();
    if(!NET.host || !G || !m) return;
    const i = G.players.findIndex(p => p.pid===m.from && !p.bot);
    if(i < 0 || !m.a || (A.ignoreAct && A.ignoreAct(m.a))) return;
    if(m.ver!==G.ver && !(A.skipVersion && A.skipVersion(m.a))){ sendView(m.from); return; }
    const err = A.engine.apply(G, i, m.a);
    if(err){ sendView(m.from, err); return; }
    A.changed();
  }

  setInterval(() => { // renvoi d'une action restée sans réponse
    const { NET, V } = st();
    if(NET && !NET.srv && !NET.host && NET.pending && V){
      if(V.ver!==NET.pending.ver){ NET.pending = null; if(A.renderOnAck!==false) A.render(); return; }
      if(Date.now() - NET.pending.at > RESEND_MS){ NET.pending.at = Date.now(); sendAct(); }
    }
  }, 800);

  /* ===== Chat (shared/chat.js) =====
     Sans serveur, les messages passent par le canal du salon, en clair (comme la présence) :
     ils ne sont lus que par les joueurs connectés à ce moment (pas d'historique pour qui arrive).
     Chaque navigateur nettoie le texte et ignore un joueur qui envoie trop de messages. */
  const chatSeen = new Map();   // pid → heures des derniers messages reçus
  function chat(text){
    const { NET } = st();
    const C = window.TableeChat;
    if(!NET || NET.status!=='ok' || !C) return;
    const t = C.clean(text);
    if(!t) return;
    const m = { pid:NET.pid, nick:cleanNick(NET.nick), text:t, id:rid() + rid(), at:Date.now() };
    send('chat', m);
    C.receive(m);   // le canal ne renvoie pas nos propres messages
  }
  function onChat(m){
    const { NET } = st();
    const C = window.TableeChat;
    if(!C || !m || typeof m.pid!=='string' || typeof m.text!=='string' || typeof m.id!=='string' || m.pid===NET.pid) return;
    // Seulement d'un joueur présent dans le salon, avec le pseudo que sa présence annonce.
    const p = lastPeer(m.pid);
    if(!p) return;
    const now = Date.now(), a = (chatSeen.get(m.pid) || []).filter(x => now - x < 10000);
    if(a.length >= 6) return;
    a.push(now); chatSeen.set(m.pid, a);
    const t = C.clean(m.text);
    if(t) C.receive({ pid:m.pid, nick:cleanNick(p.nick), text:t, id:m.id.slice(0, 40), at:now });
  }

  function botify(i){
    const { G } = st();
    if(!G || !G.players[i] || G.players[i].bot) return;
    G.players[i].bot = true; G.players[i].sub = true;
    A.changed();
  }

  // Place du joueur dans la partie : 0 en solo, sa propre place en ligne (l'hôte n'est pas toujours le premier).
  function seat(){
    const { NET, G, MODE } = st();
    if(MODE==='solo' || !NET || !G) return 0;
    const i = G.players.findIndex(p => p.pid===NET.pid);
    return i < 0 ? 0 : i;
  }

  return { open, leave, record, send, sendAct, pushPresence, present, hostPeer, lobbySeats, startOnline,
           sendView, broadcastViews, botify, seat, chat, pause };
}

/* ===== Choix du mode : serveur de jeu ou navigateur =====
   Si shared/config.js donne l'adresse d'un serveur de jeu (gameServer) et que shared/net-server.js est
   chargé, les parties passent par le serveur. Sinon, ou si le serveur ne répond pas, ou si le salon
   rejoint a été créé en mode navigateur, on joue comme avant (hôte dans le navigateur).
   Un invité passé en mode navigateur et qui n'y trouve pas d'hôte réessaie le serveur de temps en temps :
   sinon, une connexion lente ou un salon ouvert une seconde trop tard le laissait attendre pour toujours,
   dans un autre « monde » que son hôte. */
const RETRY_MS = 4000, RETRY_MAX = 20000;
const API = ['open', 'leave', 'record', 'send', 'sendAct', 'pushPresence', 'present', 'hostPeer', 'lobbySeats',
             'startOnline', 'sendView', 'broadcastViews', 'botify', 'seat', 'chat'];
function create(A){
  const local = createLocal(A);
  const S = window.TableeServerNet;
  const remote = S && S.enabled() ? S.create(A, rec => { cur = local; local.open(Object.assign({}, rec, { srv:false })); seek(); }) : null;
  let cur = local, seekT = null, seeks = 0;
  // Invité sans hôte en mode navigateur : nouvel essai sur le serveur (4 s, 8 s, 12 s… jusqu'à 20 s d'écart).
  function seek(){
    clearTimeout(seekT); seekT = null;
    const { NET } = A.get();
    if(!remote || !NET || NET.host) return;
    const alone = () => { const s = A.get(); return cur===local && s.NET===NET && !NET.host && !NET.full && !s.V && !local.hostPeer(); };
    seekT = setTimeout(async () => {
      seekT = null;
      if(cur!==local || A.get().NET!==NET || NET.host) return;
      if(!alone()) return seek();   // hôte trouvé : on revérifie plus tard, au cas où il partirait
      seeks++;
      const rec = Object.assign(local.record(), { noServer:NET.noServer });
      delete rec.srv;
      await local.pause();
      if(cur!==local || A.get().NET!==NET) return;   // le joueur a quitté entre-temps
      cur = remote; remote.open(rec);
    }, Math.min(RETRY_MAX, RETRY_MS * (seeks + 1)));
  }
  const api = {};
  API.forEach(k => { api[k] = (...x) => cur[k](...x); });
  api.open = rec => {
    seeks = 0;
    cur = remote && rec.srv!==false ? remote : local;
    cur.open(rec);
    if(cur===local) seek();
  };
  api.record = () => Object.assign(cur.record(), cur===local ? { srv:false } : {});
  api.server = () => cur===remote;
  // Chat du salon : la bulle (shared/chat.js) suit le salon ouvert dans cette page.
  if(window.TableeChat) window.TableeChat.attach({ game:A.game, get:() => A.get(), send:t => api.chat(t) });
  return api;
}

window.TableeNet = { create };
})();
