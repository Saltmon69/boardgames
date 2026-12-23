// Vérifie le moteur puis simule des parties entre bots : node azulejo/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

function setup(n, opts) {
  const st = E.newGame(Array.from({ length: n || 2 }, (_, k) => ({ name: 'J' + k })), opts, () => 0);
  st.turn = 0;
  st.players.forEach(p => { p.rolled = true; });   // premier lancer déjà passé, sauf test dédié
  return st;
}
const roll = (st, i, d) => assert.strictEqual(E.apply(st, i, { t: 'roll' }, () => (d - 1) / 6 + 0.01), null);
const move = (st, i, k) => assert.strictEqual(E.apply(st, i, { t: 'move', k }), null);
const P = E.PEN;

// Cases sûres : les 12 du plateau espagnol (numérotées de 1 à 68, la case 5 étant le départ de la couleur 0).
assert.deepStrictEqual(Array.from({ length: E.N }, (_, a) => a).filter(E.isSafe).map(a => (a + 4) % 68 + 1).sort((a, b) => a - b),
  [5, 12, 17, 22, 29, 34, 39, 46, 51, 56, 63, 68]);

// Premier lancer de chaque joueur : un pion sort quel que soit le dé, puis il faut un 5.
{
  const st = setup(2);
  st.players.forEach(p => { p.rolled = false; });
  roll(st, 0, 2);
  assert.deepStrictEqual(E.moves(st).map(m => [m.k, m.to]), [[0, 0]]);
  move(st, 0, 0);
  assert.strictEqual(st.turn, 1);
  roll(st, 1, 6); move(st, 1, 0);
  assert.strictEqual(st.turn, 1, 'un 6 fait rejouer');
  roll(st, 1, 3);
  assert.deepStrictEqual(E.moves(st).map(m => [m.k, m.to]), [[0, 3]], 'la sortie libre ne sert qu\'une fois');
  const s2 = setup(2, { quick: true });
  s2.players[0].rolled = false;
  roll(s2, 0, 2);
  assert.deepStrictEqual(E.moves(s2).map(m => m.to), [2], 'départ lancé : pas de sortie libre en plus');
}

// Sortie sur un 5, obligatoire ; bloquée par deux de ses pions.
{
  const st = setup(2);
  roll(st, 0, 6);
  assert.strictEqual(st.turn, 0, 'un 6 injouable fait quand même rejouer');
  roll(st, 0, 5); move(st, 0, 0);
  assert.deepStrictEqual(st.players[0].pawns, [0, P, P, P]);
  assert.strictEqual(st.turn, 1);
  st.turn = 0; st.players[0].pawns = [0, 10, P, P];
  roll(st, 0, 5);
  assert.deepStrictEqual(E.moves(st).map(m => m.k), [2], 'le 5 oblige à sortir');
  assert(E.apply(st, 0, { t: 'move', k: 1 }));
  move(st, 0, 2);
  st.turn = 0;
  roll(st, 0, 5);
  assert.deepStrictEqual(E.moves(st).map(m => m.k), [0, 1, 2], 'départ plein : on joue le 5 avec un autre pion');
}

// Sortie sur une case de départ pleine : le dernier adversaire arrivé est mangé, prime de 20.
{
  const st = setup(2), foe = st.players[1];
  foe.pawns = [34, 34, P, P]; foe.at = [3, 8, 0, 0];     // (34 + 34) % 68 = 0
  st.players[0].pawns = [P, P, P, P];
  roll(st, 0, 5); move(st, 0, 0);
  assert.deepStrictEqual(foe.pawns, [34, P, P, P]);
  assert.strictEqual(st.step, 'move'); assert.strictEqual(st.count, 20); assert.strictEqual(st.why, 'cap');
  move(st, 0, 0);
  assert.strictEqual(st.players[0].pawns[0], 20);
  assert.strictEqual(st.turn, 1);
}

