// Vérifie le moteur puis simule des parties entre bots : node vapeur/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Géométrie du plateau de base : 19 tuiles, 54 coins, 72 côtés, 30 côtés sur le bord.
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }]);
  const g = E.geo(st.hexes);
  assert.strictEqual(st.hexes.length, 19);
  assert.strictEqual(g.V.length, 54, 'coins');
  assert.strictEqual(g.Ed.length, 72, 'côtés');
  assert.strictEqual(g.Ed.filter(e => e.hexes.length === 1).length, 30, 'côtés du bord');
  g.V.forEach(v => { assert(v.adj.length === 2 || v.adj.length === 3); assert(v.hexes.length >= 1 && v.hexes.length <= 3); });
  assert.strictEqual(st.hexes.filter(h => h.t === 'moor').length, 1);
  assert.strictEqual(st.hexes[st.robber].t, 'moor', 'le Saboteur part de la lande');
  // 6 et 8 jamais voisins
  st.hexes.forEach((h, i) => { if (h.n === 6 || h.n === 8) g.hn[i].forEach(j => assert(st.hexes[j].n !== 6 && st.hexes[j].n !== 8, '6/8 voisins')); });
  // Ports : 9, jamais deux sur un même coin.
  assert.strictEqual(st.ports.length, 9);
  const pv = st.ports.flatMap(p => [g.Ed[p.e].a, g.Ed[p.e].b]);
  assert.strictEqual(new Set(pv).size, 18, 'ports sur des coins distincts');
  assert.strictEqual(st.deck.length, 25);
}

// Plateau 5-6 joueurs : 30 tuiles, 2 landes, 11 ports, 34 cartes, banque de 24.
{
  const st = E.newGame(Array.from({ length: 5 }, (_, k) => ({ name: 'J' + k })));
  const g = E.geo(st.hexes);
  assert.strictEqual(st.layout, 'big');
  assert.strictEqual(st.hexes.length, 30);
  assert.strictEqual(new Set(st.hexes.map(h => h.q + ',' + h.r)).size, 30, 'tuiles distinctes');
  assert.strictEqual(st.hexes.filter(h => h.t === 'moor').length, 2);
  assert.strictEqual(st.hexes.filter(h => h.n).length, 28);
  assert.strictEqual(st.ports.length, 11);
  const pv = st.ports.flatMap(p => [g.Ed[p.e].a, g.Ed[p.e].b]);
  assert.strictEqual(new Set(pv).size, 22, 'ports sur des coins distincts');
  assert.strictEqual(st.deck.length, 34);
  assert.strictEqual(st.bank.w, 24);
  // Chaque tuile touche au moins 2 autres (plateau d'un seul tenant).
  g.hn.forEach(n => assert(n.length >= 2));
  assert.strictEqual(E.newGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }]).layout, 'base');
}

// Phase de construction (5-6 joueurs) : après « Fin du tour », chacun des autres construit ou passe.
{
  const st = E.newGame(Array.from({ length: 5 }, (_, k) => ({ name: 'J' + k })));
  // Mise en place rapide : chacun pose sur le premier coin et le premier côté possibles.
  while (st.phase === 'setup') {
    const k = st.turn;
    if (st.step === 'settle') E.apply(st, k, { t: 'settle', v: E.spots(st, k, 'settle')[0] });
    else E.apply(st, k, { t: 'road', e: E.spots(st, k, 'road')[0] });
  }
  const t0 = st.turn;
  st.step = 'main';
  assert.strictEqual(E.apply(st, t0, { t: 'end' }), null);
  assert.strictEqual(st.step, 'special');
  assert.strictEqual(st.sbp, (t0 + 1) % 5);
  assert(E.apply(st, t0, { t: 'buy' }), 'le joueur du tour ne construit plus');
  const k1 = st.sbp;
  st.players[k1].res = { w: 1, f: 1, l: 0, b: 0, c: 0 };
  assert(E.apply(st, k1, { t: 'bank', give: 'w', get: 'c' }), 'pas d\'échange pendant la phase de construction');
  assert.strictEqual(E.apply(st, k1, { t: 'build', k: 'road', at: E.spots(st, k1, 'road')[0] }), null);
  assert.strictEqual(E.actor(st), k1);
  for (let n = 0; n < 4; n++) assert.strictEqual(E.apply(st, st.sbp, { t: 'pass' }), null);
  assert.strictEqual(st.step, 'roll');
  assert.strictEqual(st.turn, (t0 + 1) % 5);
}

