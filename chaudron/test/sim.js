// Simule des parties entre bots pour vérifier le moteur : node chaudron/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Distillation d'une colonne
{
  const st = E.newGame([{ name:'A' }, { name:'B' }], { target:100 });
  st.players.forEach(p => p.grid.forEach((c, k) => { c.up = k < 2; }));
  st.phase = 'play'; st.turn = 0; st.step = 'draw';
  const p = st.players[0];
  p.grid[1] = { v:7, up:true }; p.grid[5] = { v:7, up:true }; p.grid[9] = { v:3, up:false };
  st.discard.push(7);
  assert.strictEqual(E.apply(st, 0, { t:'draw', from:'disc' }), null);
  assert.strictEqual(E.apply(st, 0, { t:'swap', k:9 }), null);
  assert.strictEqual(p.grid[1], null); assert.strictEqual(p.grid[5], null); assert.strictEqual(p.grid[9], null);
  assert.strictEqual(st.last.cols.length, 1);
  assert.strictEqual(st.turn, 1);
}
// Une carte prise au chaudron ne peut pas être jetée
{
  const st = E.newGame([{ name:'A' }, { name:'B' }]);
  st.phase = 'play'; st.turn = 0; st.step = 'draw';
  E.apply(st, 0, { t:'draw', from:'disc' });
  assert(E.apply(st, 0, { t:'dump' }));
}
// Doublement des points de celui qui finit sans être le plus bas
{
  const st = E.newGame([{ name:'A' }, { name:'B' }]);
  st.phase = 'play'; st.turn = 0; st.step = 'draw';
  st.players[0].grid = Array.from({ length:12 }, (_, k) => ({ v:k < 11 ? 1 : 2, up:k < 11 }));
  st.players[1].grid = Array.from({ length:12 }, () => ({ v:0, up:true })).map((c, k) => k === 0 ? { v:0, up:false } : c);
  st.players[1].grid[1] = { v:1, up:true };
  st.deck.push(5);
  E.apply(st, 0, { t:'draw', from:'deck' });
  E.apply(st, 0, { t:'dump' });
  E.apply(st, 0, { t:'flip', k:11 });
  assert.strictEqual(st.closer, 0);
  st.deck.push(-2);
  E.apply(st, 1, { t:'draw', from:'deck' });
  E.apply(st, 1, { t:'swap', k:1 });
  assert(st.phase === 'roundEnd' || st.phase === 'over');
  assert(st.results.res[0].doubled);
}

// Parties complètes entre bots
const N = +(process.argv[2] || 200);
let rounds = 0, turns = 0, distilled = 0;
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 7);
  const st = E.newGame(Array.from({ length:n }, (_, i) => ({ name:'B' + i, bot:true })), { target:[100, 50, 0][g % 3] });
  let guard = 0;
  while (st.phase !== 'over') {
    assert(++guard < 20000, 'partie bloquée');
    if (st.phase === 'roundEnd') { rounds++; assert.strictEqual(E.apply(st, 0, { t:'next' }), null); continue; }
    let i = st.phase === 'reveal' ? st.players.findIndex(p => E.upCount(p) < 2) : st.turn;
    const a = E.botAction(st, i);
    const err = E.apply(st, i, a);
    assert.strictEqual(err, null, JSON.stringify(a) + ' ' + err);
    if (st.last && st.last.cols) distilled += st.last.cols.length;
    turns++;
    // 150 cartes au total, toujours
    const total = st.deck.length + st.discard.length + (st.hand === null ? 0 : 1) + st.players.reduce((s, p) => s + p.grid.filter(Boolean).length, 0);
    assert.strictEqual(total, E.DECK_SIZE);
    // La vue ne montre jamais une carte cachée
    const v = E.view(st, 0);
    v.players.forEach(p => p.grid.forEach(c => { if (c && !c.up) assert.strictEqual(c.v, null); }));
  }
  rounds++;
}
console.log(`OK : ${N} parties, ${rounds} manches, ${turns} actions, ${distilled} colonnes distillées.`);
