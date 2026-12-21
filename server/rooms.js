// Les salons du serveur : qui est là, qui mène le salon, l'état complet de la partie.
//
// Le serveur remplace l'« hôte » du mode navigateur : il garde l'état complet de la partie,
// applique les règles (engine.js), fait jouer les bots et envoie à chaque joueur SA vue.
// Personne d'autre que le serveur ne voit les mains cachées.
//
// Le « chef de salle » (le joueur qui a créé le salon) règle les bots et lance la partie,
// comme l'hôte avant. S'il part, un autre joueur présent prend le relais.
'use strict';
const crypto = require('crypto');

const LEAD_MS = 20000;        // chef de salle absent depuis 20 s : un autre joueur prend le relais
const AUTOBOT_MS = +(process.env.AUTOBOT_MS || 60000);   // joueur absent depuis 60 s en pleine partie : un bot le remplace
const BOT_SPEED = +(process.env.BOT_SPEED || 1);         // < 1 : bots plus rapides (tests et stress tests seulement)
const NEXT_MS = 4000;         // entre deux manches, sans chef de salle connecté : manche suivante lancée au bout de 4 s
const IDLE_LOBBY_MS = 15 * 60000;   // salon vide (pas de partie) effacé après 15 min
const IDLE_GAME_MS = 3 * 3600000;   // partie sans aucun joueur connecté effacée après 3 h
const NICK_MAX = 20;
// Chat du salon (shared/chat.js) : messages courts, gardés en mémoire seulement (jamais sur le disque).
const CHAT_MAX = 200;         // caractères par message
const CHAT_LOG = 40;          // derniers messages renvoyés à un joueur qui (re)vient
const CHAT_RATE = 5, CHAT_WIN = 10000;   // au plus 5 messages par 10 s et par joueur

const rid = () => crypto.randomBytes(6).toString('base64url');
const hash = s => crypto.createHash('sha256').update(String(s)).digest('base64url');
// Texte d'un message : sans caractères de contrôle ni d'inversion du sens d'écriture, espaces regroupés.
// Le navigateur l'affiche toujours comme du texte (jamais comme du HTML).
const cleanChat = t => typeof t!=='string' ? ''
  : Array.from(t.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, CHAT_MAX).join('');
