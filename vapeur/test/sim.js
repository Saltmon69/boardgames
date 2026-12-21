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

// Extension Outre-mer : île principale, mer, îles lointaines, navires, Corsaire, comptoirs.
for (const n of [3, 5]) {
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'J' + k })), { sea: true });
  const g = E.geo(st.hexes);
  assert.strictEqual(st.layout, n >= 5 ? 'seabig' : 'sea');
  assert.strictEqual(new Set(st.hexes.map(h => h.q + ',' + h.r)).size, st.hexes.length, 'cases distinctes');
  const main = st.hexes.filter(h => h.isl === 0), far = st.hexes.filter(h => h.isl > 0);
  assert.strictEqual(main.length, n >= 5 ? 30 : 19, 'île principale');
  assert.strictEqual(far.length, n >= 5 ? 15 : 12, 'îles lointaines');
  assert(far.every(h => h.n >= 2 && h.n <= 12 && h.t !== 'moor'), 'îles productives');
  assert(new Set(far.map(h => h.isl)).size >= (n >= 5 ? 5 : 4), 'îles séparées');
  // Une île lointaine ne touche jamais l'île principale.
  st.hexes.forEach((h, i) => { if (h.isl > 0) g.hn[i].forEach(j => assert(st.hexes[j].isl !== 0, 'île collée à la principale')); });
  assert.strictEqual(st.hexes[st.pirate].t, 'sea', 'le Corsaire part en mer');
  assert(st.ports.every(p => g.Ed[p.e].hexes.some(h => st.hexes[h].isl === 0) && g.Ed[p.e].hexes.some(h => st.hexes[h].t === 'sea')), 'ports sur les côtes');
  // Mise en place sur l'île principale seulement.
  assert(E.spots(st, 0, 'settle').every(v => g.V[v].hexes.some(h => st.hexes[h].isl === 0)));
}
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], { sea: true }, () => 0.3);
  const g = E.geo(st.hexes);
  const sea = h => st.hexes[h].t === 'sea';
  // Un coin de côte : une tuile de l'île principale et de la mer.
  const v0 = E.spots(st, st.turn, 'settle').find(v => g.V[v].hexes.some(sea));
  const p0 = st.turn;
  assert.strictEqual(E.apply(st, p0, { t: 'settle', v: v0 }), null);
  const se = g.V[v0].edges.find(e => g.Ed[e].hexes.some(sea) && !g.Ed[e].hexes.includes(st.pirate));
  const le = g.V[v0].edges.find(e => !g.Ed[e].hexes.some(sea) && g.Ed[e].hexes.length > 1);
  if (le !== undefined) assert(!E.canShip(st, p0, le), 'pas de navire en pleine terre');
  assert.strictEqual(E.apply(st, p0, { t: 'ship', e: se }), null, 'navire en mise en place');
  assert.strictEqual(st.ships[se], p0);
  while (st.phase === 'setup') {
    const k = st.turn;
    if (st.step === 'settle') E.apply(st, k, { t: 'settle', v: E.spots(st, k, 'settle')[0] });
    else E.apply(st, k, { t: 'road', e: E.spots(st, k, 'road')[0] });
  }
  st.turn = p0; st.step = 'main';
  // Un navire prolonge la ligne ; un rail ne part pas du bout d'un navire.
  const tip = [g.Ed[se].a, g.Ed[se].b].find(v => v !== v0);
  const next = g.V[tip].edges.find(e => e !== se && E.canShip(st, p0, e));
  st.players[p0].res = { w: 1, f: 0, l: 1, b: 0, c: 0 };
  assert.strictEqual(E.apply(st, p0, { t: 'build', k: 'ship', at: next }), null);
  assert.strictEqual(E.total(st.players[p0].res), 0, 'navire payé');
  assert.strictEqual(E.roadLen(st, p0) >= 2, true, 'les navires comptent dans la ligne');
  // Corsaire : sur une case de mer, il bloque les navires de ses côtés.
  const ph = g.Ed[next].hexes.find(sea);
  st.step = 'robber'; st.after = 'main';
  assert.strictEqual(E.apply(st, p0, { t: 'robber', h: ph, from: -1 }), null);
  assert.strictEqual(st.pirate, ph);
  assert(g.he[ph].every(e => !E.canShip(st, p0, e)), 'pas de navire autour du Corsaire');
  // Comptoir : première gare sur une île lointaine.
  const fv = g.V.findIndex((v, k) => E.isleOf(st, k) > 0 && E.freeSpot(st, k));
  const near = g.V[fv].edges.find(e => g.Ed[e].hexes.some(sea));
  st.ships[near] = p0;
  st.players[p0].res = { w: 1, f: 1, l: 1, b: 1, c: 0 };
  const vp0 = E.publicVP(st, p0);
  assert.strictEqual(E.apply(st, p0, { t: 'build', k: 'settle', at: fv }), null);
  assert.strictEqual(E.publicVP(st, p0), vp0 + 1 + E.ISLE_VP, 'gare + comptoir');
  assert.strictEqual(st.isles[E.isleOf(st, fv)], p0);
  const v = E.view(st, 1);
  assert(v.ships && v.pirate === ph && v.isles);
}

