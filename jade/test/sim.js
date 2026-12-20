// Vérifie le moteur puis simule des parties entre bots : node jade/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Les tuiles
{
  assert.strictEqual(E.TILES.length, 106);
  assert.strictEqual(E.TILES.filter(t => t.j).length, 2);
  E.COLORS.forEach(c => assert.strictEqual(E.TILES.filter(t => t.c === c).length, 26));
}
// Retrouver une tuile : couleur (0..3), nombre, exemplaire (0 ou 1).
const T = (c, n, k) => c * 26 + (k || 0) * 13 + (n - 1);
const J1 = 104, J2 = 105;

// Combinaisons
{
  assert(E.validSet([T(0, 3), T(0, 4), T(0, 5)]), 'suite simple');
  assert(E.validSet([T(0, 5), T(0, 3), T(0, 4)]), 'suite dans le désordre');
  assert(!E.validSet([T(0, 3), T(1, 4), T(0, 5)]), 'suite de deux couleurs');
  assert(!E.validSet([T(0, 12), T(0, 13), T(0, 1)]), '1 ne suit pas 13');
  assert(E.validSet([T(0, 3), J1, T(0, 5)]), 'joker dans un trou');
  assert(E.validSet([T(0, 12), T(0, 13), J1]), 'joker en tête de suite quand on est à 13');
  assert.deepStrictEqual(E.arrange([T(0, 12), T(0, 13), J1]).vals, [11, 12, 13]);
  assert(E.validSet([T(0, 7), T(1, 7), T(2, 7)]), 'série de 3');
  assert(E.validSet([T(0, 7), T(1, 7), T(2, 7), T(3, 7)]), 'série de 4');
  assert(!E.validSet([T(0, 7), T(0, 7, 1), T(2, 7)]), 'série avec deux fois la même couleur');
  assert(!E.validSet([T(0, 7), T(1, 7), T(2, 7), T(3, 7), J1]), 'série de 5');
  assert(E.validSet([T(0, 7), J1, T(2, 7)]), 'série avec joker');
  assert(!E.validSet([T(0, 7), T(1, 7)]), 'deux tuiles ne suffisent pas');
  // L'ordre choisi par le joueur est gardé : J 5 6 (4-5-6) plutôt que 5 6 J (5-6-7).
  assert.deepStrictEqual(E.arrange([J1, T(1, 5), T(1, 6)]).vals, [4, 5, 6]);
  assert.deepStrictEqual(E.arrange([T(1, 5), T(1, 6), J1]).vals, [5, 6, 7]);
  assert.strictEqual(E.arrange([T(0, 10), T(0, 11), T(0, 12)]).pts, 33);
}

// Une partie à deux, chevalets choisis.
function setup(racks) {
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], {}, () => 0.1);
  const used = new Set([].concat(...racks));
  st.pool = E.TILES.map(t => t.id).filter(id => !used.has(id));
  st.players.forEach((p, k) => { p.rack = racks[k].slice(); });
  st.turn = 0; st.table = [];
  return st;
}

// Première pose : 30 points, seulement avec ses tuiles
{
  const st = setup([[T(0, 3), T(0, 4), T(0, 5), T(1, 10), T(2, 10), T(3, 10), T(1, 1)], [T(2, 2), T(2, 3), T(2, 4), T(3, 9)]]);
  assert(E.apply(st, 0, { t: 'play', sets: [[T(0, 3), T(0, 4), T(0, 5)]] }), '12 points ne suffisent pas');
  assert.strictEqual(E.apply(st, 0, { t: 'play', sets: [[T(0, 3), T(0, 4), T(0, 5)], [T(1, 10), T(2, 10), T(3, 10)]] }), null);
  assert(st.players[0].opened);
  assert.strictEqual(st.players[0].rack.length, 1);
  assert.strictEqual(st.turn, 1);
  // B n'a pas fait sa première pose : il ne peut pas compléter la suite de A.
  assert(E.apply(st, 1, { t: 'play', sets: [[T(0, 3), T(0, 4), T(0, 5)], [T(1, 10), T(2, 10), T(3, 10)], [T(2, 2), T(2, 3), T(2, 4)]] }), '9 points refusés');
  const pool = st.pool.length;
  assert.strictEqual(E.apply(st, 1, { t: 'draw' }), null);
  assert.strictEqual(st.pool.length, pool - 1);
  assert.strictEqual(st.players[1].rack.length, 5);
  // Ce que B a pioché n'est pas visible par A.
  const vA = E.view(st, 0);
  assert.strictEqual(vA.players[1].rack, null);
  assert.strictEqual(vA.ev.filter(e => e.t === 'draw').every(e => e.tile === null), true);
}

