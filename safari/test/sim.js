// Vérifie le moteur puis simule des parties entre bots : node safari/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Dé truqué : renvoie les valeurs données, dans l'ordre.
const dice = (...ds) => { let j = 0; return () => (ds[j++ % ds.length] - 1) / 6 + 0.01; };
function setup(n, opts) {
  const st = E.newGame(Array.from({ length: n || 2 }, (_, k) => ({ name: 'J' + k })), opts, () => 0);
  st.turn = 0;
  return st;
}
const roll = (st, i, d) => E.apply(st, i, { t: 'roll' }, dice(d));

// Départ : couleurs, enclos, premier joueur.
{
  const st = setup(2);
  assert.deepStrictEqual(st.players.map(p => p.col), [0, 2], 'à deux, face à face');
  assert(st.players.every(p => p.pawns.every(r => r === E.PEN)));
  assert.deepStrictEqual(st.opts, { goal: 4, climb: 'classic', pass: false });
  assert.deepStrictEqual(E.cleanOpts({ goal: 3, climb: 'x', pass: 'oui' }), { goal: 4, climb: 'classic', pass: false });
}

// Sortir sur un 6 seulement, et rejouer.
{
  const st = setup(2);
  assert.strictEqual(roll(st, 0, 3), null);
  assert.strictEqual(st.turn, 1, 'aucun animal ne bouge sur un 3 : au suivant');
  assert(E.apply(st, 0, { t: 'roll' }), 'pas son tour');
  assert.strictEqual(roll(st, 1, 6), null);
  assert.strictEqual(st.step, 'move');
  assert(E.apply(st, 1, { t: 'roll' }), 'dé déjà lancé');
  assert.strictEqual(E.apply(st, 1, { t: 'move', k: 2 }), null);
  assert.strictEqual(st.players[1].pawns[2], 0);
  assert.strictEqual(st.turn, 1, 'un 6 fait rejouer');
  assert.strictEqual(st.step, 'roll');
  assert.strictEqual(roll(st, 1, 6), null);
  assert(E.apply(st, 1, { t: 'move', k: 0 }), 'case de départ déjà prise par son troupeau');
  assert.strictEqual(E.apply(st, 1, { t: 'move', k: 2 }), null);
  assert.strictEqual(st.players[1].pawns[2], 6);
}

// Prise, interdiction de dépasser, galop libre.
{
  const st = setup(2);
  // J0 (col 0) en 10 = case 10 ; J1 (col 2, départ 28) en 38 = case 10 aussi : on place à la main.
  st.players[0].pawns[0] = 7;
  st.players[1].pawns[0] = 38;                 // case absolue (28 + 38) % 56 = 10
  assert.strictEqual(E.absOf(2, 38), 10);
  const m = E.moveOf(st, 0, 0, 3);
  assert(m && m.cap && m.cap.i === 1 && m.cap.k === 0, 'prise exacte');
  assert.strictEqual(E.moveOf(st, 0, 0, 5), null, 'on ne dépasse pas');
  st.opts.pass = true;
  assert(E.moveOf(st, 0, 0, 5), 'galop libre : on dépasse');
  st.opts.pass = false;
  assert.strictEqual(roll(st, 0, 3), null);
  assert.strictEqual(E.apply(st, 0, { t: 'move', k: 0 }), null);
  assert.strictEqual(st.players[1].pawns[0], E.PEN, 'retour à l\'enclos');
  assert.strictEqual(st.players[0].caps, 1);
  // Pas sur son propre troupeau.
  st.players[0].pawns[1] = 12;
  assert.strictEqual(E.moveOf(st, 0, 0, 2), null);
}

