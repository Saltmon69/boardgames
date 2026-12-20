// Vérifie le moteur puis simule des parties entre bots : node delta/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Les tuiles
{
  assert.strictEqual(E.TILES.length, 56);
  assert.strictEqual(E.TILES.filter(t => E.isTriple(t.id)).length, 6);
  assert.strictEqual(new Set(E.TILES.map(t => t.v.join())).size, 56);
}

// Géométrie : voisines réciproques, coins partagés par un côté.
{
  for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) {
    const cs = E.corners(x, y).map(c => c.join());
    E.sides(x, y).forEach(([a, b, opp]) => {
      assert(E.sides(a, b).some(([c, d]) => c === x && d === y), 'voisine réciproque');
      const shared = E.corners(a, b).map(c => c.join()).filter(k => cs.includes(k));
      assert.strictEqual(shared.length, 2, 'un côté = deux coins communs');
      assert(!shared.includes(cs[opp]), 'le coin opposé n\'est pas sur ce côté');
    });
    E.corners(x, y).forEach(([u, l]) => assert(E.around(u, l).some(([c, d]) => c === x && d === y), 'la case est autour de son coin'));
  }
}

// Outils : une partie à deux, mains choisies.
function setup(n) {
  const st = E.newGame(Array.from({ length: n || 2 }, (_, k) => ({ name: 'J' + k })), {}, () => 0.3);
  st.players.forEach(p => { p.hand = []; });
  st.pool = E.TILES.map(t => t.id); st.turn = 0; st.drawn = 0;
  const T = (a, b, c) => E.TILES.find(t => t.v.join() === [a, b, c].join()).id;
  const give = (k, id) => { const j = st.pool.indexOf(id); if (j >= 0) st.pool.splice(j, 1); st.players[k].hand.push(id); return id; };
  return { st, T, give };
}

// Première tuile, accord des coins, refus.
{
  const { st, T, give } = setup();
  const a = give(0, T(5, 5, 5)), b = give(1, T(1, 5, 5)), c = give(0, T(0, 1, 2)); give(1, T(0, 0, 0));
  assert(E.apply(st, 0, { t: 'place', id: a, x: 3, y: 0, r: 0 }), 'la première tuile va au centre');
  assert.strictEqual(E.apply(st, 0, { t: 'place', id: a, x: 0, y: 0, r: 0 }), null);
  assert.strictEqual(st.players[0].score, 15 + E.BONUS.open, 'ouverture par un triple');
  assert.strictEqual(st.turn, 1);
  // (1,0) pointe vers le bas et touche (0,0) par son côté gauche : coins haut gauche et bas = 5.
  const ok = [0, 1, 2].filter(r => E.legal(st, b, 1, 0, r));
  assert.strictEqual(ok.length, 1, 'une seule rotation pose 5-5 contre 5-5');
  assert(E.apply(st, 1, { t: 'place', id: b, x: 1, y: 0, r: (ok[0] + 1) % 3 }), 'chiffres différents refusés');
  assert.strictEqual(E.apply(st, 1, { t: 'place', id: b, x: 1, y: 0, r: ok[0] }), null);
  assert.strictEqual(st.players[1].score, 11);
  assert(E.apply(st, 0, { t: 'place', id: c, x: 5, y: 5, r: 0 }), 'hors du plateau refusé');
}

// Pioche, passe, pénalités
{
  const { st, T, give } = setup();
  give(0, T(5, 5, 5)); give(1, T(0, 0, 0)); give(1, T(0, 0, 1));
  assert.strictEqual(E.apply(st, 0, { t: 'place', id: T(5, 5, 5), x: 0, y: 0, r: 0 }), null);
  // Le joueur 0 a posé sa seule tuile : manche gagnée.
  assert.notStrictEqual(st.phase, 'play');
  assert.strictEqual(st.res.winner, 0);
  assert.strictEqual(st.res.gain, E.OUT_BONUS + 1);
}
{
  const { st, T, give } = setup();
  give(0, T(5, 5, 5)); give(0, T(4, 4, 4)); give(1, T(0, 0, 0)); give(1, T(0, 0, 1));
  E.apply(st, 0, { t: 'place', id: T(5, 5, 5), x: 0, y: 0, r: 0 });
  assert(E.apply(st, 1, { t: 'pass' }), 'passer sans avoir pioché refusé');
  st.pool = st.pool.filter(id => E.TILES[id].v[0] < 5 && E.TILES[id].v[2] < 5);   // rien ne va
  for (let k = 0; k < 3; k++) assert.strictEqual(E.apply(st, 1, { t: 'draw' }), null);
  assert(E.apply(st, 1, { t: 'draw' }), 'pas plus de 3 pioches');
  assert.strictEqual(E.apply(st, 1, { t: 'pass' }), null);
  assert.strictEqual(st.players[1].score, -3 * E.DRAW_PEN - E.PASS_PEN);
  assert.strictEqual(st.players[1].hand.length, 5);
  assert.strictEqual(st.turn, 0);
}

