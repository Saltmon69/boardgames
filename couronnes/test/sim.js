// Vérifie le moteur puis simule des parties entre bots : node couronnes/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Le paquet
{
  assert.strictEqual(E.CARDS.length, 108);
  const by = k => E.CARDS.filter(c => c.k === k).length;
  assert.strictEqual(by('money'), 20);
  assert.strictEqual(by('prop'), 28);
  assert.strictEqual(by('wild'), 13);
  assert.strictEqual(by('action'), 34);
  assert.strictEqual(by('rent'), 13);
}

// Outils : une partie à deux, mains vidées, cartes choisies.
function setup() {
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], {}, () => 0.1);
  st.turn = 0; st.plays = 0; st.pend = null;
  st.players.forEach(p => { st.deck.push(...p.hand); p.hand = []; });
  // Donne au joueur k une carte du paquet qui vérifie pred.
  const give = (k, pred) => { const j = st.deck.findIndex(id => pred(E.CARDS[id])); assert(j >= 0); const id = st.deck.splice(j, 1)[0]; st.players[k].hand.push(id); return id; };
  return { st, give };
}

// Poser, payer, Veto
{
  const { st, give } = setup();
  const a = give(0, c => c.k === 'prop' && c.c[0] === 't7');
  const b = give(0, c => c.k === 'prop' && c.c[0] === 't7');
  const rent = give(0, c => c.k === 'rent' && c.c.includes('t7'));
  assert.strictEqual(E.apply(st, 0, { t: 'prop', card: a }), null);
  assert.strictEqual(E.apply(st, 0, { t: 'prop', card: b }), null);
  assert(E.complete(st.players[0], 't7'));
  assert.strictEqual(E.rentOf(st.players[0], 't7'), 8);
  assert(E.apply(st, 0, { t: 'bank', card: rent }) === null);
  assert(E.apply(st, 0, { t: 'prop', card: a }), 'une 4e carte doit être refusée');
}
{
  const { st, give } = setup();
  const a = give(0, c => c.k === 'prop' && c.c[0] === 't4');
  const rent = give(0, c => c.k === 'rent' && c.c.includes('t4'));
  const m5 = give(1, c => c.k === 'money' && c.v === 5);
  const m1 = give(1, c => c.k === 'money' && c.v === 1);
  st.players[1].bank.push(...st.players[1].hand.splice(0)); // B a 6 écus au trésor
  E.apply(st, 0, { t: 'prop', card: a });
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: rent, land: 't4' }), null);
  assert(st.pend && st.pend.amount === 2);
  assert.strictEqual(E.responder(st), 1);
  assert(E.apply(st, 1, { t: 'pay', cards: [m1] }), 'payer trop peu doit être refusé');
  assert.strictEqual(E.apply(st, 1, { t: 'pay', cards: [m5] }), null);
  assert.strictEqual(st.pend, null);
  assert.deepStrictEqual(st.players[0].bank, [m5]);
}
{
  const { st, give } = setup();
  const prop = give(1, c => c.k === 'prop' && c.c[0] === 't3');
  st.turn = 1; st.plays = 0;
  E.apply(st, 1, { t: 'prop', card: prop });
  st.turn = 0; st.plays = 0;
  const steal = give(0, c => c.a === 'steal');
  const no1 = give(1, c => c.a === 'no');
  const no2 = give(0, c => c.a === 'no');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: steal, target: 1, prop }), null);
  assert.strictEqual(E.responder(st), 1);
  assert.strictEqual(E.apply(st, 1, { t: 'no', card: no1 }), null);
  assert.strictEqual(E.responder(st), 0);
  assert.strictEqual(E.apply(st, 0, { t: 'no', card: no2 }), null);
  // B n'a plus de Veto : le vol passe tout seul.
  assert.strictEqual(st.pend, null);
  assert(st.players[0].props.some(x => x.id === prop));
}
// Siège avec bâtiments, puis bâtiment rendu au trésor quand le domaine se brise
{
  const { st, give } = setup();
  const p1 = give(1, c => c.k === 'prop' && c.c[0] === 't0');
  const p2 = give(1, c => c.k === 'prop' && c.c[0] === 't0');
  const house = give(1, c => c.a === 'house');
  st.turn = 1; st.plays = 0;
  E.apply(st, 1, { t: 'prop', card: p1 }); E.apply(st, 1, { t: 'prop', card: p2 });
  assert.strictEqual(E.apply(st, 1, { t: 'play', card: house, land: 't0' }), null);
  assert.strictEqual(E.rentOf(st.players[1], 't0'), 2 + E.HOUSE);
  st.turn = 0; st.plays = 0;
  const seize = give(0, c => c.a === 'seize');
  assert.strictEqual(E.apply(st, 0, { t: 'play', card: seize, target: 1, land: 't0' }), null);
  assert(E.complete(st.players[0], 't0'));
  assert.strictEqual(st.players[0].build.t0.house, house);
  assert.strictEqual(st.players[1].props.length, 0);
}
// Fin de tour : 7 cartes au plus
{
  const { st, give } = setup();
  for (let k = 0; k < 9; k++) give(0, c => c.k === 'money');
  assert(E.apply(st, 0, { t: 'end' }), 'il faut défausser');
  assert.strictEqual(E.apply(st, 0, { t: 'end', discard: st.players[0].hand.slice(0, 2) }), null);
  assert.strictEqual(st.players[0].hand.length, 7);
  assert.strictEqual(st.turn, 1);
}

// Parties complètes entre bots
const N = +(process.argv[2] || 200);
let games = 0, turns = 0, capped = 0;
const wins = [0, 0, 0];
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const n = 2 + (g % (E.MAXP - 1));
  const st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'B' + i, bot: true })));
  const lv = st.players.map((p, i) => i % 3);
  let guard = 0;
  while (st.phase !== 'over') {
    assert(++guard < 20000, 'partie bloquée');
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: lv[i] });
    assert(a, 'aucune action pour ' + i);
    const err = E.apply(st, i, a);
    assert.strictEqual(err, null, JSON.stringify(a) + ' ' + err);
    // Aucune carte ne se perd ni ne se duplique.
    const all = st.deck.concat(st.discard);
    st.players.forEach(p => { all.push(...p.hand, ...p.bank, ...p.props.map(x => x.id)); Object.values(p.build).forEach(b => { if (b.house != null) all.push(b.house); if (b.hotel != null) all.push(b.hotel); }); });
    if (guard % 50 === 0 || st.phase === 'over') {
      assert.strictEqual(all.length, 108, 'cartes perdues ou dupliquées');
      assert.strictEqual(new Set(all).size, 108, 'carte en double');
    }
  }
  games++; turns += st.turns;
  if (st.players.every(p => E.setsOf(p) < E.WIN_SETS)) capped++;
  wins[lv[st.winner]]++;
}
console.log(`OK : ${games} parties, ${(turns / games).toFixed(1)} tours en moyenne, ${capped} arrêtées par la limite de tours. Victoires par niveau (0/1/2) : ${wins.join(' / ')}. ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
