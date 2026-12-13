// Vérifie le moteur puis simule des parties entre bots : node senat/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Le paquet et les missions
{
  assert.strictEqual(E.CARDS.length, 84);
  E.FACTIONS.forEach(f => assert.strictEqual(E.CARDS.filter(c => c.f === f).length, 14));
  assert.strictEqual(E.MISSION_LIST.length, 18);
  [2, 3, 4, 5].forEach(n => assert.strictEqual((E.DECK_FOR[n] / 3) % n, 0, 'même nombre de tours pour tous à ' + n));
}

// Outils : une partie à deux, mains choisies.
function setup(n) {
  const st = E.newGame(Array.from({ length: n || 2 }, (_, k) => ({ name: 'J' + k })), {}, () => 0.1);
  st.players.forEach(p => { p.hand = []; });
  st.deck = E.CARDS.map(c => c.id); st.removed = 0; st.turn = 0; st.used = {};
  const give = (k, pred) => { const j = st.deck.findIndex(id => pred(E.CARDS[id])); assert(j >= 0); const id = st.deck.splice(j, 1)[0]; st.players[k].hand.push(id); return id; };
  return { st, give };
}

// Une carte par destination, puis fin du tour
{
  const { st, give } = setup();
  const a = give(0, c => c.t === 'senator' && c.f === 'f0');
  const b = give(0, c => c.t === 'patrician' && c.f === 'f0');
  const s = give(0, c => c.t === 'spy' && c.f === 'f1');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: b, to: 'senate', side: 'up' }), null);
  assert(E.apply(st, 0, { t: 'play', card: a, to: 'senate', side: 'up' }), 'deux cartes au Sénat refusées');
  assert(E.apply(st, 1, { t: 'play', card: a, to: 'mine' }), 'hors de son tour refusé');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: a, to: 'mine' }), null);
  assert.strictEqual(E.balance(st.senate, 'f0'), 2);
  assert.strictEqual(E.domPoints(st.senate, st.players[0].dom), 1);
  assert(E.apply(st, 0, { t: 'play', card: s, to: 'rival', target: 0 }), 'on ne se vise pas soi-même');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: s, to: 'rival', target: 1 }), null);
  assert.strictEqual(st.turn, 1, 'tour suivant après 3 cartes');
  assert.strictEqual(st.players[1].hand.length, 3);
  // L'espion est masqué pour celui qui le reçoit, connu de celui qui l'a posé.
  const v1 = E.view(st, 1), v0 = E.view(st, 0);
  assert.strictEqual(v1.players[1].dom[0].id, null);
  assert.strictEqual(v0.players[1].dom[0].id, s);
  assert(!JSON.stringify(v1).includes('"card":' + s + ','), 'aucun événement ne trahit l\'espion');
  assert.strictEqual(v1.players[0].miss, null, 'missions des autres cachées');
}

// Sicaire et prétorien
{
  const { st, give } = setup();
  const g = give(1, c => c.t === 'guard' && c.f === 'f2');
  const x = give(1, c => c.t === 'senator' && c.f === 'f2');
  st.players[1].hand = [];
  st.players[1].dom.push({ id: g, tok: 'g', hid: false, by: 1 }, { id: x, tok: 'x', hid: false, by: 1 });
  const k1 = give(0, c => c.t === 'sicarius');
  give(0, c => c.t === 'senator'); give(0, c => c.t === 'senator');
  assert(E.apply(st, 0, { t: 'play', card: k1, to: 'rival', target: 1, kill: 'g' }), 'prétorien intouchable');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: k1, to: 'rival', target: 1, kill: 'x' }), null);
  assert.deepStrictEqual(st.players[1].dom.map(d => d.id), [g, k1]);
  assert.strictEqual(st.players[0].kills, 1);
  assert.deepStrictEqual(st.out, [x]);
  const n = st.players[0].hand[0];
  assert(E.apply(st, 0, { t: 'play', card: n, to: 'mine', kill: 'g' }), 'seul un sicaire tue');
}

// Parties simulées
const N = +(process.argv[2] || 100);
let turnsMax = 0;
const wins = [0, 0, 0, 0, 0];
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 4);
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'Bot' + k, bot: true })));
  const levels = st.players.map((p, k) => k % 3);
  let guard = 0;
  while (st.phase === 'play' && guard++ < 1000) {
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: levels[i] });
    const err = E.apply(st, i, a);
    if (err) throw new Error('Partie ' + g + ' : ' + err + ' ' + JSON.stringify(a));
    // Aucune carte perdue ni dupliquée.
    const all = [].concat(st.deck, st.out, st.senate.map(x => x.id), ...st.players.map(p => p.hand.concat(p.dom.map(x => x.id))));
    assert.strictEqual(new Set(all).size, all.length, 'carte dupliquée');
    assert.strictEqual(all.length + st.removed, E.CARDS.length, 'carte perdue');
  }
  assert.strictEqual(st.phase, 'over', 'la partie doit finir');
  assert.strictEqual(st.turns, E.DECK_FOR[n] / 3, 'nombre de tours');
  turnsMax = Math.max(turnsMax, st.turns);
  wins[levels[st.winner]]++;
}
console.log(`${N} parties simulées sans erreur (au plus ${turnsMax} tours). Victoires par niveau de bot : 0 → ${wins[0]}, 1 → ${wins[1]}, 2 → ${wins[2]}.`);
