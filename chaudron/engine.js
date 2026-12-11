/* Chaudron : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.ChaudronEngine) comme dans Node (require).

   Chaque joueur a une grille de 12 ingrédients face cachée (3 rangées × 4 colonnes).
   À son tour, il pioche (pioche ou chaudron = défausse) puis échange la carte avec une carte
   de sa grille, ou, s'il a pioché dans la pioche, la jette au chaudron et retourne une carte.
   Une colonne de 3 cartes visibles identiques est distillée : elle quitte la grille.
   Dès qu'un joueur a toutes ses cartes visibles, chacun des autres joue un dernier tour.
   Moins on a de points, mieux c'est. La partie s'arrête quand quelqu'un atteint le seuil.

   Positions dans la grille : k = rangée * 4 + colonne (0..11). Colonne c = cases c, c+4, c+8. */
(function (root) {
  'use strict';

  const ROWS = 3, COLS = 4, SIZE = ROWS * COLS;
  // 150 cartes : -2 ×5, -1 ×10, 0 ×15, puis 1 à 12 ×10.
  function makeDeck() {
    const d = [];
    const add = (v, n) => { for (let i = 0; i < n; i++) d.push(v); };
    add(-2, 5); add(-1, 10); add(0, 15);
    for (let v = 1; v <= 12; v++) add(v, 10);
    return d;
  }
  const DECK_SIZE = 150;

  // Familles d'ingrédients (pour l'affichage et les règles).
  const FAMILIES = [
    { id: 'etoile', name: 'Poussière d\'étoile', min: -2, max: -1 },
    { id: 'rosee', name: 'Rosée de lune', min: 0, max: 0 },
    { id: 'herbe', name: 'Herbes', min: 1, max: 4 },
    { id: 'champi', name: 'Champignons', min: 5, max: 8 },
    { id: 'oeil', name: 'Yeux de triton', min: 9, max: 12 }
  ];
  const family = v => FAMILIES.findIndex(f => v >= f.min && v <= f.max);

  const TARGETS = [100, 50, 0]; // 0 : une seule manche

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function newGame(players, opts, rng) {
    opts = opts || {};
    const st = {
      ver: 0, phase: 'reveal', round: 0, target: TARGETS.includes(opts.target) ? opts.target : 100,
      players: players.map(p => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false, grid: [], score: 0, closed: 0 })),
      deck: [], discard: [], turn: 0, step: 'draw', hand: null, from: null,
      closer: -1, left: 0, starter: -1, last: null, results: null, ranking: null, log: []
    };
    dealRound(st, rng);
    return st;
  }

  function dealRound(st, rng) {
    st.round++;
    st.deck = shuffle(makeDeck(), rng);
    st.discard = [];
    st.players.forEach(p => { p.grid = []; for (let k = 0; k < SIZE; k++) p.grid.push({ v: st.deck.pop(), up: false }); });
    st.discard.push(st.deck.pop());
    st.phase = 'reveal'; st.step = 'draw'; st.hand = null; st.from = null;
    st.starter = st.closer; // celui qui a fini la manche précédente commence (sinon : plus grosse somme)
    st.closer = -1; st.left = 0; st.results = null; st.last = { t: 'deal' };
    st.log.push('Manche ' + st.round + ' : chacun retourne 2 cartes.');
    if (st.log.length > 30) st.log.splice(0, st.log.length - 30);
  }

  const upCount = p => p.grid.filter(c => c && c.up).length;
  const hiddenCount = p => p.grid.filter(c => c && !c.up).length;
  const allUp = p => p.grid.every(c => !c || c.up);
  const visibleSum = p => p.grid.reduce((s, c) => s + (c && c.up ? c.v : 0), 0);
  const fullSum = p => p.grid.reduce((s, c) => s + (c ? c.v : 0), 0);

  function log(st, s) { st.log.push(s); if (st.log.length > 30) st.log.splice(0, st.log.length - 30); }

  // Retire les colonnes de 3 cartes visibles identiques. Renvoie [{c, v}].
  function distill(st, p) {
    const out = [];
    for (let c = 0; c < COLS; c++) {
      const a = p.grid[c], b = p.grid[c + 4], d = p.grid[c + 8];
      if (a && b && d && a.up && b.up && d.up && a.v === b.v && b.v === d.v) {
        out.push({ c, v: a.v });
        st.discard.push(a.v, b.v, d.v);
        p.grid[c] = p.grid[c + 4] = p.grid[c + 8] = null;
      }
    }
    return out;
  }

  function refillDeck(st, rng) {
    if (st.deck.length) return true;
    if (st.discard.length < 2) return false;
    const top = st.discard.pop();
    st.deck = shuffle(st.discard, rng);
    st.discard = [top];
    return true;
  }

  function endTurn(st, i) {
    const p = st.players[i];
    const cols = distill(st, p);
    if (st.last) st.last.cols = cols;
    if (cols.length) log(st, p.name + ' distille ' + (cols.length > 1 ? cols.length + ' colonnes' : 'une colonne') + ' de ' + cols.map(x => x.v).join(', ') + '.');
    st.hand = null; st.from = null;
    if (st.closer < 0 && allUp(p)) {
      st.closer = i; st.left = st.players.length - 1;
      if (st.last) st.last.closed = true;
      log(st, p.name + ' a toutes ses cartes visibles : dernier tour pour les autres !');
    } else if (st.closer >= 0) st.left--;
    if (st.closer >= 0 && st.left <= 0) return endRound(st);
    st.turn = (i + 1) % st.players.length;
    st.step = 'draw';
  }

  function endRound(st) {
    const res = st.players.map(p => {
      p.grid.forEach(c => { if (c) c.up = true; });
      const cols = distill(st, p);
      return { pts: fullSum(p), cols: cols.length, doubled: false, add: 0 };
    });
    const ci = st.closer;
    if (ci >= 0) {
      const mine = res[ci].pts;
      const beaten = res.some((r, k) => k !== ci && r.pts <= mine);
      if (mine > 0 && beaten) res[ci].doubled = true;
    }
    res.forEach((r, k) => { r.add = r.doubled ? r.pts * 2 : r.pts; st.players[k].score += r.add; });
    st.results = { closer: ci, res };
    st.hand = null; st.from = null;
    const over = st.target === 0 || st.players.some(p => p.score >= st.target);
    st.ranking = ranking(st);
    st.phase = over ? 'over' : 'roundEnd';
    log(st, over ? st.players[st.ranking[0]].name + ' remporte la partie !' : 'Fin de la manche ' + st.round + '.');
  }

  function ranking(st) {
    return st.players.map((p, k) => k).sort((a, b) => st.players[a].score - st.players[b].score || a - b);
  }

  function startPlay(st) {
    // Premier joueur : celui qui a fini la manche d'avant, sinon la plus grosse somme visible.
    let s = st.starter;
    if (s < 0 || s >= st.players.length) {
      let best = -1e9;
      st.players.forEach((p, k) => { const v = visibleSum(p); if (v > best) { best = v; s = k; } });
    }
    st.phase = 'play'; st.turn = s; st.step = 'draw';
    log(st, st.players[s].name + ' commence.');
  }

  /* Applique l'action a du joueur i. Renvoie null si tout va bien, sinon un message d'erreur.
     Actions : {t:'reveal',k} (début de manche), {t:'draw',from:'deck'|'disc'}, {t:'swap',k},
     {t:'dump'} (jeter la carte piochée), {t:'flip',k} (après dump), {t:'next'} (manche suivante). */
  function apply(st, i, a, rng) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (a.t === 'next') {
      if (st.phase !== 'roundEnd') return 'La manche n\'est pas finie.';
      dealRound(st, rng); st.ver++; return null;
    }
    const k = a.k | 0;
    const validK = Number.isInteger(a.k) && k >= 0 && k < SIZE && p.grid[k];
    if (a.t === 'reveal') {
      if (st.phase !== 'reveal') return 'Ce n\'est plus le moment.';
      if (upCount(p) >= 2) return 'Vous avez déjà retourné 2 cartes.';
      if (!validK || p.grid[k].up) return 'Choisissez une carte face cachée.';
      p.grid[k].up = true;
      st.last = { who: i, t: 'reveal', k, v: p.grid[k].v };
      if (st.players.every(q => upCount(q) >= 2)) startPlay(st);
      st.ver++; return null;
    }
    if (st.phase !== 'play') return 'Ce n\'est pas le moment.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t === 'draw') {
      if (st.step !== 'draw') return 'Vous avez déjà pioché.';
      if (a.from === 'disc') {
        if (!st.discard.length) return 'Le chaudron est vide.';
        st.hand = st.discard.pop(); st.from = 'disc';
        st.last = { who: i, t: 'take', v: st.hand };
      } else {
        if (!refillDeck(st, rng)) return 'Plus de cartes à piocher.';
        st.hand = st.deck.pop(); st.from = 'deck';
        st.last = { who: i, t: 'draw', v: st.hand };
      }
      st.step = 'hold'; st.ver++; return null;
    }
    if (a.t === 'swap') {
      if (st.step !== 'hold') return 'Piochez d\'abord une carte.';
      if (!validK) return 'Case invalide.';
      const old = p.grid[k];
      st.discard.push(old.v);
      p.grid[k] = { v: st.hand, up: true };
      st.last = { who: i, t: 'swap', k, v: st.hand, old: old.v, wasUp: old.up, from: st.from };
      log(st, p.name + ' place un ' + st.hand + ' et jette un ' + old.v + '.');
      endTurn(st, i); st.ver++; return null;
    }
    if (a.t === 'dump') {
      if (st.step !== 'hold') return 'Piochez d\'abord une carte.';
      if (st.from !== 'deck') return 'Une carte prise au chaudron doit être placée dans votre grille.';
      if (!hiddenCount(p)) return 'Plus de carte à retourner : placez la carte.';
      st.discard.push(st.hand);
      st.last = { who: i, t: 'dump', v: st.hand };
      st.hand = null; st.from = null; st.step = 'flip';
      st.ver++; return null;
    }
    if (a.t === 'flip') {
      if (st.step !== 'flip') return 'Ce n\'est pas le moment de retourner une carte.';
      if (!validK || p.grid[k].up) return 'Choisissez une carte face cachée.';
      p.grid[k].up = true;
      st.last = { who: i, t: 'flip', k, v: p.grid[k].v };
      log(st, p.name + ' jette sa pioche et révèle un ' + p.grid[k].v + '.');
      endTurn(st, i); st.ver++; return null;
    }
    return 'Action inconnue.';
  }

  // Vue d'un joueur : les cartes face cachée sont masquées, la pioche réduite à un nombre.
  function view(st, me) {
    return {
      ver: st.ver, phase: st.phase, round: st.round, target: st.target, me,
      turn: st.turn, step: st.step, hand: st.hand, from: st.from, closer: st.closer, left: st.left,
      deck: st.deck.length, discard: st.discard.slice(-2), dcount: st.discard.length,
      players: st.players.map(p => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, score: p.score,
        grid: p.grid.map(c => c ? { v: c.up ? c.v : null, up: c.up } : null) })),
      last: st.last, results: st.results, ranking: st.ranking, log: st.log.slice(-6)
    };
  }

  /* ===== Bots ===== */
  const HID = 5.1; // valeur moyenne d'une carte cachée
  // Coût estimé d'une grille (plus bas = mieux). g : [{v,up}|null]
  function gridCost(g) {
    let s = 0;
    for (let c = 0; c < COLS; c++) {
      const col = [g[c], g[c + 4], g[c + 8]];
      if (col.some(x => !x)) continue;
      const ups = col.filter(x => x.up);
      if (ups.length === 3 && ups[0].v === ups[1].v && ups[1].v === ups[2].v) continue;
      let cs = 0;
      col.forEach(x => { cs += x.up ? x.v : HID; });
      // Deux cartes identiques et une cachée : chance de distiller la colonne plus tard.
      if (ups.length === 2 && ups[0].v === ups[1].v && ups[0].v > 0) cs -= 0.3 * (2 * ups[0].v + HID);
      s += cs;
    }
    return s;
  }
  const cloneGrid = g => g.map(c => c ? { v: c.v, up: c.up } : null);
  function simDistill(g) {
    for (let c = 0; c < COLS; c++) {
      const a = g[c], b = g[c + 4], d = g[c + 8];
      if (a && b && d && a.up && b.up && d.up && a.v === b.v && b.v === d.v) g[c] = g[c + 4] = g[c + 8] = null;
    }
    return g;
  }
  // Pénalité si l'action ferme la manche alors qu'on ne semble pas le plus bas.
  function closePenalty(st, i, g) {
    if (st.closer >= 0) return 0;
    if (!g.every(c => !c || c.up)) return 0;
    const mine = g.reduce((s, c) => s + (c ? c.v : 0), 0);
    const others = st.players.filter((q, k) => k !== i).map(q => q.grid.reduce((s, c) => s + (c ? (c.up ? c.v : HID) : 0), 0));
    const best = Math.min.apply(null, others);
    if (mine <= 0) return 0;
    return mine < best - 2 ? -4 : 25 + (mine - best);
  }
  // Meilleure case où poser la carte v : { k, cost }.
  function bestSwap(st, i, v) {
    const p = st.players[i];
    let best = null;
    p.grid.forEach((c, k) => {
      if (!c) return;
      const g = cloneGrid(p.grid);
      g[k] = { v, up: true };
      simDistill(g);
      const cost = gridCost(g) + closePenalty(st, i, g);
      if (!best || cost < best.cost) best = { k, cost };
    });
    return best;
  }
  function bestFlip(st, i) {
    const p = st.players[i];
    let best = null;
    p.grid.forEach((c, k) => {
      if (!c || c.up) return;
      // On préfère retourner dans une colonne sans paire en construction.
      const col = k % COLS;
      const ups = [p.grid[col], p.grid[col + 4], p.grid[col + 8]].filter(x => x && x.up);
      const pair = ups.length === 2 && ups[0].v === ups[1].v;
      const g = cloneGrid(p.grid); g[k] = { v: HID, up: true };
      const sc = (pair ? 5 : 0) + ups.length + closePenalty(st, i, g) + Math.random() * 0.5;
      if (!best || sc < best.sc) best = { k, sc };
    });
    return best;
  }

  function botAction(st, i) {
    const p = st.players[i];
    if (st.phase === 'reveal') {
      if (upCount(p) >= 2) return null;
      const hid = p.grid.map((c, k) => c && !c.up ? k : -1).filter(k => k >= 0);
      const used = p.grid.map((c, k) => c && c.up ? k % COLS : -1);
      const pool = hid.filter(k => !used.includes(k % COLS));
      const from = pool.length ? pool : hid;
      return { t: 'reveal', k: from[Math.floor(Math.random() * from.length)] };
    }
    if (st.phase !== 'play' || st.turn !== i) return null;
    const now = gridCost(p.grid);
    if (st.step === 'draw') {
      const top = st.discard[st.discard.length - 1];
      if (top !== undefined) {
        const b = bestSwap(st, i, top);
        if (b && now - b.cost >= 3 + (top > 6 ? 2 : 0)) return { t: 'draw', from: 'disc' };
      }
      return { t: 'draw', from: st.deck.length || st.discard.length > 1 ? 'deck' : 'disc' };
    }
    if (st.step === 'hold') {
      const b = bestSwap(st, i, st.hand);
      if (!b) return { t: 'dump' };
      if (st.from === 'disc' || !hiddenCount(p)) return { t: 'swap', k: b.k };
      const f = bestFlip(st, i);
      // Jeter puis retourner ne change pas le coût estimé, sauf si cela ferme mal la manche.
      const dumpCost = now + (f && f.sc >= 20 ? f.sc : 0);
      if (b.cost < dumpCost - 1) return { t: 'swap', k: b.k };
      return { t: 'dump' };
    }
    if (st.step === 'flip') {
      const f = bestFlip(st, i);
      return f ? { t: 'flip', k: f.k } : null;
    }
    return null;
  }

  const api = { ROWS, COLS, SIZE, DECK_SIZE, FAMILIES, TARGETS, family, makeDeck, shuffle, newGame, dealRound,
    apply, view, botAction, ranking, upCount, hiddenCount, allUp, visibleSum, fullSum };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ChaudronEngine = api;
})(typeof window !== 'undefined' ? window : this);
