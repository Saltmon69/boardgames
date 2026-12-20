// Essai rapide du serveur de jeu, sur votre PC (aucun accès à Internet, aucun compte).
//
//   cd server
//   npm install
//   npm run smoke
//
// Pour chaque jeu : lance un serveur local (bots accélérés), crée un salon, fait entrer un
// second joueur, lance la partie, vérifie que chacun reçoit SA vue, puis les deux joueurs
// partent : les bots les remplacent et finissent la partie. On vérifie enfin que la partie
// finie est bien sauvegardée sur le disque et que le chef de salle la retrouve en revenant.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const WebSocket = require('ws');
const GAMES = require('../games');

const PORT = 18787 + Math.floor(Math.random() * 1000);
const URL_WS = `ws://127.0.0.1:${PORT}/ws`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'tablee-smoke-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = n => Array.from({ length:n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

// Un joueur de test : ouvre une connexion, garde les messages reçus, attend celui qu'on veut.
function player(){
  const ws = new WebSocket(URL_WS);
  const box = [], waiters = [];
  ws.on('message', d => {
    const m = JSON.parse(d.toString());
    box.push(m);
    waiters.slice().forEach(w => { if(w.f(m)){ waiters.splice(waiters.indexOf(w), 1); clearTimeout(w.t); w.ok(m); } });
  });
  const open = new Promise((ok, ko) => { ws.on('open', ok); ws.on('error', ko); });
  return {
    ws, box, open,
    send:o => ws.send(JSON.stringify(o)),
    wait:(f, ms = 8000, what = 'message') => {
      const found = box.find(f);
      if(found) return Promise.resolve(found);
      return new Promise((ok, ko) => { const w = { f, ok, t:setTimeout(() => ko(new Error('attendu : ' + what)), ms) }; waiters.push(w); });
    },
    close:() => new Promise(r => { ws.once('close', r); ws.close(); })
  };
}