// Mise en place : distance, rail collé à la gare, ordre aller-retour, ressources de la 2e gare.
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], {}, () => 0);
  const g = E.geo(st.hexes);
  assert.deepStrictEqual(st.order, [0, 1, 1, 0]);
  const v0 = 0;
  assert.strictEqual(E.apply(st, 1, { t: 'settle', v: v0 }), 'Ce n\'est pas votre tour.');
  assert.strictEqual(E.apply(st, 0, { t: 'settle', v: v0 }), null);
  const far = g.Ed.findIndex(e => e.a !== v0 && e.b !== v0);
  assert(E.apply(st, 0, { t: 'road', e: far }), 'rail loin de la gare refusé');
  assert.strictEqual(E.apply(st, 0, { t: 'road', e: g.V[v0].edges[0] }), null);
  assert.strictEqual(st.turn, 1);
  assert(E.apply(st, 1, { t: 'settle', v: g.V[v0].adj[0] }), 'règle de distance');
  const s1 = E.spots(st, 1, 'settle')[5];
  assert.strictEqual(E.apply(st, 1, { t: 'settle', v: s1 }), null);
  assert.strictEqual(E.total(st.players[1].res), 0, 'la première gare ne rapporte rien');
  E.apply(st, 1, { t: 'road', e: E.spots(st, 1, 'road')[0] });
  assert.strictEqual(st.turn, 1, 'le dernier rejoue aussitôt');
  const s2 = E.spots(st, 1, 'settle').find(v => g.V[v].hexes.filter(h => st.hexes[h].t !== 'moor').length === 3);
  E.apply(st, 1, { t: 'settle', v: s2 });
  assert.strictEqual(E.total(st.players[1].res), 3, 'la deuxième gare rapporte 3 ressources');
  E.apply(st, 1, { t: 'road', e: E.spots(st, 1, 'road')[0] });
  E.apply(st, 0, { t: 'settle', v: E.spots(st, 0, 'settle')[0] });
  E.apply(st, 0, { t: 'road', e: E.spots(st, 0, 'road')[0] });
  assert.strictEqual(st.phase, 'play');
  assert.strictEqual(st.step, 'roll');
  assert.strictEqual(st.turn, 0);
  // Construire sans ressources : refusé. Avec : accepté et payé.
  assert(E.apply(st, 0, { t: 'build', k: 'road', at: E.spots(st, 0, 'road')[0] }), 'lancer avant de construire');
  st.step = 'main';
  st.players[0].res = { w: 0, f: 0, l: 0, b: 0, c: 0 };
  assert(E.apply(st, 0, { t: 'build', k: 'road', at: E.spots(st, 0, 'road')[0] }));
  st.players[0].res = { w: 1, f: 1, l: 0, b: 0, c: 0 };
  const bankW = st.bank.w;
  assert.strictEqual(E.apply(st, 0, { t: 'build', k: 'road', at: E.spots(st, 0, 'road')[0] }), null);
  assert.strictEqual(E.total(st.players[0].res), 0);
  assert.strictEqual(st.bank.w, bankW + 1);
  // Banque 4 contre 1
  st.players[0].res = { w: 4, f: 0, l: 0, b: 0, c: 0 };
  const r = E.ratio(st, 0, 'w');
  assert(r <= 4 && r >= 2);
  assert.strictEqual(E.apply(st, 0, { t: 'bank', give: 'w', get: 'c' }), null);
  assert.strictEqual(st.players[0].res.c, 1);
  // Échange entre joueurs
  st.players[0].res = { w: 2, f: 0, l: 0, b: 0, c: 0 };
  st.players[1].res = { w: 0, f: 0, l: 1, b: 0, c: 0 };
  assert.strictEqual(E.apply(st, 0, { t: 'offer', give: { w: 1 }, want: { l: 1 } }), null);
  const id = st.offer.id;
  assert(E.apply(st, 0, { t: 'deal', id, with: 1 }), 'pas encore accepté');
  assert.strictEqual(E.apply(st, 1, { t: 'reply', id, ok: true }), null);
  assert.strictEqual(E.apply(st, 0, { t: 'deal', id, with: 1 }), null);
  assert.deepStrictEqual(st.players[0].res, { w: 1, f: 0, l: 1, b: 0, c: 0 });
  assert.deepStrictEqual(st.players[1].res, { w: 1, f: 0, l: 0, b: 0, c: 0 });
  assert(E.apply(st, 0, { t: 'offer', give: { w: 1, x: 2 }, want: { l: 1 } }), 'ressource inconnue refusée');
  assert(E.apply(st, 0, { t: 'offer', give: { w: -1 }, want: { l: 1 } }), 'nombre négatif refusé');
  // Vue : on ne voit pas les cartes des autres.
  const v = E.view(st, 1);
  assert.strictEqual(v.players[0].res, null);
  assert.strictEqual(v.players[0].n, 2);
  assert(v.players[1].res);
}

