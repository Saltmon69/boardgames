// Vérifie le moteur puis simule des parties entre bots : node odyssee/test/sim.js [parties]
const E = require('../engine.js');
const assert = require('assert');

// Le plateau
{
  const S = E.SPACES;
  assert.strictEqual(S[0].k, 'start');
  assert.strictEqual(S[S.length - 1].k, 'retro');
  assert.strictEqual(E.UNITS, E.ROWS * E.ROW, 'le plateau remplit toutes les rangées');
  const forks = S.filter(s => s.next.length > 1);
  assert.deepStrictEqual(forks.map(s => s.fork), ['f1', 'f2', 'f3', 'f4']);
  forks.forEach(s => assert.strictEqual(s.opts.length, 2));
  // Toutes les cases sont atteignables et mènent à la Rétrospective.
  const seen = new Set([0]), todo = [0];
  while (todo.length) { const a = todo.pop(); S[a].next.forEach(b => { if (!seen.has(b)) { seen.add(b); todo.push(b); } }); }
  assert.strictEqual(seen.size, S.length);
  S.forEach(s => { if (s.k !== 'retro') assert(s.next.length, 'case sans suite : ' + s.id); });
  // Les routes d'un carrefour restent sur une même rangée du dessin.
  S.filter(s => s.lane).forEach(s => assert.strictEqual(Math.floor(s.u / E.ROW), Math.floor((s.u + 0.49) / E.ROW), 'route coupée : ' + s.id));
  assert.strictEqual(E.OPP.length, 30);
  E.EVENTS.concat(E.FATE).forEach(c => assert(c.fx || c.opts, c.n));
}

function setup(n) {
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'J' + k })), {}, () => 0.01);
  return st;
}

// Premier tour : le carrefour de la formation, avant de lancer la roue.
{
  const st = setup(2), i = st.turn, p = st.players[i];
  assert.strictEqual(st.pend.kind, 'fork');
  assert(E.apply(st, i, { t: 'spin' }), 'il faut choisir avant de lancer');
  const arts = st.pend.opts.findIndex(o => o.br === 'arts');
  assert.strictEqual(E.apply(st, i, { t: 'choose', k: arts }), null);
  assert(p.school);
  assert.strictEqual(p.loans, 1, '25 k€ de frais avec 10 k€ : un prêt');
  assert.strictEqual(p.money, 5);
  assert.strictEqual(st.step, 'spin');
  assert.strictEqual(st.turn, i, 'le même joueur lance ensuite la roue');
  p.mod = 'pas'; p.modv = 3;   // trois cases : une carte Opportunité, sans choix à faire
  assert.strictEqual(E.apply(st, i, { t: 'spin' }), null);
  assert.strictEqual(E.SPACES[p.at].k, 'opp');
  assert.strictEqual(p.hand.length, 2);
  // L'autre joueur choisit Autodidacte : il choisit aussitôt sa discipline parmi deux.
  const j = st.turn;
  assert.notStrictEqual(j, i);
  const self = st.pend.opts.findIndex(o => o.br === 'self');
  E.apply(st, j, { t: 'choose', k: self });
  assert.strictEqual(st.pend.kind, 'career');
  assert.strictEqual(st.pend.opts.length, 2);
  assert(st.pend.opts.every(id => !E.CAREERS[id].deg));
  E.apply(st, j, { t: 'choose', k: 0 });
  assert(st.players[j].career != null);
  // Ce que l'autre a en main reste caché.
  const v = E.view(st, i);
  assert.strictEqual(v.players[j].hand, null);
  assert.strictEqual(v.players[j].handN, st.players[j].hand.length);
}

// Cartes : une par tour, « Pas mesuré », le Mécène ne se joue pas.
{
  const st = setup(2), i = st.turn, p = st.players[i];
  E.apply(st, i, { t: 'choose', k: st.pend.opts.findIndex(o => o.br === 'self') });
  E.apply(st, i, { t: 'choose', k: 0 });
  const pas = E.OPP.find(c => c.k === 'pas').id, mec = E.OPP.find(c => c.k === 'mecene').id;
  p.hand = [pas, mec];
  assert(E.apply(st, i, { t: 'card', k: 1 }), 'le Mécène ne se joue pas');
  assert(E.apply(st, i, { t: 'card', k: 0, v: 5 }), 'Pas mesuré : 1 à 3');
  assert.strictEqual(E.apply(st, i, { t: 'card', k: 0, v: 2 }), null);
  assert(E.apply(st, i, { t: 'card', k: 0 }), 'une seule carte par tour');
  const exp = E.SPACES[p.go].next[0];   // la route choisie au carrefour, puis une case
  E.apply(st, i, { t: 'spin' });
  assert.strictEqual(p.at, exp, 'deux cases');
}

// Le Mécène annule une perte imposée.
{
  const st = setup(2), i = st.turn, p = st.players[i];
  const mec = E.OPP.find(c => c.k === 'mecene').id;
  p.hand = [mec]; p.money = 3;
  // Imprévu « Cambriolage » (−10) posé sur le dessus de la pioche.
  const cam = E.EVENTS.findIndex(c => c.n === 'Cambriolage');
  st.decks.ev.push(cam);
  st.pend = null; st.step = 'spin';
  p.at = E.SPACES.findIndex(s => s.k === 'ev' && !s.br && E.SPACES[s.id - 1] && !E.SPACES[s.id - 1].br) - 1;
  p.mod = 'pas'; p.modv = 1;
  E.apply(st, i, { t: 'spin' });
  assert.strictEqual(E.SPACES[p.at].k, 'ev');
  assert.strictEqual(p.money, 3, 'perte annulée');
  assert.strictEqual(p.hand.length, 0);
}


