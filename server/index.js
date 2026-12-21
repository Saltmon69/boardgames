// Tablée : serveur de jeu (Node.js + WebSocket).
//
// Lancer en local (depuis la racine du dépôt) :
//   cd server
//   npm install
//   npm start
// puis mettre gameServer: "ws://localhost:8787/ws" dans shared/config.js (voir server/README.md).
//
// Réglages (variables d'environnement, toutes facultatives) :
//   PORT=8787               port d'écoute
//   HOST=127.0.0.1          adresse d'écoute (127.0.0.1 : seulement cette machine ; Caddy fait le lien avec Internet)
//   DATA_DIR=./data         dossier des sauvegardes de salons ("" : pas de sauvegarde)
//   ORIGINS=...             sites autorisés à se connecter, séparés par des virgules
//   TRUST_PROXY=1           lire l'adresse IP du joueur dans X-Forwarded-For (à mettre derrière Caddy)
//   SUPABASE_URL=...        projet Supabase des comptes (par défaut : celui de shared/config.js)
//   SUPABASE_JWT_SECRET=... seulement si le projet signe encore ses jetons avec l'ancien secret partagé
//   SUPABASE_SECRET_KEY=... clé secrète Supabase : les parties en ligne comptent dans les profils (statistiques, succès)
//   MAX_ROOMS=2000  MAX_PER_IP=30
//   STRESS=1                stress tests seulement (voir server/stress/README.md)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const GAMES = require('./games');
const { Room, cleanNick } = require('./rooms');
const Store = require('./store');
const Auth = require('./auth');
const Stats = require('./stats');

const env = process.env;
const PORT = +(env.PORT || 8787);
const HOST = env.HOST || '127.0.0.1';
const DATA_DIR = env.DATA_DIR ?? path.join(__dirname, 'data');
const MAX_ROOMS = +(env.MAX_ROOMS || 2000);
const MAX_PER_IP = +(env.MAX_PER_IP || 30);
const TRUST_PROXY = env.TRUST_PROXY==='1';
const STRESS = env.STRESS==='1';   // stress tests : autorise le message « auto » (jamais en temps normal)
const ORIGINS = (env.ORIGINS || 'https://saltmon69.github.io,http://localhost,http://127.0.0.1').split(',').map(s => s.trim()).filter(Boolean);
const VERSION = require('./package.json').version;

// Adresse Supabase : celle de shared/config.js si rien n'est précisé.
function supabaseUrl(){
  if(env.SUPABASE_URL) return env.SUPABASE_URL;
  try{
    const m = fs.readFileSync(path.join(__dirname, '..', 'shared', 'config.js'), 'utf8').match(/supabaseUrl:\s*"([^"]+)"/);
    return m ? m[1] : '';
  }catch(e){ return ''; }
}

const store = Store.create(DATA_DIR);
const auth = Auth.create({ supabaseUrl:supabaseUrl(), jwtSecret:env.SUPABASE_JWT_SECRET || '' });
const results = Stats.create({ supabaseUrl:supabaseUrl(), secretKey:env.SUPABASE_SECRET_KEY || '' });
const rooms = new Map();
const stats = { started:Date.now(), msgs:0, acts:0, refused:0 };

/* ===== Le « hub » que les salons utilisent pour parler aux joueurs ===== */
const hub = {
  games:GAMES, store, results,
  send(sock, obj){ if(sock.readyState===1) sock.send(JSON.stringify(obj)); },
  kick(sock, why){ hub.send(sock, { t:'bye', why }); try{ sock.close(4000, why); }catch(e){} },
  // Salon fermé tout de suite (le dernier joueur a cliqué « Quitter »).
  close(r){
    if(rooms.get(r.id)!==r) return;
    r.dispose(); rooms.delete(r.id); store.remove(r.id);
    console.log('[salon]', r.id, 'fermé : tous les joueurs ont quitté (' + rooms.size + ' salon(s) en tout)');
  }
};

