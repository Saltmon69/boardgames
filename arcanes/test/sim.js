// Vérifie le moteur puis simule des parties entre bots : node arcanes/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Petit générateur pseudo-aléatoire reproductible.
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const C = (s, r, d) => (d || 0) * 52 + s * 13 + (r - 1);   // carte : couleur, rang, paquet
const sortNum = a => a.slice().sort((x, y) => x - y);
const intact = st => assert.deepStrictEqual(sortNum(E.allCards(st)), Array.from({ length: 104 }, (_, i) => i), 'cartes perdues ou dupliquées');

// Les cartes
{
  assert.strictEqual(E.CARDS.length, 104);
  assert.strictEqual(E.cardName(C(1, 13)), 'Archimage de Flamme');
  assert(E.red(C(1, 5)) && E.red(C(2, 5)) && !E.red(C(0, 5)) && !E.red(C(3, 5)));
}

// La donne
{
  const st = E.newGame([{ name: 'A' }, { name: 'B', bot: true }], {}, rng(1));
  // Le premier joueur a déjà retourné la carte du dessus de son talon.
  st.players.forEach((p, k) => { assert.strictEqual(p.crap.length, 13); assert.strictEqual(p.stock.length + (k === st.turn ? 1 : 0), 35); assert.strictEqual(p.waste.length, 0); });
  assert(st.held != null && E.CARDS[st.held].d === st.turn);
  // La plus forte carte de crapette commence.
  const r = k => E.CARDS[st.players[k].crap[12]].r;
  if (r(0) !== r(1)) assert.strictEqual(st.turn, r(0) > r(1) ? 0 : 1);
  st.tab.forEach(t => assert.strictEqual(t.length, 1));
  st.players.forEach((p, k) => p.crap.concat(p.stock).forEach(id => assert.strictEqual(E.CARDS[id].d, k)));
  intact(st);
}

// Outil : une table vide où l'on place les cartes voulues.
function table(opts) {
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], opts || {}, rng(7));
  st.turn = 0; st.held = null; st.fault = null;
  st.players.forEach(p => { p.crap = []; p.stock = []; p.waste = []; });
  st.tab = st.tab.map(() => []); st.found = st.found.map(() => []);
  return st;
}

// Placements : autels, cercle, malédictions
{
  const st = table();
  assert(E.canFound(st, C(0, 1), 0));
  assert(!E.canFound(st, C(0, 2), 0));
  st.found[0].push(C(0, 1));
  assert(E.canFound(st, C(0, 2, 1), 0), 'deux paquets : le 2 de Lune de l\'autre paquet monte aussi');
  assert(!E.canFound(st, C(3, 2), 0));
  st.tab[0].push(C(0, 9));                         // 9 de Lune (ombre)
  assert(E.canTab(st, C(1, 8), 0));                // 8 de Flamme (lumière) : oui
  assert(!E.canTab(st, C(3, 8), 0));               // 8 de Givre (ombre) : non
  assert(!E.canTab(st, C(1, 7), 0));
  assert(E.canTab(st, C(3, 4), 1), 'une pile vide prend tout');
  st.players[1].crap.push(C(2, 6));
  assert(E.canLoad(st.players[1].crap, C(2, 5)) && E.canLoad(st.players[1].crap, C(2, 7)));
  assert(!E.canLoad(st.players[1].crap, C(1, 5)));
  assert(!E.canLoad(st.players[1].waste, C(2, 5)), 'défausse vide : pas de malédiction');
}