const cleanNick = n => String(n || 'Joueur').replace(/[<>"'&`\u0000-\u001f]/g, '').trim().slice(0, NICK_MAX) || 'Joueur';

class Room {
  constructor(hub, game, code, data){
    this.hub = hub; this.game = game; this.def = hub.games[game];
    this.code = code; this.id = game + '-' + code;
    this.members = new Map();   // pid → { pid, nick, sech, uid, sock, gone }
    this.seen = [];             // ordre d'arrivée des joueurs (ordre des places)
    this.lead = null; this.bots = 0; this.opts = this.def.opts({}); this.G = null;
    this.quickAt = 0;           // salon ouvert par la partie rapide (heure de la réservation)
    this.pub = false;           // salon public : visible dans « Parties ouvertes », la partie rapide peut y placer des joueurs
    this.touched = Date.now(); this.created = Date.now();
    this.botT = null; this.leadT = null; this.clockT = null; this.awayT = new Map();
    this.chatLog = []; this.chatSeq = 0;
    if(data) this.restore(data);
  }

  /* ===== Sauvegarde ===== */
  toJSON(){
    return { v:1, game:this.game, code:this.code, lead:this.lead, bots:this.bots, opts:this.opts, seen:this.seen, pub:this.pub, quickAt:this.quickAt || 0,
      members:[...this.members.values()].map(m => ({ pid:m.pid, nick:m.nick, sech:m.sech, uid:m.uid || null })),
      G:this.G, touched:this.touched };
  }
  restore(d){
    this.lead = d.lead || null; this.bots = d.bots || 0; this.opts = this.def.opts(d.opts || {});
    this.seen = Array.isArray(d.seen) ? d.seen : []; this.G = d.G || null; this.touched = d.touched || Date.now();
    this.pub = d.pub===true; this.quickAt = d.quickAt || 0;
    for(const m of d.members || []) this.members.set(m.pid, { pid:m.pid, nick:cleanNick(m.nick), sech:m.sech, uid:m.uid || null, sock:null, gone:Date.now() });
  }
  save(){ this.touched = Date.now(); this.hub.store.save(this.id, () => this.toJSON()); }

  /* ===== Arrivée / départ d'un joueur ===== */
  // Renvoie un texte d'erreur, ou null si le joueur est accepté.
  join(sock, { pid, secret, nick, uid }){
    let m = this.members.get(pid);
    if(m){
      // La place est à ce joueur seulement : même secret (même onglet / navigateur) ou même compte.
      const ok = m.sech===hash(secret) || (uid && m.uid && uid===m.uid);
      if(!ok) return 'taken';
      if(m.sock && m.sock!==sock) this.hub.kick(m.sock, 'replaced');
      m.sech = hash(secret);
      if(uid) m.uid = uid;
    } else {
      if(!this.G && this.lobbyHumans().length >= this.def.max) return 'full';
      if(this.members.size >= 40) return 'full';
      m = { pid, nick:cleanNick(nick), sech:hash(secret), uid:uid || null, sock:null, gone:0 };
      this.members.set(pid, m);
      if(!this.seen.includes(pid)) this.seen.push(pid);
    }
    if(nick) m.nick = cleanNick(nick);
    m.sock = sock; m.gone = 0; m.quit = false;
    sock.room = this; sock.pid = pid;
    clearTimeout(this.awayT.get(pid)); this.awayT.delete(pid);
    if(!this.lead) this.lead = pid;
    if(this.lead===pid){ clearTimeout(this.leadT); this.leadT = null; }
    // Chef de salle absent (par exemple après un redémarrage du serveur) : relais prévu.
    else if(!this.connected(this.lead) && !this.leadT) this.leadT = setTimeout(() => { this.leadT = null; this.passLead(); }, LEAD_MS);
    // Un joueur remplacé par un bot qui revient reprend sa place.
    if(this.G){
      const p = this.G.players.find(x => x.pid===pid);
      if(p && p.sub && this.def.canReclaim(p)){ p.bot = false; p.sub = false; this.changed(); }
    }
    this.save();
    return null;
  }

  // quit : le joueur a cliqué « Quitter » (sinon c'est une coupure, et il peut revenir).
  leave(sock, quit){
    const pid = sock.pid, m = this.members.get(pid);
    if(!m || m.sock!==sock) return;
    m.sock = null; m.gone = Date.now(); m.quit = !!quit;
    console.log('[salon]', this.id, ':', m.nick, quit ? 'a quitté' : 'est déconnecté');
    // Plus aucun humain connecté, et tous sont partis volontairement : il ne reste que des bots, on ferme.
    // Si quelqu'un a seulement été coupé, la partie l'attend (jusqu'à 3 h).
    if(this.empty() && [...this.members.values()].every(x => x.quit)) return this.hub.close(this);
    // Dans le salon d'attente, un joueur qui part libère sa place.
    if(!this.G && pid!==this.lead) { this.members.delete(pid); this.seen = this.seen.filter(x => x!==pid); }
    if(pid===this.lead && !this.leadT) this.leadT = setTimeout(() => { this.leadT = null; this.passLead(); }, LEAD_MS);
    if(this.G && this.G.players.some(p => p.pid===pid && !p.bot)){
      this.awayT.set(pid, setTimeout(() => { this.awayT.delete(pid); if(!this.connected(pid)) this.botifyPid(pid); }, AUTOBOT_MS));
    }
    if(this.G && pid===this.lead) this.scheduleBot();   // fin de manche : plus personne pour lancer la suivante
    this.save();
    this.broadcastRoom();
  }

  passLead(){
    if(this.connected(this.lead)) return;
    const next = this.seen.find(pid => this.connected(pid));
    if(next){ this.lead = next; this.save(); this.broadcastRoom(); }
  }

  connected(pid){ const m = this.members.get(pid); return !!(m && m.sock); }
  empty(){ return ![...this.members.values()].some(m => m.sock); }
  // Partie finie ou pas commencée : effacée vite. Partie en cours : on laisse aux joueurs le temps de revenir.
  expired(now){ return this.empty() && now - this.touched > (this.G && this.G.phase!=='over' ? IDLE_GAME_MS : IDLE_LOBBY_MS); }

  /* ===== Salon public ===== */
  // Ce que la liste « Parties ouvertes » montre de ce salon, ou null s'il n'y a pas à y figurer :
  // salon privé, partie lancée, chef de salle absent, ou plus de place pour un humain.
  publicInfo(){
    if(!this.pub || this.G || !this.connected(this.lead)) return null;
    const n = this.lobbyHumans().length;
    if(n >= this.def.max) return null;
    const lead = this.members.get(this.lead);
    return { game:this.game, code:this.code, nick:lead ? lead.nick : '', n, max:this.def.max, bots:this.bots, at:this.created };
  }

  /* ===== Salon d'attente ===== */
  lobbyHumans(){ return this.seen.map(pid => this.members.get(pid)).filter(m => m && (m.sock || m.pid===this.lead)); }
  lobbySeats(){
    const h = this.lobbyHumans().slice(0, this.def.max).map(m => ({ name:m.nick, pid:m.pid }));
    const nb = Math.max(0, Math.min(this.bots, this.def.max - h.length));
    return h.concat(this.def.bots.slice(0, nb).map(b => ({ name:b, bot:true })));
  }

  // Réglages du chef de salle (bots, niveau…). inLobby : il est revenu au salon après une partie finie.
  setLobby(pid, msg){
    if(pid!==this.lead) return;
    if(this.G && msg.inLobby && this.G.phase==='over'){ this.G = null; clearTimeout(this.botT); }
    if(this.G) return;
    if(typeof msg.pub==='boolean') this.pub = msg.pub;
    const b = Number.isInteger(msg.bots) ? msg.bots : this.bots;
    this.bots = Math.max(0, Math.min(this.def.max - 1, b));
    this.opts = this.def.opts(msg.opts || {});
    this.save();
    this.broadcastRoom();
  }

  start(pid){
    if(pid!==this.lead || this.G) return;
    const seats = this.lobbySeats();
    if(seats.length < 2) return;
    const G = this.def.newGame(seats, this.opts);
    G.gid = rid();
    this.G = G;
    console.log('[partie]', this.id, 'lancée :', seats.map(x => x.name + (x.bot ? ' (bot)' : '')).join(', '));
    this.changed();
  }

  /* ===== Partie ===== */
  act(pid, a, ver){
    const G = this.G, E = this.def.engine;
    if(!G || !a || typeof a!=='object' || Array.isArray(a) || typeof a.t!=='string') return;
    const i = G.players.findIndex(p => p.pid===pid && !p.bot);
    if(i < 0) return;
    if(this.def.leadOnly(a) && pid!==this.lead) return this.sendView(pid);
    if(ver!==G.ver && !this.def.skipVersion(a)) return this.sendView(pid);
    // Une action farfelue ne doit ni planter le serveur, ni laisser la partie à moitié modifiée.
    const backup = structuredClone(G);
    let err;
    try{ err = E.apply(G, i, a); }
    catch(e){
      console.warn('[jeu]', this.id, 'action refusée (exception) :', e.message);
      this.G = backup;
      return this.sendView(pid, 'Action impossible.');
    }
    if(err) return this.sendView(pid, String(err));
    this.changed();
  }

  // Stress tests seulement (serveur lancé avec STRESS=1) : le joueur demande au serveur de jouer
  // son coup à sa place avec l'IA des bots. Ça fait passer la charge par le même chemin qu'un vrai coup.
  auto(pid){
    const G = this.G;
    if(!G || G.phase==='over') return false;
    const p = G.players.find(x => x.pid===pid && !x.bot);
    if(!p) return false;
    const i = G.players.indexOf(p);
    p.bot = true;
    let due = -1;
    try{ due = this.def.botDue(G); }finally{ p.bot = false; }
    if(due!==i) return false;
    p.bot = true;
    try{ this.def.botPlay(G, i); }
    catch(e){ console.error('[stress]', this.id, e.message); }
    finally{ p.bot = false; }
    this.changed();
    return true;
  }

  botify(pid, i){
    const G = this.G;
    if(pid!==this.lead || !G || !G.players[i] || G.players[i].bot) return;
    if(this.connected(G.players[i].pid)) return;   // on ne remplace pas un joueur connecté
    G.players[i].bot = true; G.players[i].sub = true;
    this.changed();
  }
  botifyPid(pid){
    const G = this.G;
    const p = G && G.players.find(x => x.pid===pid && !x.bot);
    if(!p || G.phase==='over' || !this.def.canReclaim(p)) return;
    p.bot = true; p.sub = true;
    this.changed();
  }

  scheduleBot(){
    clearTimeout(this.botT); this.botT = null;
    this.scheduleClock();
    const G = this.G;
    if(!G) return;
    // Fin de manche alors que le chef de salle n'est pas là pour lancer la suivante : le serveur s'en charge.
    if(G.phase==='roundEnd' && this.def.leadOnly({ t:'next' }) && !this.connected(this.lead)){
      this.botT = setTimeout(() => {
        this.botT = null;
        if(this.G!==G || G.phase!=='roundEnd' || this.connected(this.lead)) return;
        const err = this.def.engine.apply(G, 0, { t:'next' });
        if(err) console.warn('[jeu]', this.id, 'manche suivante :', err);
        this.changed();
      }, NEXT_MS * BOT_SPEED);
      return;
    }
    const i = this.def.botDue(G);
    if(i < 0) return;
    this.botT = setTimeout(() => {
      this.botT = null;
      if(this.G!==G) return;
      const j = this.def.botDue(G);
      if(j < 0) return;
      try{ this.def.botPlay(G, j); }
      catch(e){ console.error('[bot]', this.id, e); }
      this.changed();
    }, this.def.botDelay(G) * BOT_SPEED);
  }

  // Jeux à étapes minutées (def.clock / def.tick, ex. Mascarade) : quand le temps de l'étape est
  // écoulé, le serveur fait avancer la partie lui-même, comme un meneur.
  scheduleClock(){
    clearTimeout(this.clockT); this.clockT = null;
    const G = this.G;
    if(!G || !this.def.clock) return;
    const ms = this.def.clock(G);
    if(!(ms >= 0)) return;
    this.clockT = setTimeout(() => {
      this.clockT = null;
      if(this.G!==G) return;
      let moved = false;
      try{ moved = this.def.tick(G); }
      catch(e){ console.error('[horloge]', this.id, e); }
      if(moved) this.changed(); else this.scheduleClock();
    }, Math.min(ms + 40, 2147483000));
  }

  changed(){
    if(this.G && this.G.phase==='over' && !this.G.logged){
      this.G.logged = true;
      console.log('[partie]', this.id, 'terminée');
      // Profils : résultat de chaque joueur connecté à son compte (server/stats.js).
      if(this.hub.results) try{ this.hub.results.record(this.game, this.G, pid => { const m = this.members.get(pid); return m && m.uid; }); }
      catch(e){ console.error('[stats]', this.id, e.message); }
    }
    this.save();
    this.broadcastViews();
    this.broadcastRoom();
    this.scheduleBot();
  }

  /* ===== Envois ===== */
  sendView(pid, err){
    const m = this.members.get(pid), G = this.G;
    if(!m || !m.sock || !G) return;
    const i = G.players.findIndex(p => p.pid===pid);
    if(i < 0) return this.hub.send(m.sock, { t:'full' });
    let v;
    try{ v = this.def.engine.view(G, i); }
    catch(e){ console.error('[jeu]', this.id, 'vue impossible', e); return; }
    this.hub.send(m.sock, { t:'view', gid:G.gid, v, err:err || null });
  }
  broadcastViews(){ for(const m of this.members.values()) if(m.sock) this.sendView(m.pid); }

  /* ===== Chat ===== */
  chat(pid, text){
    const m = this.members.get(pid);
    if(!m || !m.sock) return;
    const t = cleanChat(text);
    if(!t) return;
    // Anti-spam : 5 messages par 10 s, et pas le même message deux fois de suite en 10 s.
    const now = Date.now();
    m.chatAt = (m.chatAt || []).filter(x => now - x < CHAT_WIN);
    if(m.chatAt.length >= CHAT_RATE || (m.chatLast===t && now - m.chatAt[m.chatAt.length - 1] < CHAT_WIN))
      return this.hub.send(m.sock, { t:'chat-slow' });
    m.chatAt.push(now); m.chatLast = t;
    const msg = { t:'chat', id:++this.chatSeq, pid, nick:m.nick, text:t, at:now };
    this.chatLog.push(msg);
    if(this.chatLog.length > CHAT_LOG) this.chatLog.shift();
    this.touched = now;
    for(const x of this.members.values()) if(x.sock) this.hub.send(x.sock, msg);
  }
  sendChatLog(pid){
    const m = this.members.get(pid);
    if(m && m.sock) this.hub.send(m.sock, { t:'chat-log', list:this.chatLog });
  }

  roomInfo(){
    const lead = this.members.get(this.lead);
    return { t:'room', code:this.code, lead:this.lead, leadNick:lead ? lead.nick : '', bots:this.bots, opts:this.opts, pub:this.pub,
      seats:this.lobbySeats(), peers:[...this.members.values()].filter(m => m.sock).map(m => ({ pid:m.pid, nick:m.nick })),
      gid:this.G ? this.G.gid : null };
  }
  broadcastRoom(){
    const info = this.roomInfo();
    for(const m of this.members.values()) if(m.sock) this.hub.send(m.sock, info);
  }

  dispose(){
    clearTimeout(this.botT); clearTimeout(this.leadT); clearTimeout(this.clockT);
    for(const t of this.awayT.values()) clearTimeout(t);
  }
}

module.exports = { Room, cleanNick, cleanChat };