// Extension Cités et Luddites : améliorations, Métropole, gardes, attaques.
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], { cities: true });
  assert(st.cities && st.lud.pos === 0 && st.lud.max === E.LUD_MAX);
  while (st.phase === 'setup') {
    const k = st.turn;
    if (st.step === 'settle') E.apply(st, k, { t: 'settle', v: E.spots(st, k, 'settle')[0] });
    else E.apply(st, k, { t: 'road', e: E.spots(st, k, 'road')[0] });
  }
  const p0 = st.turn, p1 = 1 - p0;
  st.step = 'main';
  st.players[p0].com = { p: 10, t: 0, a: 0 };
  assert(E.apply(st, p0, { t: 'imp', k: 'p' }), 'il faut une usine');
  const toCity = k => { const v = Object.keys(st.builds).map(Number).find(x => st.builds[x][0] === k && st.builds[x][1] === 1); st.builds[v] = [k, 2]; st.players[k].left.city--; st.players[k].left.settle++; return v; };
  toCity(p0);
  for (let k = 1; k <= 4; k++) assert.strictEqual(E.apply(st, p0, { t: 'imp', k: 'p' }), null);
  assert.strictEqual(st.players[p0].imp.p, 4);
  assert.strictEqual(st.players[p0].com.p, 0, '1 + 2 + 3 + 4 papiers');
  assert.strictEqual(st.metro.p, p0, 'Métropole au niveau 4');
  assert(E.apply(st, p0, { t: 'imp', k: 'p' }), 'pas assez de papier pour le niveau 5');
  // Gardes : engager (laine + fer), armer (blé).
  st.players[p0].res = { w: 0, f: 2, l: 2, b: 2, c: 0 };
  assert(E.apply(st, p0, { t: 'arm' }), 'aucun garde à armer');
  assert.strictEqual(E.apply(st, p0, { t: 'guard' }), null);
  assert.strictEqual(E.apply(st, p0, { t: 'guard' }), null);
  assert.strictEqual(E.apply(st, p0, { t: 'arm' }), null);
  assert.strictEqual(E.apply(st, p0, { t: 'arm' }), null);
  assert.deepStrictEqual([st.players[p0].gd, st.players[p0].ga], [2, 2]);
  // Attaque repoussée : 1 usine contre 2 gardes, le défenseur gagne 1 point.
  const roll = () => {
    for (let n = 0; n < 500 && st.lud.hits === h0; n++) {
      st.players.forEach(q => { q.res = { w: 0, f: 0, l: 0, b: 0, c: 0 }; });
      st.step = 'roll'; st.turn = p0; st.lud.pos = st.lud.max - 1;
      assert.strictEqual(E.apply(st, p0, { t: 'roll' }), null);
    }
  };
  const vp0 = E.publicVP(st, p0);
  let h0 = st.lud.hits; roll();
  assert.strictEqual(st.lud.hits, h0 + 1, 'les Luddites ont attaqué');
  assert.strictEqual(st.lud.pos, 0);
  assert.strictEqual(st.players[p0].hero, 1);
  assert.strictEqual(st.players[p0].ga, 0, 'gardes désarmés après l\'attaque');
  assert.strictEqual(E.publicVP(st, p0), vp0 + 1);
  // Attaque perdue : 2 usines, aucun garde armé : chacun perd son usine.
  toCity(p1);
  h0 = st.lud.hits; roll();
  assert.strictEqual(Object.values(st.builds).filter(b => b[1] === 2).length, 0, 'usines perdues');
  assert.strictEqual(st.players[p0].left.city, E.PIECES.city);
  const v = E.view(st, p1);
  assert.strictEqual(v.players[p0].com, null, 'marchandises cachées');
  assert(v.cities && v.lud && v.players[p0].imp.p === 4);
}

// Parties simulées entre bots : ressources conservées, jamais bloquées.
const N = +(process.argv[2] || 40);
let turns = 0, wins = [0, 0, 0, 0, 0, 0], stuck = 0, shipsBuilt = 0, isles = 0, imps = 0, attacks = 0;
const sumAll = st => E.RES.reduce((n, r) => n + st.bank[r] + st.players.reduce((m, p) => m + p.res[r], 0), 0);
for (let gi = 0; gi < N; gi++) {
  const n = 2 + (gi % 5), lv = gi % 3, sea = gi % 2 === 1, cities = gi % 4 >= 2;
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'Bot' + k, bot: true })), { sea, cities });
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
    assert.strictEqual(Object.values(st.ships).filter(x => x === k).length + p.left.ship, E.PIECES.ship);
  });
  // Jamais un rail et un navire sur le même côté, jamais un navire hors de la mer.
  Object.keys(st.ships).forEach(e => { assert(st.roads[e] === undefined); assert(E.geo(st.hexes).Ed[+e].hexes.some(h => st.hexes[h].t === 'sea')); });
  shipsBuilt += Object.keys(st.ships).length; isles += Object.keys(st.isles).length;
  if (st.cities) {
    st.players.forEach(p => { E.COM.forEach(k => { assert(p.com[k] >= 0 && p.imp[k] >= 0 && p.imp[k] <= E.IMP_MAX); imps += p.imp[k]; }); assert(p.ga >= 0 && p.ga <= p.gd && p.gd <= E.GUARD_MAX); });
    attacks += st.lud.hits;
  }
  E.view(st, 0);
}
console.log(N + ' parties : ' + (N - stuck) + ' terminées, ' + stuck + ' trop longues (> 400 tours), ' + Math.round(turns / Math.max(1, N - stuck)) + ' tours en moyenne. Victoires par place : ' + wins.join(' / ') + '. Outre-mer : ' + shipsBuilt + ' navires, ' + isles + ' comptoirs. Cités : ' + imps + ' niveaux d\'amélioration, ' + attacks + ' attaques.');
assert(stuck <= Math.ceil(N / 10), 'trop de parties sans fin');
console.log('Tout est bon.');