// Prise, case sûre, barrière.
{
  const st = setup(2), me = st.players[0], foe = st.players[1];
  me.pawns = [1, P, P, P]; foe.pawns = [37, P, P, P];     // case absolue 3
  assert.strictEqual(E.stepOf(st, 0, 0, 2).cap.i, 1);
  foe.pawns = [41, P, P, P];                              // case absolue 7, sûre
  assert.strictEqual(E.stepOf(st, 0, 0, 6).cap, null);
  foe.pawns = [37, 37, P, P];
  assert.strictEqual(E.stepOf(st, 0, 0, 2), null, 'on ne se pose pas sur une barrière');
  assert.strictEqual(E.stepOf(st, 0, 0, 3), null, 'on ne la franchit pas');
  me.pawns = [1, 3, 3, P]; foe.pawns = [P, P, P, P];
  assert.strictEqual(E.stepOf(st, 0, 0, 3), null, 'même la sienne');
  roll(st, 0, 6);
  assert.deepStrictEqual(E.moves(st).map(m => m.k), [1, 2], 'un 6 oblige à ouvrir');
}

// 6 qui vaut 7, trois 6, couloir protégé.
{
  const st = setup(2), me = st.players[0];
  me.pawns = [10, 20, 30, 40];
  roll(st, 0, 6); assert.strictEqual(st.count, 7); move(st, 0, 0);
  roll(st, 0, 6); move(st, 0, 1);
  assert.deepStrictEqual(me.pawns, [17, 27, 30, 40]);
  roll(st, 0, 6);
  assert.deepStrictEqual(me.pawns, [17, P, 30, 40]);
  assert.strictEqual(st.turn, 1); assert.strictEqual(st.sixes, 0);
  st.turn = 0; me.pawns = [10, 20, 30, 60];
  roll(st, 0, 6); move(st, 0, 0); roll(st, 0, 6); move(st, 0, 3); roll(st, 0, 6);
  assert.strictEqual(me.pawns[3], 67, 'dans le couloir, il reste');
}

// Fontaine : nombre exact, prime de 10 jouée ou perdue, victoire.
{
  const st = setup(2), me = st.players[0];
  me.pawns = [68, 5, P, P];
  assert.strictEqual(E.stepOf(st, 0, 0, 4), null);
  roll(st, 0, 3); move(st, 0, 0);
  assert.strictEqual(me.pawns[0], E.HOME);
  assert.strictEqual(st.count, 10); move(st, 0, 1);
  assert.strictEqual(me.pawns[1], 15); assert.strictEqual(st.turn, 1);
  st.turn = 0; me.pawns = [68, P, P, P];
  roll(st, 0, 3); move(st, 0, 0);
  assert.strictEqual(st.turn, 1, 'prime perdue, au suivant');
  const s1 = setup(2, { goal: 1, quick: true });
  assert.strictEqual(s1.players[0].pawns[0], 0);
  s1.players[0].pawns[0] = 70; roll(s1, 0, 1); move(s1, 0, 0);
  assert.strictEqual(s1.phase, 'over'); assert.deepStrictEqual(s1.rank, [0, 1]);
}

// Parties simulées entre bots.
const N = +(process.argv[2] || 100);
let most = 0, caps = 0, rolls = 0;
const OPTS = [{}, { quick: true }, { goal: 2 }, { goal: 1, quick: true }];
for (let g = 0; g < N; g++) {
  const st = E.newGame(Array.from({ length: 2 + g % 3 }, (_, k) => ({ name: 'B' + k, bot: true })), OPTS[g % OPTS.length]);
  let n = 0;
  while (st.phase !== 'over') {
    const i = E.actor(st), a = E.botAction(st, i, { level: g % 3 });
    assert(a, 'le bot doit avoir un coup');
    assert.strictEqual(E.apply(st, i, a), null);
    const cells = {};
    st.players.forEach((p, j) => p.pawns.forEach(r => {
      assert(Number.isInteger(r) && r >= P && r <= E.HOME);
      if (r < 0 || r === E.HOME) return;
      const c = E.onTrack(r) ? 'c' + E.absOf(p.col, r) : j + 'r' + r;
      (cells[c] || (cells[c] = [])).push(j);
    }));
    Object.entries(cells).forEach(([c, l]) => {
      assert(l.length <= 2, 'plus de deux pions sur une case');
      if (l.length === 2 && l[0] !== l[1]) assert(E.isSafe(+c.slice(1)), 'deux couleurs hors d\'une case sûre');
    });
    assert(++n < 40000, 'partie interminable');
  }
  assert(E.homeCount(st.players[st.winner]) >= st.opts.goal);
  most = Math.max(most, n); rolls += st.rolls; caps += st.players.reduce((s, p) => s + p.caps, 0);
}
console.log(`${N} parties, ${Math.round(rolls / N)} lancers en moyenne, ${most} actions au plus, ${caps} prises.`);
console.log('Tout est bon.');