async function oneGame(game){
  const def = GAMES[game], code = rnd(4);
  const A = { pid:'a' + rnd(8).toLowerCase(), secret:'s' + rnd(30) }, B = { pid:'b' + rnd(8).toLowerCase(), secret:'s' + rnd(30) };
  const bots = def.max - 2;

  const a = player(); await a.open;
  a.send({ t:'hello', game, code, pid:A.pid, secret:A.secret, nick:'Alice', create:true, bots, opts:{} });
  await a.wait(m => m.t==='welcome', 8000, 'accueil du chef de salle');

  const b = player(); await b.open;
  b.send({ t:'hello', game, code, pid:B.pid, secret:B.secret, nick:'Bob' });
  await b.wait(m => m.t==='welcome', 8000, 'accueil du 2e joueur');
  await a.wait(m => m.t==='room' && m.seats.length===def.max, 8000, 'salon complet (2 joueurs + bots)');

  // Un intrus qui reprend l'identifiant de Bob sans son secret est refusé.
  const x = player(); await x.open;
  x.send({ t:'hello', game, code, pid:B.pid, secret:'s' + rnd(30), nick:'Intrus' });
  await x.wait(m => m.t==='refused' && m.why==='taken', 8000, 'refus de l\'intrus');
  await x.close();

  a.send({ t:'start' });
  const va = await a.wait(m => m.t==='view', 8000, 'vue du chef de salle');
  const vb = await b.wait(m => m.t==='view', 8000, 'vue du 2e joueur');
  if(va.v.me===vb.v.me) throw new Error('les deux joueurs ont reçu la même place');

  // Les deux joueurs partent : les bots finissent la partie.
  await a.close(); await b.close();
  const file = path.join(DATA, game + '-' + code + '.json');
  const t0 = Date.now();
  for(;;){
    await sleep(300);
    let d = null;
    try{ d = JSON.parse(fs.readFileSync(file, 'utf8')); }catch(e){}
    if(d && d.G && d.G.phase==='over') break;
    if(Date.now() - t0 > 90000) throw new Error('la partie ne s\'est pas finie en 90 s (phase : ' + (d && d.G && d.G.phase) + ')');
  }

  // Le chef de salle revient : il retrouve la partie finie.
  const a2 = player(); await a2.open;
  a2.send({ t:'hello', game, code, pid:A.pid, secret:A.secret, nick:'Alice' });
  const v2 = await a2.wait(m => m.t==='view', 8000, 'vue au retour');
  if(v2.v.phase!=='over') throw new Error('au retour, la partie n\'est pas finie');
  await a2.close();
  return Math.round((Date.now() - t0) / 100) / 10;
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'index.js')], {
    env:Object.assign({}, process.env, { PORT:String(PORT), DATA_DIR:DATA, AUTOBOT_MS:'300', BOT_SPEED:'0.02' }),
    stdio:['ignore', 'pipe', 'pipe']
  });
  let log = '';
  srv.stdout.on('data', d => { log += d; });
  srv.stderr.on('data', d => { log += d; });
  let fails = 0;
  try{
    for(let i = 0; i < 50 && !/écoute/.test(log); i++) await sleep(100);
    if(!/écoute/.test(log)) throw new Error('le serveur n\'a pas démarré :\n' + log);
    // Salon inconnu : le serveur répond « nope » (le jeu passe alors en mode navigateur).
    const p = player(); await p.open;
    p.send({ t:'hello', game:'senat', code:'ZZZZ', pid:'pnope123', secret:'s' + rnd(30), nick:'X' });
    await p.wait(m => m.t==='nope', 5000, 'réponse « nope »');
    await p.close();
    console.log('✓ salon inconnu : renvoi vers le mode navigateur');
    // Le dernier humain clique « Quitter » en pleine partie contre des bots : le salon est fermé tout de suite.
    try{
      const code = rnd(4), me = { pid:'q' + rnd(8).toLowerCase(), secret:'s' + rnd(30) };
      const q = player(); await q.open;
      q.send({ t:'hello', game:'senat', code, pid:me.pid, secret:me.secret, nick:'Quitte', create:true, bots:2, opts:{} });
      await q.wait(m => m.t==='welcome', 5000, 'accueil');
      q.send({ t:'start' });
      await q.wait(m => m.t==='view', 5000, 'vue de la partie');
      q.send({ t:'leave' });
      await new Promise(r => q.ws.once('close', r));
      await sleep(300);
      if(fs.existsSync(path.join(DATA, 'senat-' + code + '.json'))) throw new Error('la sauvegarde du salon existe encore');
      const back = player(); await back.open;
      back.send({ t:'hello', game:'senat', code, pid:me.pid, secret:me.secret, nick:'Quitte' });
      await back.wait(m => m.t==='nope', 5000, 'salon fermé (« nope »)');
      await back.close();
      console.log('✓ « Quitter » du dernier joueur : salon fermé tout de suite, même avec des bots');
    }catch(e){ fails++; console.log('✗ « Quitter » :', e.message); }
    // Salons publics : listés, trouvés par la partie rapide ; un salon privé n'apparaît jamais.
    try{
      const pubCode = rnd(4), privCode = rnd(4);
      const h = player(); await h.open;
      h.send({ t:'hello', game:'jade', code:pubCode, pid:'h' + rnd(8).toLowerCase(), secret:'s' + rnd(30), nick:'Public', create:true, pub:true, opts:{} });
      await h.wait(m => m.t==='welcome', 5000, 'accueil (salon public)');
      const k = player(); await k.open;
      k.send({ t:'hello', game:'jade', code:privCode, pid:'k' + rnd(8).toLowerCase(), secret:'s' + rnd(30), nick:'Prive', create:true, opts:{} });
      await k.wait(m => m.t==='welcome', 5000, 'accueil (salon privé)');
      const v = player(); await v.open;
      v.send({ t:'rooms', game:'jade' });
      const l = await v.wait(m => m.t==='rooms', 5000, 'liste des salons');
      if(!l.rooms.some(r => r.code===pubCode && r.n===1)) throw new Error('le salon public n\'est pas dans la liste');
      if(l.rooms.some(r => r.code===privCode)) throw new Error('le salon privé est dans la liste');
      v.send({ t:'quick', game:'jade' });
      const q = await v.wait(m => m.t==='quick', 5000, 'réponse de la partie rapide');
      if(q.code!==pubCode || q.create) throw new Error('la partie rapide ne propose pas le salon public');
      // Le chef de salle le rend privé : il disparaît de la liste, et la partie rapide en ouvre un autre.
      h.send({ t:'lobby', pub:false, opts:{} });
      await h.wait(m => m.t==='room' && m.pub===false, 5000, 'salon passé en privé');
      v.box.length = 0;
      v.send({ t:'quick', game:'jade' });
      const q2 = await v.wait(m => m.t==='quick', 5000, 'réponse de la partie rapide (2)');
      if(!q2.create || !q2.code || q2.code===pubCode || q2.code===privCode) throw new Error('la partie rapide aurait dû proposer un nouveau salon');
      // Deux parties rapides au même instant, sans salon ouvert : même code, et les deux joueurs se retrouvent ensemble.
      const w = player(); await w.open;
      v.box.length = 0;
      v.send({ t:'quick', game:'delta' }); w.send({ t:'quick', game:'delta' });
      const [q3, q4] = await Promise.all([v.wait(m => m.t==='quick', 5000, 'partie rapide A'), w.wait(m => m.t==='quick', 5000, 'partie rapide B')]);
      if(!q3.code || q3.code!==q4.code) throw new Error('deux parties rapides simultanées ont reçu deux salons différents');
      v.send({ t:'hello', game:'delta', code:q3.code, pid:'v' + rnd(8).toLowerCase(), secret:'s' + rnd(30), nick:'Rapide1', create:true, pub:true, opts:{} });
      w.send({ t:'hello', game:'delta', code:q4.code, pid:'w' + rnd(8).toLowerCase(), secret:'s' + rnd(30), nick:'Rapide2', create:true, pub:true, opts:{} });
      await w.wait(m => m.t==='welcome', 5000, 'accueil du 2e joueur rapide');
      await v.wait(m => m.t==='room' && m.seats.filter(x => !x.bot).length===2, 5000, 'les deux joueurs rapides dans le même salon');
      await h.close(); await k.close(); await v.close(); await w.close();
      console.log('✓ salons publics : liste, partie rapide (même simultanée), salon privé caché');
    }catch(e){ fails++; console.log('✗ salons publics :', e.message); }
    // Chat du salon : message nettoyé et reçu par tous, historique pour qui arrive, anti-spam.
    try{
      const code = rnd(4), A = { pid:'c' + rnd(8).toLowerCase(), secret:'s' + rnd(30) };
      const c1 = player(); await c1.open;
      c1.send({ t:'hello', game:'butin', code, pid:A.pid, secret:A.secret, nick:'Chat1', create:true, opts:{} });
      await c1.wait(m => m.t==='welcome', 5000, 'accueil (chat)');
      const c2 = player(); await c2.open;
      c2.send({ t:'hello', game:'butin', code, pid:'d' + rnd(8).toLowerCase(), secret:'s' + rnd(30), nick:'Chat2' });
      await c2.wait(m => m.t==='welcome', 5000, 'accueil du 2e joueur (chat)');
      c1.send({ t:'chat', text:'  Salut\u202e  à   tous ' + 'x'.repeat(300) });
      const got = await c2.wait(m => m.t==='chat', 5000, 'message de chat reçu');
      if(got.nick!=='Chat1' || got.pid!==A.pid) throw new Error('auteur du message incorrect');
      if(!got.text.startsWith('Salut à tous x') || Array.from(got.text).length!==200) throw new Error('message mal nettoyé : ' + JSON.stringify(got.text.slice(0, 30)));
      const c3 = player(); await c3.open;
      c3.send({ t:'hello', game:'butin', code, pid:'e' + rnd(8).toLowerCase(), secret:'s' + rnd(30), nick:'Chat3' });
      const log = await c3.wait(m => m.t==='chat-log', 5000, 'historique du chat');
      if(!log.list.some(m => m.id===got.id)) throw new Error('le nouveau venu ne reçoit pas l\'historique');
      for(let i = 0; i < 6; i++) c2.send({ t:'chat', text:'spam ' + i });
      await c2.wait(m => m.t==='chat-slow', 5000, 'anti-spam');
      await c1.close(); await c2.close(); await c3.close();
      console.log('✓ chat : message nettoyé, historique pour les nouveaux venus, anti-spam');
    }catch(e){ fails++; console.log('✗ chat :', e.message); }
    for(const game of Object.keys(GAMES)){
      try{ const s = await oneGame(game); console.log(`✓ ${game} : partie complète (bots en ${s} s), vues séparées, intrus refusé, sauvegarde OK`); }
      catch(e){ fails++; console.log(`✗ ${game} : ${e.message}`); }
    }
  }catch(e){ fails++; console.log('✗', e.message); }
  srv.kill('SIGTERM');
  await sleep(300);
  if(fails) console.log('\nJournal du serveur :\n' + log.split('\n').slice(-40).join('\n'));
  fs.rmSync(DATA, { recursive:true, force:true });
  console.log(fails ? `\n${fails} échec(s).` : '\nTout est bon.');
  process.exit(fails ? 1 : 0);
})();
