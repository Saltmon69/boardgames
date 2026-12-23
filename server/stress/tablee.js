// Stress test du serveur de jeu Tablée avec k6 (https://grafana.com/docs/k6/).
//
// Chaque « utilisateur virtuel » de k6 est une TABLE : PLAYERS joueurs ouvrent chacun leur
// WebSocket, le premier crée le salon, les autres le rejoignent, la partie se lance, puis chacun
// joue son tour (après un temps de réflexion) jusqu'à la fin de la partie. Puis une autre table.
// Le serveur doit être lancé avec STRESS=1 : chaque joueur demande alors au serveur de jouer
// son coup avec l'IA des bots (message « auto »), ce qui suit exactement le chemin d'un vrai coup.
//
// Exemple (PowerShell), voir server/stress/README.md :
//   k6 run -e SERVER=ws://localhost:8787/ws -e TABLES=50 server/stress/tablee.js
//
// Réglages (-e NOM=valeur) :
//   SERVER   adresse WebSocket du serveur      (défaut ws://localhost:8787/ws)
//   GAME     butin, chaudron, couronnes, delta, expedition, groupe-b, neocite, safari, senat, vapeur, atout, azulejo (défaut senat), ou « mix »
//   TABLES   nombre de tables en même temps au plus fort (défaut 20)
//   PLAYERS  joueurs humains par table           (défaut 4)
//   THINK    temps de réflexion moyen en ms      (défaut 1500)
//   RAMP     durée de la montée en charge         (défaut 1m)
//   HOLD     durée du palier au plus fort         (défaut 3m)
import { WebSocket } from 'k6/websockets';
import { setTimeout, clearTimeout } from 'k6/timers';
import { Trend, Counter, Rate } from 'k6/metrics';

const SERVER = __ENV.SERVER || 'ws://localhost:8787/ws';
const GAME = __ENV.GAME || 'senat';
const TABLES = +(__ENV.TABLES || 20);
const PLAYERS = +(__ENV.PLAYERS || 4);
const THINK = +(__ENV.THINK || 1500);
const GAMES = ['butin', 'chaudron', 'couronnes', 'delta', 'expedition', 'groupe-b', 'neocite', 'safari', 'senat', 'vapeur', 'atout', 'azulejo'];
const MAXP = { butin:6, chaudron:8, couronnes:5, delta:6, expedition:6, 'groupe-b':4, neocite:6, safari:4, senat:5, vapeur:6, atout:4, azulejo:4 };

export const options = {
  scenarios: {
    tables: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: __ENV.RAMP || '1m', target: TABLES },
        { duration: __ENV.HOLD || '3m', target: TABLES },
        { duration: '30s', target: 0 }
      ],
      gracefulRampDown: '2m',
      gracefulStop: '2m'
    }
  },
  thresholds: {
    // Temps entre l'envoi d'un coup et la nouvelle vue reçue : 95 % sous 250 ms.
    tablee_move_ms: ['p(95)<250'],
    // Connexions réussies : au moins 99 %.
    tablee_connect_ok: ['rate>0.99'],
    tablee_errors: ['count<10']
  }
};

const moveMs = new Trend('tablee_move_ms', true);
const joinMs = new Trend('tablee_join_ms', true);
const connectOk = new Rate('tablee_connect_ok');
const games = new Counter('tablee_games_finished');
const moves = new Counter('tablee_moves');
const errors = new Counter('tablee_errors');

const AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rnd = n => Array.from({ length:n }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
const think = () => Math.round(THINK * (0.5 + Math.random()));

export default function(){
  const game = GAME==='mix' ? GAMES[(__VU + __ITER) % GAMES.length] : GAME;
  const n = Math.max(2, Math.min(PLAYERS, MAXP[game] || 4));
  const code = rnd(4);
  const seats = [];
  let started = false, over = false;
  const deadline = setTimeout(() => { errors.add(1, { why:'timeout' }); finish(); }, 20 * 60 * 1000);

  function finish(){
    if(over) return;
    over = true;
    clearTimeout(deadline);
    seats.forEach(s => { try{ s.ws.close(); }catch(e){} });
  }

  for(let k = 0; k < n; k++){
    const s = { k, pid:'k6' + rnd(10).toLowerCase(), secret:'k6' + rnd(30), ws:null, sentAt:0, timer:null, joinAt:0 };
    seats.push(s);
    // Les joueurs arrivent un par un, comme de vrais amis qui tapent le code.
    setTimeout(() => open(s), k * 300);
  }

  function open(s){
    if(over) return;
    s.joinAt = Date.now();
    const ws = new WebSocket(SERVER);
    s.ws = ws;
    ws.onerror = () => { connectOk.add(false); errors.add(1, { why:'socket' }); finish(); };
    ws.onopen = () => {
      connectOk.add(true);
      ws.send(JSON.stringify({ t:'hello', game, code, pid:s.pid, secret:s.secret, nick:'Stress ' + (s.k + 1),
        create:s.k===0, bots:0, opts:{} }));
    };
    ws.onmessage = e => onMsg(s, JSON.parse(e.data));
  }

  function onMsg(s, m){
    if(over) return;
    if(m.t==='welcome'){ joinMs.add(Date.now() - s.joinAt); return; }
    if(m.t==='refused' || m.t==='nope' || m.t==='taken-code' || m.t==='bye'){ errors.add(1, { why:m.t + ':' + (m.why || '') }); return finish(); }
    if(m.t==='room'){
      // Tout le monde est là : le créateur lance la partie.
      if(s.k===0 && !started && m.seats.length===n){ started = true; s.ws.send(JSON.stringify({ t:'start' })); }
      return;
    }
    if(m.t==='noop'){ s.sentAt = 0; return; }   // ce n'était pas à ce joueur de jouer
    if(m.t!=='view') return;
    if(s.sentAt){ moveMs.add(Date.now() - s.sentAt); moves.add(1); s.sentAt = 0; }
    const v = m.v;
    if(v.phase==='over'){ if(s.k===0){ games.add(1, { game }); finish(); } return; }
    // Entre deux manches, le créateur lance la suivante (comme le bouton « Manche suivante »).
    if(v.phase==='roundEnd'){
      if(s.k===0) later(s, () => s.ws.send(JSON.stringify({ t:'act', a:{ t:'next' }, ver:v.ver })));
      return;
    }
    // Sinon : après un temps de réflexion, « je joue si c'est à moi ». Le serveur ignore si ce n'est pas le cas.
    later(s, () => { s.sentAt = Date.now(); s.ws.send(JSON.stringify({ t:'auto' })); });
  }

  function later(s, f){
    clearTimeout(s.timer);
    s.timer = setTimeout(() => { if(!over) f(); }, think());
  }
}