// Un tour : jouer, piocher, défausser ; on gagne en vidant tout
{
  const st = table();
  st.players[0].crap = [C(0, 1)];
  st.players[0].stock = [C(1, 9), C(1, 1)];
  st.players[1].stock = [C(3, 3)];
  st.tab[4].push(C(2, 12));
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'c', to: 'f0' }), null);
  assert.strictEqual(st.players[0].crap.length, 0);
  assert.strictEqual(E.apply(st, 0, { t: 'draw' }), null);
  assert.strictEqual(st.held, C(1, 1));
  assert(E.apply(st, 0, { t: 'discard' }), 'défausse refusée : la carte monte sur un autel');
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'h', to: 'f1' }), null);
  assert.strictEqual(E.apply(st, 0, { t: 'draw' }), null);
  assert.strictEqual(st.held, C(1, 9));
  assert.strictEqual(E.apply(st, 0, { t: 'discard' }), null);
  assert.strictEqual(st.turn, 1);
  assert.deepStrictEqual(st.players[0].waste, [C(1, 9)]);
  // B maudit A : le 10 de Flamme sur sa défausse.
  st.players[1].crap = [C(1, 10, 1)];
  assert.strictEqual(E.apply(st, 1, { t: 'move', from: 'c', to: 'ow' }), null);
  assert.deepStrictEqual(st.players[0].waste, [C(1, 9), C(1, 10, 1)]);
  assert(E.apply(st, 0, { t: 'draw' }), 'ce n\'est pas son tour');
}
{
  const st = table();
  st.players[0].crap = [C(0, 1)];
  st.players[1].crap = [C(3, 5)];
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'c', to: 'f3' }), null);
  assert.strictEqual(st.phase, 'over');
  assert.strictEqual(st.winner, 0);
}

// Crapette française : la carte du talon passe après celle du grimoire, et on peut monter
// la carte visible de la crapette ou de la défausse adverses sur un autel.
{
  const st = table();
  st.players[0].crap = [C(0, 8)];
  st.players[0].stock = [C(2, 2)];
  st.held = C(3, 4);
  st.players[1].crap = [C(1, 1)];
  st.players[1].waste = [C(3, 6)];
  st.tab[0].push(C(1, 9));                        // le 8 de Lune (grimoire) peut aller sur le 9 de Flamme
  st.tab[1].push(C(2, 5));                        // le 4 de Givre (en main) aussi, sur le 5 de Soleil
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'h', to: 't1' }), null);
  assert(st.fault && st.fault.why === 'crap', 'la carte en main avant le grimoire : faute');
  // Le 1 de Flamme du grimoire adverse monte sur un autel (jamais ailleurs).
  assert(E.apply(st, 0, { t: 'move', from: 'oc', to: 't2' }));
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'oc', to: 'f0' }), null);
  assert.deepStrictEqual(st.found[0], [C(1, 1)]);
  assert.strictEqual(st.players[1].crap.length, 0);
  assert(E.apply(st, 0, { t: 'move', from: 'ow', to: 'f1' }), 'le 6 de Givre ne monte pas sur un autel vide');
}
{
  // Le tour suivant commence avec la carte du talon déjà retournée.
  const st = table();
  st.players[0].stock = [C(0, 9)];
  st.held = C(0, 10);
  st.players[1].stock = [C(3, 7), C(3, 8)];
  st.players[1].crap = [C(1, 12)];
  st.players[0].crap = [C(2, 12)];
  assert.strictEqual(E.apply(st, 0, { t: 'discard' }), null);
  assert.strictEqual(st.turn, 1);
  assert.strictEqual(st.held, C(3, 8));
}

// Pioche vide : la défausse est retournée
{
  const st = table();
  st.players[0].waste = [C(0, 5), C(0, 6), C(0, 7)];
  st.players[1].crap = [C(3, 5)];
  st.players[0].crap = [C(3, 12)];
  assert.strictEqual(E.apply(st, 0, { t: 'draw' }), null);
  assert.strictEqual(st.held, C(0, 5), 'la première carte défaussée revient la première');
  assert.strictEqual(st.players[0].stock.length, 2);
  intactPart(st);
}
function intactPart(st) { const a = E.allCards(st); assert.strictEqual(new Set(a).size, a.length); }

