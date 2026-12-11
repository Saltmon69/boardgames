// Vérifie le moteur de Néon Arcade et fait jouer des parties entre bots : node carrom/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Disposition de départ : 9 + 9 pions, la reine, aucun chevauchement
{
  const G = E.newGame([{ name:'A' }, { name:'B' }]);
  assert.strictEqual(G.pieces.filter(p => p.k==='w').length, 9);
  assert.strictEqual(G.pieces.filter(p => p.k==='b').length, 9);
  assert.strictEqual(G.pieces.filter(p => p.k==='q').length, 1);
  for (const a of G.pieces) for (const b of G.pieces) if (a !== b) assert(Math.hypot(a.x-b.x, a.y-b.y) >= 2*E.RC - 1e-6, 'chevauchement au départ');
}
// Déterminisme : le même tir rejoué donne exactement le même résultat
{
  const G = E.newGame([{ name:'A' }, { name:'B' }]);
  const shot = { x:12.34, vx:-150.5, vy:4800 };
  const run = () => { const [x, y] = E.basePos(0, shot.x), [vx, vy] = E.toBoardVel(0, shot.vx, shot.vy); return new E.Sim(G.pieces, { x, y, vx, vy }).run(); };
  const a = run(), b = run();
  assert.deepStrictEqual(a.b.map(p => [p.x, p.y, p.on]), b.b.map(p => [p.x, p.y, p.on]));
  assert(a.t > 0.5, 'la casse doit durer');
}
// Repères des 4 côtés : le palet part vers le centre
for (let s = 0; s < 4; s++) {
  const [x, y] = E.basePos(s, 0), [vx, vy] = E.toBoardVel(s, 0, 100);
  assert(x * vx + y * vy < 0, 'côté ' + s);
}
// Placement : hors ligne ou sur un pion, refusé
{
  const G = E.newGame([{ name:'A' }, { name:'B' }]);
  assert(!E.canPlace(G, 0, E.XMAX + 1));
  G.pieces[1].x = 0; G.pieces[1].y = E.BL;
  assert(!E.canPlace(G, 0, 0));
  assert(E.apply(G, 0, { t:'shot', x:0, vx:0, vy:3000 }));
  assert(E.apply(G, 0, { t:'shot', x:100, vx:0, vy:-3000 }), 'tir vers l\'arrière refusé');
}
// Faute : palet dans la poche, un pion de pénalité revient
{
  const G = E.newGame([{ name:'A' }, { name:'B' }]);
  G.first = false;
  G.pieces.filter(p => p.k==='w').slice(0, 2).forEach(p => { p.on = false; });
  // Tir en diagonale vers la poche en haut à gauche, sans rien sur le chemin
  G.pieces.forEach(p => { if (p.on) { p.x = 300; p.y = 0; } });
  G.pieces.forEach((p, i) => { if (p.on) { p.x = 300 - (i % 3) * 40; p.y = -200 + Math.floor(i / 3) * 40; } });
  const [sx, sy] = E.basePos(0, -E.XMAX), dx = -E.POCKET - sx, dy = -E.POCKET - sy, L = Math.hypot(dx, dy);
  const err = E.apply(G, 0, { t:'shot', x:-E.XMAX, vx:dx / L * 3500, vy:-dy / L * 3500 });
  assert.strictEqual(err, null);
  if (G.last.foul) { assert.strictEqual(E.offCount(G, 'w'), 1, 'pénalité'); assert.strictEqual(G.turn, 1); }
}
// Parties complètes entre bots
const N = +(process.argv[2] || 6);
let boards = 0, shots = 0, maxShots = 0, t0 = Date.now();
for (let g = 0; g < N; g++) {
  const four = g % 2 === 1;
  const players = (four ? ['A','B','C','D'] : ['A','B']).map(n => ({ name:n, bot:true }));
  const G = E.newGame(players, { mode:g % 3 === 0 ? 'match' : 'board' });
  let n = 0;
  while (G.phase !== 'over' && n < 3000) {
    if (G.phase === 'boardover') { assert.strictEqual(E.apply(G, 0, { t:'next' }), null); continue; }
    const j = G.turn, a = E.botShot(G, j, { level:g % 3 });
    let err = a ? E.apply(G, j, a) : 'aucun tir';
    if (err) { const x = E.nearestPlace(G, G.players[j].side, 0); err = E.apply(G, j, { t:'shot', x, vx:0, vy:2500 }); }
    assert.strictEqual(err, null, 'tir refusé');
    const on = G.pieces.filter(p => p.on);
    on.forEach(p => assert(Math.abs(p.x) <= E.H && Math.abs(p.y) <= E.H, 'pièce hors du plateau'));
    n++;
  }
  assert.strictEqual(G.phase, 'over', 'partie non terminée en 3000 tirs');
  boards += G.boards.length; shots += n; maxShots = Math.max(maxShots, n);
  console.log(`Partie ${g + 1} (${four ? '2 contre 2' : '1 contre 1'}, ${G.mode}) : ${G.scores.join(' - ')} en ${G.boards.length} plateau(x), ${n} tirs`);
}
console.log(`OK : ${N} parties, ${boards} plateaux, ${shots} tirs (max ${maxShots}), ${((Date.now() - t0) / 1000).toFixed(1)} s`);
