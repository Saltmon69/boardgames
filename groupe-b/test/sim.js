// Vérifie le moteur puis simule des parties entre bots : node groupe-b/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Les cartes
{
  assert.strictEqual(E.CARDS.length, 106);
  const n = t => E.CARDS.filter(c => E.KINDS[c.k].type === t).length;
  assert.strictEqual(n('dist'), 46);
  assert.strictEqual(n('haz'), 18);
  assert.strictEqual(n('rem'), 38);
  assert.strictEqual(n('safe'), 4);
}
// Une carte de chaque sorte, prise dans le paquet (sans doublon).
function picker() {
  const used = new Set();
  return k => { const c = E.CARDS.find(x => x.k === k && !used.has(x.id)); used.add(c.id); return c.id; };
}
// Une manche à 2 ou 3, mains choisies, pioche contrôlée.
function setup(hands, n) {
  const st = E.newGame(Array.from({ length: n || hands.length }, (_, k) => ({ name: 'P' + k })), {}, () => 0.1);
  const used = new Set([].concat(...hands));
  // Pioche rangée pour que les cartes piochées soient des étapes de 25 km (rien qui change le test).
  const rank = id => { const K = E.info(id); return K.type === 'safe' ? 0 : K.type === 'haz' ? 1 : K.type === 'rem' ? 2 : 3 + (E.kind(id) === 'd25' ? 1 : 0); };
  st.deck = E.CARDS.map(c => c.id).filter(id => !used.has(id)).sort((a, b) => rank(a) - rank(b) || a - b);
  st.players.forEach((p, k) => { p.hand = (hands[k] || []).slice(); p.battle = []; p.speed = []; p.dist = []; p.safe = []; p.km = 0; p.n200 = 0; });
  st.turn = 0; st.pend = null;
  return st;
}

// Départ, étapes, coups durs et parades
{
  const C = picker();
  const go = C('go'), d100 = C('d100'), d75 = C('d75'), acc = C('acc'), rep = C('rep'), go2 = C('go'), fog = C('fog'), clear = C('clear');
  const st = setup([[d100, go, fog, rep], [acc, go2, d75, clear]]);
  assert(E.apply(st, 0, { t: 'play', card: d100 }), 'pas d\'étape sans départ');
  assert(E.apply(st, 0, { t: 'play', card: fog, target: 1 }) === null, 'le brouillard se pose même à l\'arrêt');
  // Joueur 1 : ne peut pas attaquer un pilote pas encore parti.
  assert(E.apply(st, 1, { t: 'play', card: acc, target: 0 }), 'pas de coup dur avant le départ');
  assert.strictEqual(E.apply(st, 1, { t: 'play', card: go2 }), null);
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: go }), null);
  assert(E.apply(st, 1, { t: 'play', card: d75 }), '75 km refusés dans le brouillard');
  assert.strictEqual(E.apply(st, 1, { t: 'play', card: clear }), null);
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: d100 }), null);
  assert.strictEqual(st.players[0].km, 100);
  assert.strictEqual(E.apply(st, 1, { t: 'play', card: acc, target: 0 }), null);
  assert(!E.rolling(st.players[0]));
  assert(st.players[0].hand.includes(rep));
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: rep }), null);
  assert(!E.rolling(st.players[0]), 'il faut un nouveau départ après la réparation');
}

// Atout : annule le coup dur, fait rejouer ; Copilote : plus besoin de départ
{
  const C = picker();
  const stop = C('stop'), prio = C('prio'), d50 = C('d50');
  const st = setup([[prio, d50], [stop]]);
  st.players[0].battle = [C('go')];
  st.turn = 1;
  st.players[1].hand.push(C('d25'));
  // Le joueur 0 tient l'atout qui contre le drapeau rouge : coup fourré proposé.
  assert.strictEqual(E.apply(st, 1, { t: 'play', card: stop, target: 0 }), null);
  assert(st.pend && st.pend.who === 0, 'coup fourré proposé');
  assert.strictEqual(E.actor(st), 0);
  assert(E.apply(st, 1, { t: 'discard', card: st.players[1].hand[0] }), 'on attend la réponse');
  const before = st.players[0].hand.length;
  assert.strictEqual(E.apply(st, 0, { t: 'cf', yes: true }), null);
  assert.strictEqual(st.turn, 0, 'c\'est au pilote du coup fourré de jouer');
  assert.strictEqual(st.players[0].hand.length, before - 1 + 2, 'il pioche une carte, puis la pioche du tour');
  assert(E.rolling(st.players[0]), 'le drapeau rouge est parti');
  assert(st.players[0].safe[0].cf);
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: d50 }), null);
}
{
  const C = picker();
  const prio = C('prio'), d100 = C('d100');
  const st = setup([[prio, d100], [C('d25')]]);
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: prio }), null);
  assert.strictEqual(st.turn, 0, 'un atout fait rejouer');
  assert(E.rolling(st.players[0]), 'avec le copilote, pas besoin de départ');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: d100 }), null);
  assert.strictEqual(st.players[0].km, 100);
  const fog = C('fog'), stop = C('stop');
  st.players[1].hand.push(fog, stop);
  assert(E.apply(st, 1, { t: 'play', card: fog, target: 0 }), 'protégé du brouillard');
  assert(E.apply(st, 1, { t: 'play', card: stop, target: 0 }), 'protégé du drapeau rouge');
}

