// Vérifie le moteur puis simule des parties entre bots : node atout/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

const C = (r, s) => s * 8 + E.RANKS.indexOf(r);   // C('V', 1) : valet de cœur
const P = 0, H = 1, K = 2, T = 3;                 // pique, cœur, carreau, trèfle

// Points : 152 dans les cartes, 162 avec le dix de der.
{
  for (let t = 0; t < 4; t++) assert.strictEqual([...Array(32).keys()].reduce((s, c) => s + E.pts(c, t), 0), 152);
}

// Obligations au pli (atout cœur).
{
  const tr = (...xs) => xs.map(([who, card]) => ({ who, card }));
  // Fournir la couleur demandée.
  assert.deepStrictEqual(E.legal([C('7', P), C('A', K)], tr([0, C('R', P)]), H, 1), [C('7', P)]);
  // À l'atout, monter si possible.
  assert.deepStrictEqual(E.legal([C('7', H), C('A', H)], tr([0, C('10', H)]), H, 1), [C('A', H)]);
  assert.deepStrictEqual(E.legal([C('7', H), C('8', H)], tr([0, C('10', H)]), H, 1).sort(), [C('7', H), C('8', H)].sort());
  // Pas de la couleur, adversaire maître : couper.
  assert.deepStrictEqual(E.legal([C('7', H), C('A', K)], tr([0, C('R', P)]), H, 1), [C('7', H)]);
  // Partenaire maître : libre.
  assert.strictEqual(E.legal([C('7', H), C('A', K)], tr([0, C('A', P)], [1, C('7', P)]), H, 2).length, 2);
  // Adversaire a coupé : surcouper, sinon sous-couper.
  assert.deepStrictEqual(E.legal([C('V', H), C('7', H), C('A', K)], tr([0, C('A', P)], [1, C('9', H)]), H, 2), [C('V', H)]);
  assert.deepStrictEqual(E.legal([C('7', H), C('A', K)], tr([0, C('A', P)], [1, C('9', H)]), H, 2), [C('7', H)]);
  // Sans atout ni couleur : défausse libre.
  assert.strictEqual(E.legal([C('A', K), C('7', T)], tr([0, C('A', P)]), H, 1).length, 2);
  // Le valet d'atout bat le 9, qui bat l'as.
  assert.strictEqual(E.bestIdx(tr([0, C('A', H)], [1, C('9', H)], [2, C('V', H)], [3, C('10', H)]), H), 2);
  assert.strictEqual(E.bestIdx(tr([0, C('7', P)], [1, C('A', K)], [2, C('A', P)], [3, C('10', P)]), H), 2);
}

// Enchères : tout le monde passe deux fois, on redonne avec le donneur suivant.
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], {}, () => 0.3);
  const d = st.dealer;
  for (let r = 0; r < 8; r++) assert.strictEqual(E.apply(st, E.actor(st), { t: 'bid', take: false }), null);
  assert.strictEqual(st.dealer, (d + 1) % 4);
  assert.strictEqual(st.deal, 2);
  // Au 2e tour, impossible de nommer la couleur retournée.
  for (let r = 0; r < 4; r++) E.apply(st, E.actor(st), { t: 'bid', take: false });
  assert(E.apply(st, E.actor(st), { t: 'bid', take: true, suit: E.suit(st.turned) }));
  const who = E.actor(st), s = (E.suit(st.turned) + 1) % 4;
  assert.strictEqual(E.apply(st, who, { t: 'bid', take: true, suit: s }), null);
  assert.strictEqual(st.trump, s);
  assert(st.players.every(p => p.hand.length === 8));
  assert.strictEqual(st.players[who].hand.includes(st.turned), true);
}

// Partenaire choisi : opts.pair met le joueur choisi en face du premier.
{
  const st = E.newGame([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], { pair: 1 });
  assert.deepStrictEqual(st.players.map(p => p.name), ['A', 'C', 'B', 'D']);
  const st2 = E.newGame([{ name: 'Seul' }]);
  assert.strictEqual(st2.players.length, 4);
  assert.strictEqual(st2.players.filter(p => p.bot).length, 3);
}

// Parties simulées entre bots : 32 cartes toujours là, 162 points par donne, coups toujours permis.
const games = +(process.argv[2] || 40);
let deals = 0, made = 0, down = 0, tie = 0, capots = 0, belotes = 0;
for (let g = 0; g < games; g++) {
  const lv = g % 3;
  const st = E.newGame([0, 1, 2, 3].map(k => ({ name: 'Bot' + k, bot: true })), { target: E.TARGETS[g % 3] });
  let guard = 0;
  while (st.phase !== 'over') {
    assert(++guard < 20000, 'partie bloquée');
    if (st.phase === 'dealEnd') {
      const r = st.res;
      deals++;
      if (r.result === 'made') made++; else if (r.result === 'down') down++; else tie++;
      if (r.capot != null) capots++;
      if (r.belote != null) belotes++;
      assert.strictEqual(r.cardPts[0] + r.cardPts[1], 162, 'il manque des points');
      assert.strictEqual(st.won[0].length + st.won[1].length, 32, 'il manque des cartes');
      assert.strictEqual(E.apply(st, 0, { t: 'next' }), null);
      continue;
    }
    const i = E.actor(st);
    // Toutes les cartes sont quelque part, une seule fois.
    const all = [].concat(...st.players.map(p => p.hand), st.deck, st.trick.map(e => e.card), st.won[0], st.won[1], st.phase === 'bid' ? [st.turned] : []);
    assert.strictEqual(all.length, 32);
    assert.strictEqual(new Set(all).size, 32);
    const a = E.botAction(st, i, { level: lv });
    const err = E.apply(st, i, a);
    assert.strictEqual(err, null, 'coup refusé : ' + err + ' ' + JSON.stringify(a));
  }
  assert(st.places && st.places.filter(x => x === 1).length === 2);
}
console.log(`${games} parties, ${deals} donnes : ${made} contrats réussis, ${down} dedans, ${tie} litiges, ${capots} capots, ${belotes} belotes. Tout est bon.`);