// Pont du Nil, Pyramide, Soleil de Râ (plateaux montés à la main, que des 5)
{
  const { T } = setup();
  const board = cells => { const B = { board: {}, vx: {} }; cells.forEach(([x, y]) => { B.board[E.key(x, y)] = { id: T(5, 5, 5), r: 0, by: 0, n: 1 }; E.corners(x, y).forEach(([u, l]) => { B.vx[E.key(u, l)] = 5; }); }); return B; };
  const t = T(5, 5, 5);
  // Pont : (1,0) touche (0,0) par son côté gauche ; sa pointe opposée (3,0) est un coin de (3,−1).
  assert.deepStrictEqual(E.scorePlace(board([[0, 0], [3, -1]]), t, 1, 0, 0).bonus, ['bridge']);
  assert.deepStrictEqual(E.scorePlace(board([[0, 0]]), t, 1, 0, 0).bonus, [], 'sans la seconde tuile, pas de pont');
  // Pyramide : (0,0) et ses trois voisines.
  assert.deepStrictEqual(E.scorePlace(board([[0, 0], [-1, 0], [1, 0]]), t, 0, 1, 0).bonus, ['pyr']);
  // Soleil : les 6 cases autour du point (1,1).
  const ar = E.around(1, 1);
  const sun = E.scorePlace(board(ar.slice(0, 5)), t, ar[5][0], ar[5][1], 0);
  assert.deepStrictEqual(sun.bonus.slice().sort(), ['pyr', 'sun'], 'soleil (qui contient aussi une pyramide)');
  assert.strictEqual(sun.pts, 15 + E.BONUS.pyr + E.BONUS.sun);
}

// Vue : main des autres cachée pendant la manche.
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }]);
  const v = E.view(st, 1);
  assert.strictEqual(v.players[0].hand, null);
  assert.strictEqual(v.players[1].hand.length, 7);
  assert.strictEqual(v.pool, 56 - 21);
}

// Parties simulées entre bots
const N = +(process.argv[2] || 100);
let rounds = 0, maxMoves = 0;
const bonusCount = { open: 0, pyr: 0, bridge: 0, sun: 0 };
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 5);
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'B' + k, bot: true })), { target: [0, 200, 400][g % 3] });
  let moves = 0;
  while (st.phase !== 'over') {
    if (st.phase === 'roundEnd') { assert.strictEqual(E.apply(st, 0, { t: 'next' }), null); continue; }
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: g % 3 });
    const err = E.apply(st, i, a);
    assert.strictEqual(err, null, 'coup de bot refusé : ' + err + ' ' + JSON.stringify(a));
    if (a.t === 'place') st.ev.filter(e => e.t === 'place').pop().bonus.forEach(b => { bonusCount[b]++; });
    // Aucune tuile perdue ni dupliquée.
    const all = Object.values(st.board).map(c => c.id).concat(st.pool, ...st.players.map(p => p.hand));
    if (st.phase === 'play') {
      assert.strictEqual(all.length, 56, 'toutes les tuiles sont quelque part');
      assert.strictEqual(new Set(all).size, 56, 'aucune tuile en double');
    }
    if (st.phase !== 'play') rounds++;
    moves++;
    assert(moves < 20000, 'partie interminable');
  }
  maxMoves = Math.max(maxMoves, moves);
  assert(st.winner != null);
}
console.log(`${N} parties, ${rounds} manches, ${maxMoves} coups au plus. Bonus vus :`, bonusCount);
console.log('Tout est bon.');