// Refus du coup fourré : le tour continue après l'attaquant
{
  const C = picker();
  const flat = C('flat'), proof = C('proof');
  const st = setup([[flat, C('d25')], [proof, C('d25')], [C('d25')]]);
  st.players[1].battle = [C('go')];
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: flat, target: 1 }), null);
  assert.strictEqual(E.apply(st, 1, { t: 'cf', yes: false }), null);
  assert.strictEqual(st.turn, 1, 'le joueur 1 joue ensuite normalement');
  assert(!E.rolling(st.players[1]));
  // Abattre l'atout plus tard annule la crevaison, et l'on roule de nouveau (départ dessous).
  assert.strictEqual(E.apply(st, 1, { t: 'play', card: proof }), null);
  assert(E.rolling(st.players[1]));
}

// 200 km : deux au plus ; arrivée à 1000 km pile ; points
{
  const C = picker();
  const a = C('d200'), b = C('d200'), c = C('d200'), d = C('d100');
  const st = setup([[a, b, c, d], [C('d25')]]);
  const p = st.players[0];
  p.battle = [C('go')]; p.km = 700; p.n200 = 0;
  st.players[1].hand.push(C('d25'), C('d25'));
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: a }), null);
  E.apply(st, 1, { t: 'discard', card: st.players[1].hand[0] });
  assert(E.apply(st, 0, { t: 'play', card: b }), 'au-delà de 1000 km');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: d }), null);
  assert.strictEqual(st.phase, 'roundEnd');
  assert.strictEqual(st.finisher, 0);
  const lines = st.res[0].lines.map(l => l[0]);
  assert(lines.includes('trip') && lines.includes('capot') && !lines.includes('safeTrip'));
  assert.strictEqual(st.res[0].pts, 1000 + 400 + 500);
  assert.strictEqual(E.apply(st, 0, { t: 'next' }), null);
  assert.strictEqual(st.round, 2);
  assert.strictEqual(st.phase, 'play');
  const st2 = setup([[C('d200')], [C('d25')]]);
  st2.players[0].battle = [C('go')]; st2.players[0].n200 = 2;
  assert(E.apply(st2, 0, { t: 'play', card: st2.players[0].hand.find(x => E.kind(x) === 'd200') }), 'trois 200 km refusés');
}

// Vue : la main des autres est cachée, et la carte piochée aussi
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }]);
  const v = E.view(st, 0), o = 1 - st.turn;
  assert.strictEqual(v.players[1].hand, null);
  assert(v.ev.filter(e => e.t === 'turn' && e.who !== 0).every(e => e.card === null));
  assert(Array.isArray(E.view(st, o).players[o].hand));
}

// Parties simulées
const N = +(process.argv[2] || 60);
let roundsMax = 0, turnsMax = 0, finished = 0, rounds = 0, cfs = 0;
const wins = [0, 0, 0];
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 3);
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'Bot' + k, bot: true })), { target: g % 4 ? 5000 : 0 });
  const levels = st.players.map((p, k) => (k + g) % 3);
  let guard = 0;
  while (st.phase !== 'over' && guard++ < 20000) {
    if (st.phase === 'roundEnd') {
      rounds++; if (st.finisher != null) finished++;
      assert.strictEqual(E.apply(st, 0, { t: 'next' }), null);
      continue;
    }
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: levels[i] });
    const err = E.apply(st, i, a);
    if (err) throw new Error('Partie ' + g + ' : ' + err + ' ' + JSON.stringify(a));
    if (a.t === 'cf' && a.yes) cfs++;
    // Aucune carte perdue ni dupliquée, jamais plus de 1000 km ni plus de deux 200.
    if (st.phase === 'play') {
      const all = [].concat(st.deck, st.discard, ...st.players.map(p => [].concat(p.hand, p.battle, p.speed, p.dist, p.safe.map(x => x.id))));
      assert.strictEqual(all.length, 106, 'carte perdue');
      assert.strictEqual(new Set(all).size, 106, 'carte dupliquée');
      st.players.forEach(p => { assert(p.km <= E.GOAL); assert(p.n200 <= 2); assert(p.hand.length <= E.HAND + 1); });
    }
  }
  assert.strictEqual(st.phase, 'over', 'la partie doit finir');
  if (st.res && st.finisher != null) finished++;
  rounds++;
  roundsMax = Math.max(roundsMax, st.round);
  turnsMax = Math.max(turnsMax, st.turns);
  wins[levels[st.winner]]++;
}
console.log(`${N} parties simulées sans erreur (${rounds} manches, ${finished} terminées à 1000 km, ${cfs} coups fourrés, au plus ${roundsMax} manches par partie). Victoires par niveau de bot : 0 → ${wins[0]}, 1 → ${wins[1]}, 2 → ${wins[2]}.`);