// Réorganiser la table après sa première pose ; ne rien reprendre sur son chevalet
{
  const st = setup([[T(0, 6), T(1, 6), J1], [T(2, 1)]]);
  st.players[0].opened = true;
  st.table = [[T(0, 3), T(0, 4), T(0, 5), T(0, 6, 1)], [T(2, 6), T(3, 6), J2]];
  // Couper/échanger : on remplace le joker de la série par un 6 et on garde le joker pour une nouvelle série.
  assert(E.apply(st, 0, { t: 'play', sets: [[T(0, 3), T(0, 4), T(0, 5)], [T(2, 6), T(3, 6)], [T(0, 6, 1), T(1, 6), J2, J1, T(0, 6)]] }), 'combinaisons invalides refusées');
  assert(E.apply(st, 0, { t: 'play', sets: [[T(0, 3), T(0, 4), T(0, 5), T(0, 6, 1)]] }), 'les tuiles de la table restent');
  assert.strictEqual(E.apply(st, 0, { t: 'play', sets: [[T(0, 3), T(0, 4), T(0, 5)], [T(2, 6), T(3, 6), T(1, 6)], [T(0, 6, 1), J2, J1]] }), null, 'réorganisation libre');
  assert.deepStrictEqual(st.players[0].rack, [T(0, 6)]);
}

// Fin : chevalet vide, et points
{
  const st = setup([[T(0, 7), T(1, 7), T(2, 7)], [T(3, 13), J1]]);
  st.players[0].opened = true;
  assert.strictEqual(E.apply(st, 0, { t: 'play', sets: [[T(0, 7), T(1, 7), T(2, 7)]] }), null);
  assert.strictEqual(st.phase, 'over');
  assert.strictEqual(st.winner, 0);
  assert.deepStrictEqual(st.results.map(r => r.pts), [43, -43]);
}

// Réserve vide : un tour complet sans pose termine la manche
{
  const st = setup([[T(0, 2)], [T(1, 9), T(1, 1)]]);
  st.pool = [];
  assert.strictEqual(E.apply(st, 0, { t: 'draw' }), null);
  assert.strictEqual(E.apply(st, 1, { t: 'draw' }), null);
  assert.strictEqual(st.phase, 'over');
  assert.strictEqual(st.winner, 0);
}

// Les bots trouvent une première pose et des compléments
{
  const st = setup([[T(0, 10), T(0, 11), T(0, 12), T(1, 9), T(2, 9), T(3, 9), T(1, 2)], [T(2, 2)]]);
  const a = E.botAction(st, 0, { level: 1 });
  assert.strictEqual(a.t, 'play');
  assert.strictEqual(E.apply(st, 0, a), null);
  assert.strictEqual(st.players[0].rack.length, 1);
  const st2 = setup([[T(0, 6), T(3, 2), J1], [T(2, 2)]]);
  st2.players[0].opened = true;
  st2.table = [[T(0, 3), T(0, 4), T(0, 5)], [T(1, 2), T(2, 2, 1), J2]];
  const b = E.botAction(st2, 0, { level: 2 });
  assert.strictEqual(b.t, 'play');
  assert.strictEqual(E.apply(st2, 0, b), null);
  assert(st2.players[0].rack.length <= 1, 'le bot complète la suite et la série');
}

// Parties simulées
const N = +(process.argv[2] || 60);
let turnsMax = 0, blocked = 0;
const wins = [0, 0, 0];
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 3);
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'Bot' + k, bot: true })));
  const levels = st.players.map((p, k) => (k + g) % 3);
  let guard = 0;
  while (st.phase === 'play' && guard++ < 2000) {
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: levels[i] });
    const err = E.apply(st, i, a);
    if (err) throw new Error('Partie ' + g + ' : ' + err + ' ' + JSON.stringify(a));
    // Aucune tuile perdue ni dupliquée, et une table toujours valide.
    const all = [].concat(st.pool, ...st.table, ...st.players.map(p => p.rack));
    assert.strictEqual(all.length, 106, 'tuile perdue');
    assert.strictEqual(new Set(all).size, 106, 'tuile dupliquée');
    st.table.forEach(s => assert(E.validSet(s), 'combinaison invalide sur la table'));
  }
  assert.strictEqual(st.phase, 'over', 'la partie doit finir');
  if (!st.out) blocked++;
  turnsMax = Math.max(turnsMax, st.turns);
  wins[levels[st.winner]]++;
}
console.log(`${N} parties simulées sans erreur (au plus ${turnsMax} tours, ${blocked} bloquées). Victoires par niveau de bot : 0 → ${wins[0]}, 1 → ${wins[1]}, 2 → ${wins[2]}.`);
