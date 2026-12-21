// Tablée : le multijoueur en ligne par le serveur de jeu (server/ dans le dépôt).
//
// Même rôle et même interface que shared/net.js, mais l'état complet de la partie reste sur
// le serveur : il applique les règles, fait jouer les bots et envoie à chacun sa propre vue.
// Aucun navigateur ne voit plus les mains des autres, et un intrus ne peut rien faire.
//
// Le joueur qui crée le salon en est le « chef de salle » (NET.lead) : il règle les bots et lance
// la partie, comme l'hôte avant. NET.host reste faux : aucun navigateur ne calcule la partie.
//
// Utilisé par shared/net.js quand shared/config.js donne l'adresse du serveur (gameServer).
// Si le serveur ne répond pas, ou si le salon rejoint n'existe pas sur le serveur, le jeu
// revient tout seul au mode navigateur (shared/net.js).
(function(){
'use strict';

const { rid, newCode, ss } = window.TableeUtil;   // shared/util.js
const FIRST_MS = 4000;     // délai de la toute première connexion avant de revenir au mode navigateur
const JOIN_MS = 8000;      // le même délai pour un invité : son hôte est sans doute sur le serveur, on insiste
const TOKEN_MS = 2500;     // attente du jeton du compte : au-delà, on entre dans le salon en invité plutôt que de rester dehors
const RESEND_MS = 2500;    // renvoi d'une action restée sans réponse
// Adresse du serveur : shared/config.js (gameServer), ou, pour tester sans toucher au dépôt,
// localStorage « tablee.gameServer » (« off » : mode navigateur forcé). Dans la console du navigateur :
//   localStorage.setItem('tablee.gameServer', 'ws://localhost:8787/ws')
function url(){
  let o = null;
  try{ o = localStorage.getItem('tablee.gameServer'); }catch(e){}
  if(o==='off') return '';
  if(o && /^wss?:\/\//.test(o)) return o.trim();
  const c = window.TABLEE_CONFIG;
  return c && typeof c.gameServer==='string' ? c.gameServer.trim() : '';
}
const secret = () => { const a = new Uint8Array(24); crypto.getRandomValues(a); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); };

// Jeton du compte Tablée (s'il y a une session) : le serveur le vérifie pour lier la place au compte.
async function token(){
  try{
    const sb = window.Tablee && window.Tablee.client && window.Tablee.client();
    if(!sb) return null;
    const { data } = await sb.auth.getSession();
    return data && data.session ? data.session.access_token : null;
  }catch(e){ return null; }
}

// La « partie rapide » (shared/lobby.js) recharge la page avec ?create=CODE et laisse ici une marque :
// le salon créé sera public. La marque ne sert qu'une fois.
function takePub(game, code){
  const k = 'tablee.pub', v = ss(k);
  if(v!==game + '-' + code) return false;
  ss(k, null);
  return true;
}
let active = null;   // salon ouvert dans cette page (pour shared/lobby.js)

// fallback(rec) : appelé quand il faut jouer ce salon en mode navigateur.
// rec.noServer dit pourquoi : 'down' (serveur injoignable) ou 'unknown' (il ne connaît pas ce salon).
function create(A, fallback){
  const extras = A.extras || {};
  const st = () => A.get();
  let ws = null, retryT = null, firstT = null, tries = 0;

  function open(rec){
    const NET = { code:rec.code, pid:rec.pid || rid() + rid(), nick:rec.nick || 'Joueur', host:false,
                  lead:!!(rec.host || rec.lead), bots:rec.bots ?? 0, srv:true, sec:rec.sec || secret(),
                  resume:!!rec.srv, create:!!rec.host && !rec.srv, welcomed:false,
                  pub:!!rec.pub || (!!rec.host && !rec.srv && takePub(A.game, rec.code)),
                  room:null, pending:null, status:'connexion', full:false, lost:false, noServer:rec.noServer || '' };
    for(const k in extras) NET[k] = extras[k](rec);
    A.set({ NET, G:null, V:null, MODE:'lobby' });
    A.save();
    active = ctl;
    tries = 0;
    connect(NET, rec);
    A.render();
  }

  function connect(NET, rec){
    clearTimeout(retryT); retryT = null;
    let sock;
    try{ sock = new WebSocket(url()); }
    catch(e){ return giveUp(NET, rec, true); }
    ws = sock;
    const cur = () => st().NET===NET && ws===sock;
    // Première connexion trop lente : on joue en mode navigateur (sauf pour reprendre une partie du serveur).
    if(!NET.welcomed && !NET.resume){
      clearTimeout(firstT);
      firstT = setTimeout(() => { if(cur() && !NET.welcomed) giveUp(NET, rec, true); }, NET.create ? FIRST_MS : JOIN_MS);
    }
    sock.onopen = async () => {
      const tk = await Promise.race([token(), new Promise(r => setTimeout(r, TOKEN_MS, null))]);
      if(!cur()) return;
      const o = {};
      for(const k in extras) o[k] = NET[k];
      put({ t:'hello', game:A.game, code:NET.code, pid:NET.pid, secret:NET.sec, nick:NET.nick, token:tk,
            create:NET.create, bots:NET.bots, opts:o, pub:NET.pub });
    };
    sock.onmessage = e => {
      if(!cur()) return;
      let m; try{ m = JSON.parse(e.data); }catch(x){ return; }
      if(m && typeof m.t==='string') onMsg(NET, rec, m);
    };
    sock.onclose = () => {
      if(!cur()) return;
      ws = null;
      if(NET.gone) return;
      if(!NET.welcomed && !NET.resume) return giveUp(NET, rec, true);
      // Coupure : on se reconnecte (1 s, 2 s, 4 s… jusqu'à 15 s entre deux essais).
      NET.status = 'connexion'; A.render();
      const wait = Math.min(15000, 1000 * Math.pow(2, Math.min(tries++, 4)));
      retryT = setTimeout(() => { if(st().NET===NET) connect(NET, rec); }, wait);
    };
  }

  // Le serveur ne peut pas accueillir ce salon : retour au mode navigateur.
  function giveUp(NET, rec, down){
    if(st().NET!==NET || NET.welcomed) return;
    NET.gone = true;
    clearTimeout(firstT); clearTimeout(retryT);
    if(ws){ const s = ws; ws = null; try{ s.close(); }catch(e){} }
    if(NET.resume){
      // Partie du serveur introuvable (serveur réinitialisé) : retour au menu.
      console.warn('Tablée : cette partie n\'existe plus sur le serveur.');
      return leave();
    }
    console.info('Tablée : ' + (down ? 'serveur de jeu injoignable' : 'salon inconnu du serveur de jeu') + ', partie en mode navigateur.');
    fallback(Object.assign({}, rec, { code:NET.code, pid:NET.pid, sec:NET.sec, noServer:down ? 'down' : 'unknown' }));
  }

  function put(obj){ if(ws && ws.readyState===1) ws.send(JSON.stringify(obj)); }

  function onMsg(NET, rec, m){
    switch(m.t){
      case 'welcome':
        NET.welcomed = true; NET.noServer = ''; NET.resume = true; NET.create = false; NET.status = 'ok'; tries = 0;
        clearTimeout(firstT);
        A.save(); A.render();
        return;
      case 'nope': return giveUp(NET, rec);
      case 'taken-code':
        // Code déjà pris sur le serveur : nouveau code, nouvelle connexion.
        NET.code = newCode(); NET.resume = false; A.save(); A.render();
        if(ws){ const s = ws; ws = null; try{ s.close(); }catch(e){} }
        clearTimeout(retryT);
        setTimeout(() => { if(st().NET===NET) connect(NET, rec); }, 50);
        return;
      case 'refused':
        if(m.why==='full' || m.why==='taken'){ NET.full = true; NET.status = 'ok'; NET.gone = true; clearTimeout(firstT); A.render(); return; }
        return giveUp(NET, rec);
      case 'bye':
        if(m.why==='replaced'){ NET.gone = true; NET.status = 'erreur'; console.warn('Tablée : cette partie a été ouverte dans un autre onglet.'); A.render(); }
        return;
      case 'full': NET.full = true; A.render(); return;
      case 'room': return onRoom(NET, m);
      case 'view': return onView(NET, m);
      // Chat du salon (shared/chat.js) : le serveur a déjà nettoyé le texte et appliqué l'anti-spam.
      case 'chat': if(window.TableeChat) window.TableeChat.receive(m); return;
      case 'chat-log': if(window.TableeChat && Array.isArray(m.list)) window.TableeChat.receiveLog(m.list); return;
      case 'chat-slow': if(window.TableeChat) window.TableeChat.slow(); return;
    }
  }

  function onRoom(NET, m){
    NET.room = m;
    const was = NET.lead;
    NET.lead = m.lead===NET.pid;
    // Les réglages du salon viennent du chef de salle ; les autres (et un nouveau chef) les reprennent.
    if(!NET.lead || !was){
      NET.bots = m.bots ?? NET.bots;
      NET.pub = !!m.pub;
      if(m.opts) for(const k in extras) if(k in m.opts) NET[k] = m.opts[k];
    }
    const { V } = st();
    if(V && m.gid!==V.gid){ A.set({ V:null, MODE:'lobby' }); if(A.resetUI) A.resetUI(); }
    if(was!==NET.lead) A.save();
    A.render();
  }

  function onView(NET, m){
    if(!m.v){ NET.full = true; A.render(); return; }
    let V = st().V;
    if(V && V.gid===m.gid && m.v.ver < V.ver) return;
    if(!V || V.gid!==m.gid || m.v.ver!==V.ver || m.err) NET.pending = null;
    V = Object.assign(m.v, { gid:m.gid });
    NET.lost = false; NET.full = false;
    A.set({ V, MODE:'multi' });
    A.onView(m.err || null);
    // Partie finie : le serveur l'a comptée dans les profils, on affiche les succès débloqués.
    if(V.phase==='over' && window.TableeStats) window.TableeStats.online(m.gid);
  }

  function leave(){
    const { NET } = st();
    if(NET){ NET.gone = true; put({ t:'leave' }); }
    clearTimeout(retryT); clearTimeout(firstT);
    if(ws){ const s = ws; ws = null; try{ s.close(1000); }catch(e){} }
    A.set({ NET:null, G:null, V:null, MODE:'menu' });
    if(A.onLeave) A.onLeave();
    A.render();
  }

  function record(){
    const { NET } = st();
    const r = { code:NET.code, pid:NET.pid, nick:NET.nick, host:false, lead:NET.lead, bots:NET.bots, srv:true, sec:NET.sec, pub:NET.pub, G:null };
    // Tant que le serveur n'a pas accueilli le joueur, un rechargement doit refaire la première connexion
    // (créer ou rejoindre le salon), et non reprendre une place que le serveur ne connaît pas.
    if(!NET.resume){ delete r.srv; if(NET.create) r.host = true; }
    for(const k in extras) r[k] = NET[k];
    return r;
  }

  function sendAct(){
    const { NET } = st();
    if(NET && NET.pending) put({ t:'act', a:NET.pending.a, ver:NET.pending.ver });
  }

  // Le chef de salle envoie ses réglages (bots, niveau…) et dit s'il est revenu au salon d'attente.
  function pushPresence(){
    const { NET, MODE } = st();
    if(!NET || !NET.lead || NET.status!=='ok') return;
    const o = {};
    for(const k in extras) o[k] = NET[k];
    put({ t:'lobby', bots:NET.bots, opts:o, inLobby:MODE==='lobby', pub:!!NET.pub });
  }

  // Pour shared/lobby.js : la case « Salon public » du salon d'attente.
  const ctl = {
    info(){
      const { NET, MODE } = st();
      if(!NET || !NET.srv || NET.gone || active!==ctl) return null;
      return { lead:!!NET.lead, ok:NET.status==='ok', lobby:MODE==='lobby', pub:!!NET.pub };
    },
    // Invité sans hôte : ce que le salon lui explique en attendant.
    waiting(){
      const { NET } = st();
      if(!NET || NET.host || !NET.noServer) return '';
      return NET.noServer==='unknown'
        ? 'Ce salon n\'est pas encore ouvert, nouvel essai automatique… Vérifiez le code, et que votre ami est bien sur la page du salon.'
        : 'Votre navigateur n\'arrive pas à joindre le serveur de jeu, nouvel essai automatique… Si ça dure, désactivez le bloqueur de publicité sur ce site ou changez de réseau.';
    },
    setPublic(b){
      const { NET } = st();
      if(!NET || !NET.srv || !NET.lead) return;
      NET.pub = !!b; A.save(); pushPresence(); A.render();
    }
  };

  const present = pid => { const { NET } = st(); return !!NET && (pid===NET.pid || !!(NET.room && NET.room.peers.some(p => p.pid===pid))); };

  // Ce que la page du jeu attend de « l'hôte » : son pseudo, les places du salon, la partie en cours.
  function hostPeer(){
    const { NET } = st();
    if(!NET || NET.status!=='ok' || !NET.room) return null;
    const r = NET.room, p = { pid:r.lead, nick:r.leadNick, host:true, gid:r.gid, lobby:r.seats.map(s => s.name) };
    if(r.opts) for(const k in extras) if(k in r.opts) p[k] = r.opts[k];
    return p;
  }

  function lobbySeats(){
    const { NET } = st();
    if(!NET) return [];
    if(!NET.room) return [{ name:NET.nick, pid:NET.pid }];
    // Le nombre de bots affiché suit tout de suite le bouton du chef de salle.
    const h = NET.room.seats.filter(s => !s.bot), nb = Math.max(0, Math.min(NET.bots, A.maxPlayers - h.length));
    return h.concat(A.bots.slice(0, nb).map(b => ({ name:b, bot:true })));
  }

  function startOnline(){
    const { NET } = st();
    if(!NET || !NET.lead) return;
    pushPresence();
    put({ t:'start' });
  }

  function botify(i){ put({ t:'botify', i }); }
  function chat(text){ const { NET } = st(); if(NET && NET.status==='ok') put({ t:'chat', text:String(text) }); }
  function seat(){ const { V } = st(); return V ? V.me : 0; }

  setInterval(() => { // renvoi d'une action restée sans réponse
    const { NET, V } = st();
    if(NET && NET.srv && NET.pending && V){
      if(V.ver!==NET.pending.ver){ NET.pending = null; if(A.renderOnAck!==false) A.render(); return; }
      if(Date.now() - NET.pending.at > RESEND_MS){ NET.pending.at = Date.now(); sendAct(); }
    }
  }, 800);

  const none = () => {};
  return { open, leave, record, send:none, sendAct, pushPresence, present, hostPeer, lobbySeats, startOnline,
           sendView:none, broadcastViews:none, botify, seat, chat };
}

window.TableeServerNet = {
  enabled:() => !!url() && typeof WebSocket!=='undefined', create, url,
  // Salon du serveur ouvert dans cette page : { lead, ok, lobby, pub }, ou null.
  current:() => active ? active.info() : null,
  waiting:() => active ? active.waiting() : '',
  setPublic:b => { if(active) active.setPublic(b); }
};
})();