// Reculer, défier, vendre.
{
  const st = setup(2), i = st.turn, j = 1 - i, p = st.players[i], q = st.players[j];
  E.apply(st, i, { t: 'choose', k: st.pend.opts.findIndex(o => o.br === 'self') });
  E.apply(st, i, { t: 'choose', k: 0 });
  p.mod = 'pas'; p.modv = 1;
  E.apply(st, i, { t: 'spin' });          // première case de la route Autodidacte (un Cachet)
  const first = p.at;
  // Croche-pied : l'autre artiste fait reculer celui-ci jusqu'au départ.
  E.apply(st, j, { t: 'choose', k: 0 });
  if (st.pend) E.apply(st, j, { t: 'choose', k: 0 });
  q.hand = [E.OPP.find(c => c.k === 'croche').id];
  assert(E.apply(st, j, { t: 'card', k: 0, v: j }), 'on ne se vise pas soi-même');
  assert.strictEqual(E.apply(st, j, { t: 'card', k: 0, v: i }), null);
  assert.strictEqual(p.at, 0);
  assert.strictEqual(p.route.f1, 'self', 'la route choisie est gardée');
  // Revenu au départ, il repart sur la même route sans rechoisir.
  st.turn = i; st.pend = null; st.step = 'spin'; p.played = false;
  p.mod = 'pas'; p.modv = 1;
  E.apply(st, i, { t: 'spin' });
  assert.strictEqual(p.at, first);
  // Duel : chacun lance la roue, le gagnant prend 2 ★ et 5 k€.
  st.turn = i; st.pend = null; st.step = 'spin';
  const f0 = p.fame + q.fame, m0 = p.money + q.money, l0 = p.loans + q.loans;
  st.pend = { kind: 'target', who: i, why: 'duel', opts: [j], then: 'end', rem: 0 }; st.step = 'choose';
  assert.strictEqual(E.apply(st, i, { t: 'choose', k: 0 }), null);
  const d = st.ev.filter(e => e.t === 'duel').pop();
  assert(d);
  assert.strictEqual(p.fame + q.fame, f0 + (d.w < 0 ? 0 : 2));
  assert.strictEqual(p.money + q.money - 20 * (p.loans + q.loans - l0), m0);
  // Enchères : l'œuvre vendue disparaît et rapporte qualité × (roue + 3) ÷ 2.
  st.turn = i; p.works = [6, 2];
  st.pend = { kind: 'sale', who: i, opts: [0, 1, -1], then: 'end', rem: 0 }; st.step = 'choose';
  const money = p.money;
  E.apply(st, i, { t: 'choose', k: 0 });
  const sold = st.ev.filter(e => e.t === 'sold').pop();
  assert.deepStrictEqual(p.works, [2]);
  assert.strictEqual(p.money, money + sold.price);
  assert(sold.price >= 12 && sold.price <= 39);
  // Les œuvres gardées comptent en ★ à la fin.
  assert.strictEqual(E.score({ money: 0, loans: 0, fame: 1, joy: 0, works: [10, 1], hand: [] }).fame, 1 + 5 + 1);
}

// Parties complètes entre bots.
const N = +(process.argv[2] || 100);
let turns = 0, routes = {}, wins = { arts: 0, self: 0 }, totals = [];
for (let g = 0; g < N; g++) {
  const n = 2 + (g % 5);
  const st = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'Bot' + k, bot: true })));
  const lv = st.players.map((_, k) => (g + k) % 3);
  let guard = 0;
  while (st.phase === 'play') {
    assert(++guard < 3000, 'partie sans fin');
    const i = E.actor(st);
    const a = E.botAction(st, i, { level: lv[i] });
    assert(a, 'le bot ne propose rien');
    const err = E.apply(st, i, a);
    if (err) {
      const b = E.fallback(st, i);
      assert.strictEqual(E.apply(st, i, b), null, 'secours refusé : ' + err);
    }
    st.players.forEach(p => { assert(p.money >= 0, 'argent négatif'); assert(p.fame >= 0 && p.joy >= 0); });
    assert(E.pace(st) >= 800);
  }
  assert(st.players.every(p => p.retired));
  assert.deepStrictEqual(st.players.map(p => p.rank).sort((a, b) => a - b), st.players.map((_, k) => k + 1));
  assert(st.results && st.winner != null);
  const w = st.players[st.winner];
  wins[w.route.f1]++;
  st.players.forEach(p => { Object.values(p.route).forEach(r => { routes[r] = (routes[r] || 0) + 1; }); });
  st.results.forEach(r => totals.push(r.total));
  turns += st.turns / n;
}
const avg = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length);
console.log(`${N} parties : ${Math.round(turns / N)} tours par joueur en moyenne, score moyen ${avg(totals)}.`);
console.log('Routes prises :', JSON.stringify(routes), '· victoires selon la formation :', JSON.stringify(wins));
console.log('Tout est bon.');