// Arrivée au pied du sentier, recul de l'excédent, marches, source.
{
  const st = setup(2);
  const p = st.players[0];
  p.pawns[0] = 52;
  assert.strictEqual(E.moveOf(st, 0, 0, 3).to, E.FOOT, 'nombre exact');
  const b = E.moveOf(st, 0, 0, 5);
  assert.strictEqual(b.to, 53, 'recul de l\'excédent (2 de trop)');
  assert(b.bounce);
  assert.strictEqual(E.moveOf(st, 0, 0, 6), null, 'recul jusqu\'à sa propre case : pas de coup');
  p.pawns[0] = E.FOOT;
  [2, 3, 4, 5, 6].forEach(d => assert.strictEqual(E.moveOf(st, 0, 0, d), null, 'il faut un 1 au pied'));
  assert.strictEqual(E.moveOf(st, 0, 0, 1).to, 56);
  p.pawns[0] = 56;
  assert.strictEqual(E.moveOf(st, 0, 0, 1), null);
  assert.strictEqual(E.moveOf(st, 0, 0, 2).to, 57);
  p.pawns[0] = 60;                             // 5e marche : un 6 pour la 6e
  assert.strictEqual(E.moveOf(st, 0, 0, 6).to, 61);
  p.pawns[0] = 61;
  assert.strictEqual(E.moveOf(st, 0, 0, 6).to, E.HOME);
  // Deux animaux du même troupeau ne partagent pas une marche.
  p.pawns[1] = 57; p.pawns[0] = 56;
  assert.strictEqual(E.moveOf(st, 0, 0, 2), null);
}

// Montée rapide.
{
  const st = setup(2, { climb: 'quick', goal: 1 });
  const p = st.players[0];
  p.pawns[0] = 52;
  assert.strictEqual(E.moveOf(st, 0, 0, 6).to, 58);
  p.pawns[0] = 59;
  assert.strictEqual(E.moveOf(st, 0, 0, 4), null, 'source au nombre exact');
  assert.strictEqual(E.moveOf(st, 0, 0, 3).to, E.HOME);
  assert.strictEqual(roll(st, 0, 3), null);
  assert.strictEqual(E.apply(st, 0, { t: 'move', k: 0 }), null);
  assert.strictEqual(st.phase, 'over', 'un seul animal suffit');
  assert.strictEqual(st.winner, 0);
  assert.strictEqual(st.rank[0], 0);
}

// Vue : tout est public, copie indépendante.
{
  const st = setup(3);
  const v = E.view(st, 1);
  v.players[0].pawns[0] = 30;
  assert.strictEqual(st.players[0].pawns[0], E.PEN);
  assert.deepStrictEqual(v.players.map(p => p.col), [0, 1, 2]);
}

// Parties simulées entre bots
const N = +(process.argv[2] || 100);
let maxMoves = 0, caps = 0, totalRolls = 0;
const OPTS = [{}, { climb: 'quick' }, { goal: 2 }, { pass: true }, { goal: 1, climb: 'quick', pass: true }];
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 3);
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'B' + k, bot: true })), OPTS[g % OPTS.length]);
  let moves = 0;
  while (st.phase !== 'over') {
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: g % 3 });
    assert(a, 'le bot doit avoir un coup');
    const err = E.apply(st, i, a);
    assert.strictEqual(err, null, 'coup de bot refusé : ' + err + ' ' + JSON.stringify(a));
    // Une seule bête par case de piste, positions valides.
    const seen = {};
    st.players.forEach((p, j) => p.pawns.forEach(r => {
      assert(Number.isInteger(r) && r >= E.PEN && r <= E.HOME, 'position valide');
      if (E.onTrack(r)) { const c = E.absOf(p.col, r); assert(!seen[c], 'deux animaux sur une case'); seen[c] = 1; }
      else if (r > E.FOOT && r < E.HOME) { const c = 'm' + j + ':' + r; assert(!seen[c], 'deux animaux sur une marche'); seen[c] = 1; }
    }));
    moves++;
    assert(moves < 40000, 'partie interminable');
  }
  assert(st.winner != null && E.homeCount(st.players[st.winner]) >= st.opts.goal);
  maxMoves = Math.max(maxMoves, moves);
  caps += st.players.reduce((n, p) => n + p.caps, 0);
  totalRolls += st.rolls;
}
console.log(`${N} parties, ${Math.round(totalRolls / N)} lancers en moyenne, ${maxMoves} actions au plus, ${caps} prises.`);
console.log('Tout est bon.');