// Parties en cours avant le dernier arrêt du serveur.
for(const d of store.loadAll()){
  if(!d || !GAMES[d.game] || typeof d.code!=='string') continue;
  const r = new Room(hub, d.game, d.code, d);
  rooms.set(r.id, r);
  r.scheduleBot();
}
if(rooms.size) console.log('[serveur]', rooms.size, 'salon(s) rechargé(s) depuis', DATA_DIR);

/* ===== HTTP : page de santé (pour vous, Caddy et les stress tests) ===== */
const server = http.createServer((req, res) => {
  if(req.url==='/health'){
    let socks = 0, games = 0;
    for(const r of rooms.values()){ if(r.G) games++; for(const m of r.members.values()) if(m.sock) socks++; }
    const mem = process.memoryUsage();
    res.writeHead(200, { 'content-type':'application/json', 'cache-control':'no-store', 'access-control-allow-origin':'*' });
    res.end(JSON.stringify({ ok:true, version:VERSION, uptime:Math.round((Date.now() - stats.started) / 1000),
      rooms:rooms.size, games, players:socks, connections:wss.clients.size,
      msgs:stats.msgs, acts:stats.acts, refused:stats.refused, rssMB:Math.round(mem.rss / 1048576) }));
    return;
  }
  res.writeHead(404, { 'content-type':'text/plain; charset=utf-8' });
  res.end('Serveur de jeu Tablée. Rien à voir ici : les jeux se connectent en WebSocket sur /ws.\n');
});

/* ===== WebSocket ===== */
const wss = new WebSocketServer({ noServer:true, maxPayload:32 * 1024 });
const perIp = new Map();

const originOk = o => !o || ORIGINS.some(a => o===a || (/^http:\/\/(localhost|127\.0\.0\.1)$/.test(a) && o.startsWith(a + ':')));
const ipOf = req => (TRUST_PROXY && req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : req.socket.remoteAddress) || '?';

server.on('upgrade', (req, socket, head) => {
  const url = (req.url || '').split('?')[0];
  const ip = ipOf(req);
  const refuse = code => { stats.refused++; socket.write('HTTP/1.1 ' + code + '\r\nConnection: close\r\n\r\n'); socket.destroy(); };
  if(url!=='/ws') return refuse('404 Not Found');
  // Un navigateur annonce toujours le site d'où il vient : seuls les sites de Tablée peuvent se connecter.
  if(!originOk(req.headers.origin)){ console.warn('[connexion] site refusé :', JSON.stringify(String(req.headers.origin).slice(0, 100))); return refuse('403 Forbidden'); }
  if((perIp.get(ip) || 0) >= MAX_PER_IP) return refuse('429 Too Many Requests');
  wss.handleUpgrade(req, socket, head, ws => {
    ws.ip = ip;
    perIp.set(ip, (perIp.get(ip) || 0) + 1);
    wss.emit('connection', ws, req);
  });
});

const GAME_RE = /^[a-z-]{2,20}$/, CODE_RE = /^[A-Z0-9]{4}$/, PID_RE = /^[A-Za-z0-9_-]{4,40}$/;

wss.on('connection', ws => {
  ws.alive = true;
  ws.tokens = 40; ws.tokAt = Date.now();
  ws.on('pong', () => { ws.alive = true; });

  ws.on('message', async (buf, isBinary) => {
    // Pas plus de 20 messages par seconde en moyenne (pointes à 40) : au-delà, la connexion est coupée.
    const now = Date.now();
    ws.tokens = Math.min(40, ws.tokens + (now - ws.tokAt) * 0.02); ws.tokAt = now;
    if(--ws.tokens < 0){ hub.kick(ws, 'flood'); return; }
    stats.msgs++;
    if(isBinary) return;
    let m;
    try{ m = JSON.parse(buf.toString()); }catch(e){ return; }
    if(!m || typeof m!=='object') return;
    try{ await onMessage(ws, m); }
    catch(e){ console.error('[serveur] message', m.t, e); }
  });

  ws.on('close', () => {
    const n = (perIp.get(ws.ip) || 1) - 1;
    if(n > 0) perIp.set(ws.ip, n); else perIp.delete(ws.ip);
    if(ws.room) ws.room.leave(ws, !!ws.quit);
  });
  ws.on('error', () => {});
});

