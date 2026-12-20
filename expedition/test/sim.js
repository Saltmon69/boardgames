// Simule des parties entre bots pour vérifier le moteur : node expedition/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');
// tests unitaires
assert(E.makeGroup({t:'run',n:4},[0,1,2,96]));            // 1,2,3 + joker
assert(!E.makeGroup({t:'run',n:4},[0,1,2,4]));            // 1,2,3,5 : trou
assert(E.makeGroup({t:'run',n:4},[0,1,2,96]).s===1);
assert(E.makeGroup({t:'set',n:3},[0,12,96]).v===1);
assert(!E.makeGroup({t:'set',n:3},[96,97,98]));           // que des jokers
assert(!E.makeGroup({t:'run',n:4,mono:true},[0,1,14,15])); // 2 couleurs
const g = E.makeGroup({t:'run',n:4},[8,9,10,11]);         // 9..12
assert.deepStrictEqual(E.hitSpots(g, 7), ['lo']);
assert.deepStrictEqual(E.hitSpots(g, 96), ['lo']);
assert(E.findLay([0,12,24,1,13,96], E.STAGES[0]));
assert(!E.findLay([0,12,1,13], E.STAGES[0]));
assert.strictEqual(E.missing([0,12,1,13], E.STAGES[0]), 2);
// Composition manuelle : débuts possibles d'une suite, pose complétée, place des Boussoles
assert.deepStrictEqual(E.runStarts({t:'run',n:4},[1,2,3,96]), [1,2]);   // 2,3,4 + Boussole en 1 ou en 5
assert.deepStrictEqual(E.runStarts({t:'run',n:4},[1,2,96]), []);        // trop court
assert.strictEqual(E.makeGroup({t:'run',n:4},[1,2,3,96],{start:null}).s, 2);
assert(!E.makeGroup({t:'run',n:4},[1,2,3,96],{start:'x'}));
{
  const hand = [0,12,24,1,13,96,5];
  const lay = E.completeLay(hand, E.STAGES[0], [[1],[]]);   // le joueur veut ses 2 dans le groupe 1
  assert(lay && lay[0].ids.includes(1) && lay[0].ids.includes(13) && lay[0].ids.includes(96));
  assert.deepStrictEqual(lay[1].ids.slice().sort((a,b)=>a-b), [0,12,24]);
  assert(!E.completeLay(hand, E.STAGES[0], [[0,1],[]]));    // 1 et 2 ensemble : impossible
  assert(E.completeLay(hand, E.STAGES[0], [[],[]]));
  const st = E.newGame([{name:'A'},{name:'B'}]);
  st.players[0].stage = 2; st.players[0].hand = [0,12,24,1,2,3,96,50]; st.turn = 0; st.step = 'play';
  assert(!E.apply(st, 0, {t:'lay', groups:[[0,12,24],[1,2,3,96]], starts:[null,1]}));
  assert.strictEqual(st.players[0].laid[1].s, 1);           // Boussole placée en 1, pas en 5
  assert.strictEqual(st.players[0].laid[1].ids[0], 96);
}
// Orages : à 2 joueurs, impossible de viser deux fois de suite le même joueur
{
  const st = E.newGame([{name:'A'},{name:'B'}]);
  st.players[0].hand = [104, 105, 0, 1, 2]; st.turn = 0; st.step = 'play';
  assert(!E.apply(st, 0, {t:'discard', card:104, target:1}));
  assert.strictEqual(st.turn, 0);                         // B passe : A rejoue
  assert(st.players[1].shield);
  st.step = 'play';
  assert.deepStrictEqual(E.stormTargets(st, 0), []);      // B est protégé
  assert(!E.apply(st, 0, {t:'discard', card:105, target:1})); // défaussé, mais sans effet
  assert(!st.players[1].skip);
  assert.strictEqual(st.turn, 1); assert(!st.players[1].skip);
  st.step = 'play'; assert(!E.apply(st, 1, {t:'discard', card:st.players[1].hand[0]}));
  assert(!st.players[1].shield);                          // B a rejoué : de nouveau visable
}

const N = +process.argv[2] || 200;
let rounds = 0, actions = 0, t0 = Date.now();
for (let n = 0; n < N; n++) {
  const np = 2 + (n % 5);
  const st = E.newGame(Array.from({length: np}, (_, k) => ({name: 'B' + k, bot: true})));
  let guard = 0;
  while (st.phase !== 'over') {
    if (++guard > 200000) throw new Error('boucle infinie');
    if (st.phase === 'roundEnd') { rounds++; assert(!E.apply(st, 0, {t: 'next'})); continue; }
    const skippedBefore = st.players.map(p => p.shield);
    const a = E.botAction(st, st.turn);
    if (a.t === 'discard' && a.target !== undefined) assert(!skippedBefore[a.target], 'Orage enchaîné sur un joueur qui vient de passer');
    const err = E.apply(st, st.turn, a);
    if (err) { console.log(JSON.stringify(a), err, st.players[st.turn].hand); throw new Error(err); }
    actions++;
    // invariant : 108 cartes au total
    const all = st.deck.length + st.discard.length + st.players.reduce((s, p) => s + p.hand.length + (p.laid ? p.laid.reduce((x, g) => x + g.ids.length, 0) : 0), 0);
    assert.strictEqual(all, 108);
  }
}
console.log(`${N} parties, ${rounds} manches, ${actions} actions, ${(rounds/N).toFixed(1)} manches/partie, ${Date.now()-t0} ms`);
