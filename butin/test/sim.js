// Vérifie le moteur puis simule des parties entre bots : node butin/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');
const card = o => Object.assign(Object.fromEntries(E.CATS.map(k => [k, null])), o || {});

// Calcul des cases
{
  const c = card();
  assert.strictEqual(E.scoreFor('u3', [3, 3, 1, 3, 6], c), 9);
  assert.strictEqual(E.scoreFor('trio', [3, 3, 1, 3, 6], c), 16);
  assert.strictEqual(E.scoreFor('trio', [3, 3, 1, 2, 6], c), 0);
  assert.strictEqual(E.scoreFor('mutin', [5, 5, 5, 2, 5], c), 22);
  assert.strictEqual(E.scoreFor('abordage', [2, 2, 5, 5, 5], c), 25);
  assert.strictEqual(E.scoreFor('abordage', [5, 5, 5, 5, 5], c), 0); // pas de joker sans Kraken inscrit
  assert.strictEqual(E.scoreFor('petite', [1, 2, 3, 4, 6], c), 30);
  assert.strictEqual(E.scoreFor('petite', [3, 4, 5, 6, 6], c), 30);
  assert.strictEqual(E.scoreFor('petite', [1, 2, 3, 5, 6], c), 0);
  assert.strictEqual(E.scoreFor('grande', [2, 3, 4, 5, 6], c), 40);
  assert.strictEqual(E.scoreFor('grande', [1, 2, 3, 4, 6], c), 0);
  assert.strictEqual(E.scoreFor('kraken', [4, 4, 4, 4, 4], c), 50);
  assert.strictEqual(E.scoreFor('fortune', [1, 2, 3, 4, 6], c), 16);
  // Joker : Kraken déjà inscrit et case du haut remplie
  const j = card({ kraken: 50, u4: 12 });
  assert.strictEqual(E.scoreFor('grande', [4, 4, 4, 4, 4], j), 40);
  assert.strictEqual(E.scoreFor('abordage', [4, 4, 4, 4, 4], j), 25);
  assert.strictEqual(E.krakenBonusFor([4, 4, 4, 4, 4], j), 100);
  assert.strictEqual(E.krakenBonusFor([4, 4, 4, 4, 4], card({ kraken: 0 })), 0);
}
// Déroulé d'un tour et prime
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }]);
  st.turn = 0;
  assert(E.apply(st, 0, { t: 'score', cat: 'u1' }), 'inscrire sans lancer doit échouer');
  assert(E.apply(st, 1, { t: 'roll' }), 'jouer hors de son tour doit échouer');
  assert.strictEqual(E.apply(st, 0, { t: 'roll' }), null);
  assert.strictEqual(E.apply(st, 0, { t: 'roll', keep: [true, true, false, false, false] }), null);
  assert(E.apply(st, 0, { t: 'roll', keep: [true, true, true, true, true] }), 'tout garder doit échouer');
  assert.strictEqual(E.apply(st, 0, { t: 'roll', keep: [true, false, false, false, false] }), null);
  assert(E.apply(st, 0, { t: 'roll' }), 'un 4e lancer doit échouer');
  st.players[0].card = card({ u1: 3, u2: 6, u3: 9, u4: 12, u5: 15 });
  st.dice = [6, 6, 6, 1, 2];
  assert.strictEqual(E.apply(st, 0, { t: 'score', cat: 'u6' }), null);
  assert(st.last.bonus);
  assert.strictEqual(E.totals(st.players[0]).bonus, 35);
  assert.strictEqual(st.turn, 1);
  assert.strictEqual(st.rolls, 0);
  assert(E.apply(st, 1, { t: 'roll' }) === null);
}

// Parties complètes entre bots
const N = +(process.argv[2] || 100);
let sum = 0, games = 0, best = 0, kraken = 0, bonus = 0, players = 0;
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const n = 1 + (g % E.MAXP);
  const st = E.newGame(Array.from({ length: n }, (_, i) => ({ name: 'B' + i, bot: true })));
  let guard = 0;
  while (st.phase !== 'over') {
    assert(++guard < 5000, 'partie bloquée');
    const i = st.turn;
    const a = E.botAction(st, i, { noise: i % 2 ? 6 : 0 });
    const err = E.apply(st, i, a);
    assert.strictEqual(err, null, JSON.stringify(a) + ' ' + err);
    st.dice.forEach(d => assert(d >= 1 && d <= 6));
  }
  st.players.forEach(p => {
    assert.strictEqual(E.filled(p), 13);
    const t = E.totals(p);
    sum += t.total; players++; best = Math.max(best, t.total);
    if (p.card.kraken === 50) kraken++;
    if (t.bonus) bonus++;
  });
  games++;
}
console.log(`OK : ${games} parties, ${players} feuilles. Moyenne ${(sum / players).toFixed(1)}, record ${best}, Kraken ${(100 * kraken / players).toFixed(0)} %, prime ${(100 * bonus / players).toFixed(0)} %. ${((Date.now() - t0) / 1000).toFixed(1)} s.`);
