// Vérifie le moteur puis simule des parties entre bots : node mascarade/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

const seats = n => Array.from({ length: n }, (_, k) => ({ name: 'B' + k, bot: true }));
const roleOf = (st, r) => st.players.findIndex(p => p.role === r);

// Les rôles selon le nombre de joueurs
for (let n = E.MINP; n <= E.MAXP; n++) {
  const d = E.deal(n);
  assert.strictEqual(d.length, n);
  assert.strictEqual(d.filter(r => r === 'wolf').length, E.wolvesFor(n));
  assert(d.includes('seer'));
}
assert.strictEqual(E.pad([{ name: 'Moi' }], ['A', 'B', 'C']).length, E.MINP);

// Une nuit et un jour à la main (6 joueurs : 2 Assassins, Espion, Médecin, 2 Invités)
{
  const st = E.newGame(seats(6).map(s => ({ name: s.name })), { day: 60 });
  assert.strictEqual(st.step, 'intro');
  const all = st.players.map((p, k) => k);
  all.forEach(k => assert.strictEqual(E.apply(st, k, { t: 'ready', n: st.stepN }), null));
  assert.strictEqual(st.step, 'night');
  const wolves = all.filter(k => st.players[k].role === 'wolf');
  const seer = roleOf(st, 'seer'), doc = roleOf(st, 'doctor');
  const prey = all.find(k => st.players[k].role === 'villager');
  // Action périmée refusée, complice refusé.
  assert(E.apply(st, wolves[0], { t: 'night', n: st.stepN - 1, target: prey }));
  assert(E.apply(st, wolves[0], { t: 'night', n: st.stepN, target: wolves[1] }));
  // La vue d'un Invité ne montre aucun rôle d'un autre.
  const vv = E.view(st, prey);
  assert(vv.players.every((p, k) => k === prey || p.role === null));
  // Les Assassins se voient.
  assert.strictEqual(E.view(st, wolves[0]).players[wolves[1]].role, 'wolf');
  wolves.forEach(w => assert.strictEqual(E.apply(st, w, { t: 'night', n: st.stepN, target: prey }), null));
  assert.strictEqual(E.apply(st, seer, { t: 'night', n: st.stepN, target: wolves[0] }), null);
  assert.strictEqual(E.view(st, seer).players[wolves[0]].know, 'wolf');
  assert.strictEqual(E.apply(st, doc, { t: 'night', n: st.stepN, target: prey }), null);
  // Le Médecin a protégé la victime : personne ne meurt.
  assert.strictEqual(st.step, 'dawn');
  assert(st.players[prey].alive, 'la victime protégée survit');
  assert.strictEqual(E.tick(st, st.endsAt), true);
  assert.strictEqual(st.step, 'day');
  // Débat : tout le monde est prêt, on vote contre un Assassin.
  all.forEach(k => E.apply(st, k, { t: 'ready', n: st.stepN }));
  assert.strictEqual(st.step, 'vote');
  all.forEach(k => { if (k !== wolves[0]) assert.strictEqual(E.apply(st, k, { t: 'vote', n: st.stepN, target: wolves[0] }), null); });
  assert.strictEqual(E.apply(st, wolves[0], { t: 'vote', n: st.stepN, target: prey }), null);
  assert.strictEqual(st.step, 'verdict');
  assert(!st.players[wolves[0]].alive);
  assert.strictEqual(E.view(st, prey).players[wolves[0]].role, 'wolf', 'rôle révélé à la mort');
  // Nuit 2 : le Médecin ne peut pas protéger le même joueur.
  E.tick(st, st.endsAt);
  assert.strictEqual(st.step, 'night');
  assert(E.apply(st, doc, { t: 'night', n: st.stepN, target: prey }));
}

// Égalité au vote : personne ne sort.
{
  const st = E.newGame(seats(4).map(s => ({ name: s.name })), {});
  E.tick(st, st.endsAt);                 // intro
  E.tick(st, st.endsAt);                 // nuit sans action : victime au hasard
  assert.strictEqual(st.step, 'dawn');
  assert.strictEqual(st.players.filter(p => !p.alive).length, 1);
  E.tick(st, st.endsAt);
  if (st.phase === 'play') {
    E.tick(st, st.endsAt);               // fin du débat
    assert.strictEqual(st.step, 'vote');
    const al = E.alive(st);
    E.apply(st, al[0], { t: 'vote', n: st.stepN, target: al[1] });
    E.apply(st, al[1], { t: 'vote', n: st.stepN, target: al[0] });
    E.apply(st, al[2], { t: 'vote', n: st.stepN, target: -1 });
    assert.strictEqual(st.step, 'verdict');
    assert.strictEqual(E.alive(st).length, 3, 'égalité : personne ne sort');
  }
}

// Parties simulées entre bots (le temps avance quand plus aucun bot n'a rien à faire).
const N = +process.argv[2] || 100;
const wins = { good: 0, wolf: 0 };
for (let g = 0; g < N; g++) {
  const n = E.MINP + (g % (E.MAXP - E.MINP + 1));
  const st = E.newGame(seats(n), { day: 60, reveal: g % 3 !== 0 });
  const level = g % 3;
  let steps = 0;
  while (st.phase === 'play') {
    assert(++steps < 5000, 'partie bloquée à l\'étape ' + st.step);
    const i = E.botDue(st);
    if (i >= 0) {
      const a = E.botAction(st, i, { level });
      let err = a ? E.apply(st, i, a) : 'aucune action';
      if (err) { const b = E.fallback(st, i); err = b ? E.apply(st, i, b) : 'aucun secours'; }
      if (err) E.tick(st, st.endsAt);
    } else E.tick(st, st.endsAt);
    // Jamais un mort qui agit, jamais une vue qui montre un rôle caché à un Invité vivant.
    const k = E.alive(st).find(x => st.players[x].role === 'villager');
    if (k != null && st.phase === 'play') {
      const v = E.view(st, k);
      v.players.forEach((p, j) => { if (j !== k && p.alive) assert.strictEqual(p.role, null); });
    }
  }
  wins[st.side]++;
  assert(st.winners.length > 0);
  const w = st.players.filter(p => p.alive && p.role === 'wolf').length, al = st.players.filter(p => p.alive).length;
  assert(st.side === 'good' ? w === 0 : w >= al - w);
}
console.log(`${N} parties : Invités ${wins.good}, Assassins ${wins.wolf}. Tout est bon.`);