async function onMessage(ws, m){
  if(m.t==='hello') return hello(ws, m);
  // Liste des parties ouvertes et partie rapide : possibles sans être dans un salon (accueil, menu d'un jeu).
  if(m.t==='rooms') return hub.send(ws, { t:'rooms', game:m.game || '', rooms:publicRooms(m.game) });
  if(m.t==='quick') return quick(ws, m);
  const r = ws.room;
  if(!r) return;
  switch(m.t){
    case 'act': stats.acts++; return r.act(ws.pid, m.a, m.ver);
    case 'lobby': return r.setLobby(ws.pid, m);
    case 'start': return r.start(ws.pid);
    case 'botify': return r.botify(ws.pid, m.i);
    case 'chat': return r.chat(ws.pid, m.text);
    case 'sync': r.broadcastRoom(); return r.sendView(ws.pid);
    case 'leave': ws.quit = true; return ws.close(1000, 'leave');   // départ volontaire (bouton « Quitter »)
    case 'auto': if(STRESS && !r.auto(ws.pid)) hub.send(ws, { t:'noop' }); return;
  }
}

async function hello(ws, m){
  if(ws.room || ws.helloBusy) return;
  const game = String(m.game || ''), code = String(m.code || '').toUpperCase(), pid = String(m.pid || '');
  if(!GAME_RE.test(game) || !GAMES[game]) return hub.send(ws, { t:'refused', why:'game' });
  if(!CODE_RE.test(code) || !PID_RE.test(pid) || typeof m.secret!=='string' || m.secret.length < 16 || m.secret.length > 80)
    return hub.send(ws, { t:'refused', why:'bad' });
  ws.helloBusy = true;
  const who = m.token ? await auth.verify(m.token) : null;
  ws.helloBusy = false;
  if(ws.readyState!==1) return;
  const id = game + '-' + code;
  let r = rooms.get(id);
  if(!r){
    // Salon inconnu : on ne le crée que si le joueur le demande (sinon le jeu essaie le mode navigateur).
    if(!m.create){ console.log('[salon]', id, 'inconnu :', cleanNick(m.nick), 'veut le rejoindre'); return hub.send(ws, { t:'nope' }); }
    if(rooms.size >= MAX_ROOMS) return hub.send(ws, { t:'refused', why:'busy' });
    r = new Room(hub, game, code);
    r.bots = Math.max(0, Math.min(r.def.max - 1, Number.isInteger(m.bots) ? m.bots : 0));
    r.opts = r.def.opts(m.opts || {});
    r.pub = m.pub===true;
    rooms.set(id, r);
    console.log('[salon]', id, 'créé' + (r.pub ? ' (public)' : '') + ' (' + rooms.size + ' salon(s) en tout)');
  } else if(r.quickAt && !r.members.size && m.create){
    // Salon réservé par la partie rapide, encore vide : le premier arrivé le crée avec ses réglages.
    r.bots = Math.max(0, Math.min(r.def.max - 1, Number.isInteger(m.bots) ? m.bots : 0));
    r.opts = r.def.opts(m.opts || {});
  } else if(m.create && !r.members.has(pid) && !(r.quickAt && !r.G)){
    // Code déjà pris par un autre salon : le jeu en tire un autre.
    // (Salon de partie rapide : deux joueurs ont reçu le même code, le second le rejoint simplement.)
    return hub.send(ws, { t:'taken-code' });
  }
  const err = r.join(ws, { pid, secret:m.secret, nick:m.nick, uid:who && who.uid });
  if(err){
    console.log('[salon]', id, 'refusé à', cleanNick(m.nick), ':', err);
    if(!r.members.size){ rooms.delete(id); r.dispose(); }
    return hub.send(ws, { t:'refused', why:err });
  }
  console.log('[salon]', id, ':', cleanNick(m.nick), 'est entré' + (who ? '' : ' (invité)'));
  hub.send(ws, { t:'welcome', pid, account:!!who, version:VERSION });
  r.broadcastRoom();
  r.sendView(pid);
  r.sendChatLog(pid);
}