// Fautes et « Contresort ! »
{
  const st = table();
  st.players[0].crap = [C(3, 12), C(0, 1)];      // 1 de Lune au-dessus : doit monter sur un autel
  st.players[0].stock = [C(2, 2)];
  st.players[1].crap = [C(1, 7)];
  st.tab[0].push(C(1, 2));
  // Coup hors autel alors que le 1 de Lune peut monter : faute.
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'c', to: 't1' }), null);
  assert(st.fault && st.fault.by === 0 && st.fault.why === 'fond');
  assert(E.apply(st, 0, { t: 'crapette' }), 'on ne crie pas pendant son propre tour');
  assert.strictEqual(E.apply(st, 1, { t: 'crapette' }), null);
  assert.strictEqual(st.turn, 1, 'le tour passe à celui qui crie');
  assert.strictEqual(st.fault, null);
}
{
  const st = table();
  st.players[0].crap = [C(0, 8)];
  st.players[0].stock = [C(2, 2), C(2, 3)];
  st.players[1].crap = [C(1, 7)];
  st.tab[0].push(C(1, 9));                       // le 8 de Lune peut aller sur le 9 de Flamme
  assert.strictEqual(E.apply(st, 0, { t: 'draw' }), null);
  assert(st.fault && st.fault.why === 'crap', 'piocher alors que le grimoire peut jouer : faute');
  // Un nouveau coup efface la faute.
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'c', to: 't0' }), null);
  assert.strictEqual(st.fault, null);
  // Fausse alerte : plus de cri jusqu'au prochain tour.
  assert.strictEqual(E.apply(st, 1, { t: 'crapette' }), null);
  assert.strictEqual(st.noCall, 1);
  assert(E.apply(st, 1, { t: 'crapette' }));
  assert.strictEqual(st.turn, 0);
}
{
  // Variante indulgente : le coup fautif est refusé.
  const st = table({ strict: true });
  st.players[0].crap = [C(3, 12), C(0, 1)];
  st.players[0].stock = [C(2, 2)];
  st.players[1].crap = [C(1, 7)];
  assert(E.apply(st, 0, { t: 'move', from: 'c', to: 't1' }));
  assert(E.apply(st, 0, { t: 'draw' }));
  assert.strictEqual(E.apply(st, 0, { t: 'move', from: 'c', to: 'f0' }), null);
}

// La vue : rien de caché ne fuit, et les coups calculés sur la vue sont les mêmes
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }], {}, rng(3));
  const v = E.view(st, 0);
  assert.strictEqual(v.players[1].crapN, 13);
  assert(!('crap' in v.players[1]) && !('stock' in v.players[0]));
  const a = E.moves(st, st.turn).map(m => m.from + m.to).sort();
  const b = E.moves(E.viewState(E.view(st, st.turn)), st.turn).map(m => m.from + m.to).sort();
  assert.deepStrictEqual(a, b);
}

// Parties simulées entre bots (avec cris de « Contresort ! »)
const N = +(process.argv[2] || 100);
const wins = [0, 0], ends = {};
let calls = 0, faults = 0, moves = 0, total = 0;
for (let g = 0; g < N; g++) {
  const R = rng(1000 + g);
  const lv = [g % 3, (g + 1) % 3];
  const st = E.newGame([{ name: 'A', bot: true }, { name: 'B', bot: true }], { strict: g % 5 === 4 }, R);
  let steps = 0, seen = 0;
  while (st.phase === 'play') {
    assert(steps++ < 40000, 'partie sans fin (partie ' + g + ')');
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: lv[i] }, R);
    assert(a, 'le bot ne trouve rien à faire');
    const err = E.apply(st, i, a, R);
    assert.strictEqual(err, null, 'coup de bot refusé : ' + err + ' ' + JSON.stringify(a));
    if (st.fault && st.fault.n !== seen) {
      seen = st.fault.n; faults++;
      const o = 1 - st.fault.by;
      if (E.botCall(st, o, { level: lv[o] }, R)) { assert.strictEqual(E.apply(st, o, { t: 'crapette' }, R), null); calls++; }
    }
    if (steps % 50 === 0) intact(st);
  }
  intact(st);
  wins[st.winner]++;
  const why = st.why ? 'au départage' : 'grimoire et pioche vidés';
  ends[why] = (ends[why] || 0) + 1;
  moves += st.moves; total++;
}
console.log(`${N} parties : victoires A ${wins[0]}, B ${wins[1]} ; fins : ${JSON.stringify(ends)} ; ${Math.round(moves / total)} actions par partie ; ${faults} fautes, ${calls} « Contresort ! ».`);
console.log('Tous les tests du moteur sont passés.');
