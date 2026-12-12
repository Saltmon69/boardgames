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

const rid = () => Math.random().toString(36).slice(2, 10);
const TAKEOVER_MS = 9000;   // absence de l'hôte avant reprise (laisse le temps à un simple rechargement)
const SAVE_MS = 900;        // au plus une sauvegarde en base toutes les 0,9 s
const RESEND_MS = 2500;     // renvoi d'une action restée sans réponse

function makeClient(){
  if(window.Tablee && window.Tablee.client){
    const c = window.Tablee.client();
    if(c) return { sb:c, shared:true };
  }
  const C = window.TABLEE_CONFIG;
  if(!C || !C.supabaseUrl || !C.supabaseKey || !window.supabase) return null;
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey,
    { auth:{ persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:'tablee-rt-' + rid() } });
  return { sb, shared:false };
}

function create(A){
  const extras = A.extras || {};
  const canReclaim = A.canReclaim || (() => true);
  const st = () => A.get();
  let saveT = null, saveAt = 0, saved = '', takeT = null, noDb = false;

  /* ===== Ouvrir / quitter un salon ===== */
  function open(rec){
    const NET = { code:rec.code, pid:rec.pid || rid() + rid(), nick:rec.nick || 'Joueur', host:!!rec.host, bots:rec.bots ?? 0,
                  key:rec.key || null, epoch:rec.epoch || 0,
                  sb:null, ch:null, shared:false, peers:[], seen:[], pending:null, lastPres:'', status:'connexion', lost:false };
    for(const k in extras) NET[k] = extras[k](rec);
    const G = rec.host ? (rec.G || null) : null;
    if(NET.host){
      NET.key = NET.key || (G && G.key) || rid() + rid() + rid();
      if(G){ G.key = NET.key; NET.epoch = Math.max(NET.epoch, G.epoch || 0); G.epoch = NET.epoch; }
    }
    A.set({ NET, G, V:null, MODE:G ? 'multi' : 'lobby' });
    saved = '';
    A.save();
    const c = makeClient();
    if(!c){ NET.status = 'erreur'; A.render(); return; }
    NET.sb = c.sb; NET.shared = c.shared;
    const ch = c.sb.channel(A.game + '-' + NET.code.toLowerCase(), { config:{ presence:{ key:NET.pid }, broadcast:{ self:false } } });
    NET.ch = ch;
    const cur = () => st().NET === NET;
    ch.on('presence', { event:'sync' }, () => { if(cur()) onPresence(); });
    ch.on('broadcast', { event:'view' }, ({ payload }) => { if(cur()) onView(payload); });
    ch.on('broadcast', { event:'act' }, ({ payload }) => { if(cur()) onAct(payload); });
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
        go();
        if(st().G) A.scheduleBot();
      });
    } else go();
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

  // Ce qu'un jeu garde en sessionStorage pour retrouver sa place après un rechargement.
  function record(){
    const { NET, G } = st();
    const r = { code:NET.code, pid:NET.pid, nick:NET.nick, host:NET.host, bots:NET.bots, key:NET.key, epoch:NET.epoch, G:NET.host ? G : null };
    for(const k in extras) r[k] = NET[k];
    return r;
  }

  /* ===== Messages ===== */
  function send(event, payload){
    const { NET } = st();
    if(NET && NET.ch && NET.status==='ok') NET.ch.send({ type:'broadcast', event, payload }).catch(() => {});
  }
  function sendAct(){ const { NET } = st(); if(NET && NET.pending) send('act', { from:NET.pid, a:NET.pending.a, ver:NET.pending.ver }); }

  function pushPresence(force){
    const { NET, G, V } = st();
    if(!NET || NET.status!=='ok') return;
    const p = { g:A.game, pid:NET.pid, nick:NET.nick, host:NET.host };
    if(NET.host){
      p.gid = G ? G.gid : null; p.ep = G ? (G.epoch || 0) : NET.epoch;
      p.lobby = lobbySeats().map(s => s.name);
      for(const k in extras) p[k] = NET[k];
    } else if(V) p.gid = V.gid;   // sert à choisir qui reprend la partie si l'hôte part
    const j = JSON.stringify(p);
    if(!force && j===NET.lastPres) return;
    NET.lastPres = j; NET.ch.track({ p }).catch(() => {});
  }

  const present = pid => { const { NET } = st(); return !!NET && (pid===NET.pid || NET.peers.some(x => x.pid===pid)); };
  const hostPeer = () => {
    const { NET } = st();
    return NET && NET.peers.filter(p => p.host).sort((a, b) => ((b.ep || 0) - (a.ep || 0)) || (a.pid < b.pid ? -1 : 1))[0];
  };

  function onPresence(){
    const { NET, G } = st();
    const S = NET.ch.presenceState();
    NET.peers = Object.values(S).map(a => (a[a.length-1] || {}).p).filter(p => p && p.g===A.game && typeof p.pid==='string');
    NET.peers.forEach(p => { if(!NET.seen.includes(p.pid)) NET.seen.push(p.pid); });
    if(NET.host){
      if(G){
        // Un autre joueur a repris cette partie pendant notre absence : on redevient simple joueur.
        const ep = G.epoch || 0;
        const rival = NET.peers.find(p => p.host && p.pid!==NET.pid && p.gid===G.gid && ((p.ep || 0) > ep || ((p.ep || 0)===ep && p.pid < NET.pid)));
        if(rival){ demote(); send('hello', { from:NET.pid }); pushPresence(); A.render(); return; }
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
    const humans = [{ name:NET.nick, pid:NET.pid }].concat(
      NET.seen.filter(pid => pid!==NET.pid).map(pid => NET.peers.find(p => p.pid===pid && !p.host)).filter(Boolean)
        .map(p => ({ name:String(p.nick || 'Joueur').slice(0, 20), pid:p.pid })));
    const h = humans.slice(0, A.maxPlayers);
    const nb = Math.max(0, Math.min(NET.bots, A.maxPlayers - h.length));
    return h.concat(A.bots.slice(0, nb).map(b => ({ name:b, bot:true })));
  }

  function startOnline(){
    const { NET } = st();
    const seats = lobbySeats();
    if(seats.length < 2) return;
    const G = A.newGame(seats);
    G.gid = rid(); G.key = NET.key; G.epoch = NET.epoch || 0;
    A.set({ G, MODE:'multi' });
    if(A.resetUI) A.resetUI();
    pushPresence(); A.changed();
  }

  function sendView(pid, err){
    const { NET, G } = st();
    if(!NET || !NET.host || !G) return;
    const i = G.players.findIndex(p => p.pid===pid);
    send('view', { to:pid, gid:G.gid, v:i >= 0 ? A.engine.view(G, i) : null, err:err || null, k:i >= 0 ? NET.key : null, e:G.epoch || 0 });
  }
  function broadcastViews(){
    const { NET, G } = st();
    if(!NET || !G) return;
    G.players.forEach(p => { if(p.pid && p.pid!==NET.pid && present(p.pid)) sendView(p.pid); });
    persist();
  }

  function onView(m){
    const { NET } = st();
    if(!m || m.to!==NET.pid) return;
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
    if(NET && !NET.host && NET.pending && V){
      if(V.ver!==NET.pending.ver){ NET.pending = null; if(A.renderOnAck!==false) A.render(); return; }
      if(Date.now() - NET.pending.at > RESEND_MS){ NET.pending.at = Date.now(); sendAct(); }
    }
  }, 800);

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
           sendView, broadcastViews, botify, seat };
}

window.TableeNet = { create };
})();