/* ===== Salons publics ===== */
// Salons publics qui attendent des joueurs (d'un jeu, ou de tous si game est vide), les plus remplis d'abord.
function publicRooms(game){
  const g = typeof game==='string' && GAME_RE.test(game) && GAMES[game] ? game : '';
  if(game && !g) return [];
  const list = [];
  for(const r of rooms.values()){
    if(g && r.game!==g) continue;
    const info = r.publicInfo();
    if(info) list.push(info);
  }
  list.sort((a, b) => (b.n / b.max) - (a.n / a.max) || a.at - b.at);
  return list.slice(0, 40);
}

// Partie rapide : le code du salon public le plus rempli de ce jeu, ou un salon public neuf.
// Le jeu rejoint (create:false) ou crée (create:true) ce salon par le « hello » habituel.
// Le salon neuf est réservé tout de suite (vide, sans chef de salle) : si d'autres joueurs cliquent
// « Partie rapide » avant que le premier soit entré, ils reçoivent le MÊME code et se retrouvent ensemble.
const QUICK_HOLD_MS = 30000;   // réservation gardée 30 s si personne n'y entre
function quick(ws, m){
  const game = String(m.game || '');
  if(!GAME_RE.test(game) || !GAMES[game]) return hub.send(ws, { t:'quick', game, code:null });
  const best = publicRooms(game)[0];
  if(best) return hub.send(ws, { t:'quick', game, code:best.code, create:false });
  const now = Date.now();
  for(const r of rooms.values()){
    if(r.game===game && r.quickAt && !r.G && now - r.quickAt < QUICK_HOLD_MS && r.lobbyHumans().length < r.def.max)
      return hub.send(ws, { t:'quick', game, code:r.code, create:true });
  }
  if(rooms.size >= MAX_ROOMS) return hub.send(ws, { t:'quick', game, code:null, why:'busy' });
  const AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do code = Array.from({ length:4 }, () => AL[crypto.randomInt(AL.length)]).join('');
  while(rooms.has(game + '-' + code));
  const r = new Room(hub, game, code);
  r.pub = true; r.quickAt = now;
  rooms.set(r.id, r);
  console.log('[salon]', r.id, 'réservé par la partie rapide (' + rooms.size + ' salon(s) en tout)');
  hub.send(ws, { t:'quick', game, code, create:true });
}

/* ===== Entretien ===== */
// Toutes les 30 s : connexions mortes coupées (pas de réponse au ping précédent).
const pingT = setInterval(() => {
  for(const ws of wss.clients){
    if(!ws.alive){ ws.terminate(); continue; }
    ws.alive = false;
    try{ ws.ping(); }catch(e){}
  }
}, 30000);
// Toutes les minutes : salons abandonnés effacés.
const sweepT = setInterval(() => {
  const now = Date.now();
  for(const [id, r] of rooms){
    // Réservation de partie rapide où personne n'est entré : libérée après 30 s.
    const stale = r.quickAt && !r.members.size && now - r.quickAt > QUICK_HOLD_MS;
    if(stale || r.expired(now)){ r.dispose(); rooms.delete(id); store.remove(id); }
  }
}, 60000);

server.listen(PORT, HOST, () => {
  console.log(`[serveur] Tablée ${VERSION} à l'écoute sur ${HOST}:${PORT} (WebSocket : /ws, santé : /health)`);
  console.log('[serveur] sites autorisés :', ORIGINS.join(', '));
  if(STRESS) console.warn('[serveur] MODE STRESS TEST : le message « auto » est autorisé. À ne pas laisser en temps normal.');
});

// Arrêt propre (Ctrl+C, systemctl stop/restart) : on écrit les sauvegardes avant de partir.
function shutdown(sig){
  console.log('[serveur] arrêt (' + sig + '), sauvegarde des salons…');
  clearInterval(pingT); clearInterval(sweepT);
  for(const r of rooms.values()) r.dispose();
  store.flush();
  for(const ws of wss.clients){ try{ ws.close(1012, 'restart'); }catch(e){} }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