// Grande ligne : 5 rails, coupée par une gare adverse.
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], {}, () => 0.5);
  const g = E.geo(st.hexes);
  st.phase = 'play'; st.step = 'main'; st.turn = 0;
  // Un chemin de 6 côtés le long d'une tuile centrale.
  const h = st.hexes.findIndex(x => x.q === 0 && x.r === 0), vs = g.hv[h];
  st.builds[vs[0]] = [0, 1];
  for (let k = 0; k < 5; k++) st.roads[E.edgeOf(g, vs[k], vs[k + 1])] = 0;
  assert.strictEqual(E.roadLen(st, 0), 5);
  st.builds[vs[3]] = [1, 1];
  assert.strictEqual(E.roadLen(st, 0), 3, 'une gare adverse coupe la ligne');
}

// Parties simulées entre bots : ressources conservées, jamais bloquées.
const N = +(process.argv[2] || 40);
let turns = 0, wins = [0, 0, 0, 0, 0, 0], stuck = 0;
const sumAll = st => E.RES.reduce((n, r) => n + st.bank[r] + st.players.reduce((m, p) => m + p.res[r], 0), 0);
for (let gi = 0; gi < N; gi++) {
  const n = 2 + (gi % 5), lv = gi % 3;
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'Bot' + k, bot: true })));
  const T0 = sumAll(st);
  let steps = 0;
  while (st.phase !== 'over' && steps < 20000) {
    steps++;
    const k = E.botDue(st);
    assert(k >= 0, 'un bot doit toujours pouvoir jouer');
    const a = E.botAction(st, k, { level: lv });
    let err = a ? E.apply(st, k, a) : 'aucune action';
    if (err) {
      const b = E.fallback(st, k);
      err = b ? E.apply(st, k, b) : 'aucun secours';
      assert(!err, 'secours refusé : ' + err + ' ' + JSON.stringify(b) + ' étape ' + st.step);
    }
    assert.strictEqual(sumAll(st), T0, 'ressources conservées');
    E.RES.forEach(r => assert(st.bank[r] >= 0 && st.players.every(p => p.res[r] >= 0), 'jamais négatif'));
    if (st.turnNo > 400) break;
  }
  if (st.phase !== 'over') { stuck++; continue; }
  turns += st.turnNo;
  wins[st.winner]++;
  assert(E.vp(st, st.winner) >= st.win);
  // Pièces : jamais plus que la réserve.
  st.players.forEach((p, k) => {
    const s = Object.values(st.builds).filter(b => b[0] === k && b[1] === 1).length, c = Object.values(st.builds).filter(b => b[0] === k && b[1] === 2).length;
    assert.strictEqual(s + p.left.settle, E.PIECES.settle);
    assert.strictEqual(c + p.left.city, E.PIECES.city);
    assert.strictEqual(Object.values(st.roads).filter(x => x === k).length + p.left.road, E.PIECES.road);
  });
  E.view(st, 0);
}
console.log(N + ' parties : ' + (N - stuck) + ' terminées, ' + stuck + ' trop longues (> 400 tours), ' + Math.round(turns / Math.max(1, N - stuck)) + ' tours en moyenne. Victoires par place : ' + wins.join(' / '));
assert(stuck <= Math.ceil(N / 10), 'trop de parties sans fin');
console.log('Tout est bon.');
