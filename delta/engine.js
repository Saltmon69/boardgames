/* Delta : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.DeltaEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   Sur les rives du Nil, les bâtisseurs posent des tuiles de pierre triangulaires. Chaque tuile
   porte trois chiffres de 0 à 5, un à chaque coin, lus dans le sens des aiguilles d'une montre
   en ordre croissant (56 tuiles, toutes les combinaisons). On pose une tuile contre une autre :
   chaque coin qui touche un coin déjà posé doit porter le même chiffre.

   Une manche :
   - chacun reçoit 9 tuiles (à 2), 7 (à 3 ou 4) ou 6 (à 5 ou 6) ; le reste fait la réserve ;
   - commence celui qui a le plus gros triple (5-5-5…), sinon la plus grosse tuile ;
   - à son tour : poser une tuile (on marque la somme de ses trois chiffres, plus les bonus),
     ou piocher (−5, jusqu'à 3 fois par tour), puis passer (−10) si l'on n'a toujours rien posé ;
   - la manche s'arrête quand un joueur a posé toute sa main (+25 et la somme des tuiles des
     autres), ou quand tout le monde passe, réserve vide (le plus petit reste marque la somme
     des restes des autres moins le sien).
   Bonus : ouverture par un triple +10, Pyramide +20 (grand triangle de 4 tuiles), Pont du Nil +40
   (la tuile touche une tuile par un côté et une autre par la pointe opposée), Soleil de Râ +50
   (6 tuiles autour d'un même point).
   La partie se joue en une manche, ou jusqu'à 200 ou 400 points.

   Plateau : grille de triangles. La case (x, y) pointe vers le haut si x + y est pair, vers le bas
   sinon. Ses coins sont des points (u, l) du réseau (u : demi-pas horizontaux, l : ligne).
   Une tuile posée garde son identifiant et sa rotation r : le coin k de la case (dans le sens des
   aiguilles d'une montre) porte le chiffre v[(k + r) % 3] de la tuile. */
(function (root) {
  'use strict';

  const MAXP = 6, MAXV = 5;
  const HAND_FOR = { 1: 9, 2: 9, 3: 7, 4: 7, 5: 6, 6: 6 };
  const MAX_DRAW = 3, DRAW_PEN = 5, PASS_PEN = 10, OUT_BONUS = 25;
  const BONUS = { open: 10, pyr: 20, bridge: 40, sun: 50 };
  const TARGETS = [0, 200, 400];      // 0 : une seule manche
  const NAMES = { open: 'Ouverture royale', pyr: 'Pyramide', bridge: 'Pont du Nil', sun: 'Soleil de Râ' };

  /* ===== Les 56 tuiles ===== */
  const TILES = [];
  for (let a = 0; a <= MAXV; a++) for (let b = a; b <= MAXV; b++) for (let c = b; c <= MAXV; c++) TILES.push({ id: TILES.length, v: [a, b, c] });
  const tile = id => TILES[id];
  const sumOf = id => { const t = TILES[id]; return t ? t.v[0] + t.v[1] + t.v[2] : 0; };
  const isTriple = id => { const t = TILES[id]; return !!t && t.v[0] === t.v[2]; };
  // Rotations utiles (un triple n'en a qu'une).
  const rotsOf = id => isTriple(id) ? [0] : [0, 1, 2];

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ===== Géométrie de la grille ===== */
  const key = (x, y) => x + ',' + y;
  const isUp = (x, y) => (((x + y) % 2) + 2) % 2 === 0;
  // Coins dans le sens des aiguilles d'une montre (y vers le bas).
  // Vers le haut : sommet, bas droite, bas gauche. Vers le bas : haut gauche, haut droite, bas.
  const corners = (x, y) => isUp(x, y) ? [[x + 1, y], [x + 2, y + 1], [x, y + 1]] : [[x, y], [x + 2, y], [x + 1, y + 1]];
  // Voisines par un côté, avec le coin (de cette case) opposé à ce côté.
  const sides = (x, y) => isUp(x, y) ? [[x - 1, y, 1], [x + 1, y, 2], [x, y + 1, 0]] : [[x - 1, y, 1], [x + 1, y, 0], [x, y - 1, 2]];
  // Les 6 cases autour d'un point.
  const around = (u, l) => [[u - 2, l - 1], [u - 1, l - 1], [u, l - 1], [u - 2, l], [u - 1, l], [u, l]];
  const valAt = (id, r, k) => TILES[id].v[(k + r) % 3];

  // B : { board:{ "x,y":{id,r,by,n} }, vx:{ "u,l":chiffre } } (l'état ou une vue).
  const filled = (B, x, y) => !!B.board[key(x, y)];
  const empty = B => { for (const k in B.board) return false; return true; };

  // Une pose est-elle permise ? (la première tuile se pose en 0,0)
  function legal(B, id, x, y, r) {
    if (!TILES[id] || filled(B, x, y)) return false;
    if (empty(B)) return x === 0 && y === 0;
    if (!sides(x, y).some(([a, b]) => filled(B, a, b))) return false;
    const cs = corners(x, y);
    for (let k = 0; k < 3; k++) {
      const v = B.vx[key(cs[k][0], cs[k][1])];
      if (v !== undefined && v !== valAt(id, r, k)) return false;
    }
    return true;
  }
  // Cases où l'on peut poser quelque chose (vides, contre une tuile).
  function frontier(B) {
    if (empty(B)) return [[0, 0]];
    const out = [], seen = {};
    for (const k in B.board) {
      const [x, y] = k.split(',').map(Number);
      sides(x, y).forEach(([a, b]) => { const kk = key(a, b); if (!B.board[kk] && !seen[kk]) { seen[kk] = 1; out.push([a, b]); } });
    }
    return out;
  }
  // Points d'une pose (sans la jouer) : somme, bonus.
  function scorePlace(B, id, x, y, r) {
    const first = empty(B);
    const bonus = [];
    if (first) { if (isTriple(id)) bonus.push('open'); }
    else {
      const ns = sides(x, y), touching = ns.filter(([a, b]) => filled(B, a, b));
      if (touching.length === 1) {
        const opp = corners(x, y)[touching[0][2]];
        if (B.vx[key(opp[0], opp[1])] !== undefined) bonus.push('bridge');
      }
      const has = (a, b) => (a === x && b === y) || filled(B, a, b);
      // Pyramide : une case et ses 3 voisines, toutes posées (la nouvelle tuile au centre ou en coin).
      const centers = [[x, y]].concat(touching.map(([a, b]) => [a, b]));
      centers.forEach(([a, b]) => { if (sides(a, b).every(([c, d]) => has(c, d))) bonus.push('pyr'); });
      // Soleil : les 6 cases autour d'un coin de la tuile.
      corners(x, y).forEach(([u, l]) => { if (around(u, l).every(([c, d]) => has(c, d))) bonus.push('sun'); });
    }
    const pts = sumOf(id) + bonus.reduce((n, b) => n + BONUS[b], 0);
    return { pts, bonus };
  }
  // Tous les coups possibles avec une main.
  function movesFor(B, hand) {
    const out = [], cells = frontier(B), done = {};
    hand.forEach(id => {
      if (done[id]) return; done[id] = 1;
      cells.forEach(([x, y]) => rotsOf(id).forEach(r => { if (legal(B, id, x, y, r)) out.push({ id, x, y, r }); }));
    });
    return out;
  }

  /* ===== Événements et journal ===== */
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    (st.ev || (st.ev = [])).push(e);
    if (st.ev.length > 24) st.ev.splice(0, st.ev.length - 24);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }
  const handSum = p => p.hand.reduce((n, id) => n + sumOf(id), 0);

  /* ===== Partie ===== */
  function newGame(players, opts, rng) {
    opts = opts || {};
    const ps = players.slice(0, MAXP);
    const st = {
      ver: 0, phase: 'play', round: 0, target: TARGETS.includes(opts.target) ? opts.target : 200,
      players: ps.map(p => ({ name: String(p.name || 'Bâtisseur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        hand: [], score: 0, gain: 0, fresh: null })),
      board: {}, vx: {}, pool: [], placed: 0, turn: 0, drawn: 0, passes: 0,
      res: null, winner: null, last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    newRound(st, rng);
    return st;
  }

  function newRound(st, rng) {
    const R = rng || rngDefault;
    st.round++;
    st.phase = 'play'; st.board = {}; st.vx = {}; st.placed = 0; st.drawn = 0; st.passes = 0; st.res = null;
    st.pool = shuffle(TILES.map(t => t.id), R);
    const n = HAND_FOR[st.players.length] || 7;
    st.players.forEach(p => { p.hand = st.pool.splice(0, n); p.gain = 0; p.fresh = null; });
    // Commence : le plus gros triple, sinon la plus grosse tuile.
    const best = p => Math.max(...p.hand.map(id => (isTriple(id) ? 100 : 0) + sumOf(id) + id / 1000));
    let s = 0;
    st.players.forEach((p, k) => { if (best(p) > best(st.players[s])) s = k; });
    st.turn = s;
    log(st, 'Manche ' + st.round + ' : ' + st.players[s].name + ' pose la première pierre.');
    emit(st, { t: 'round', round: st.round, who: s });
  }

  function nextTurn(st) {
    st.turn = (st.turn + 1) % st.players.length;
    st.drawn = 0;
    st.players[st.turn].fresh = null;
  }

  function endRound(st, w, blocked) {
    const others = st.players.reduce((n, p, k) => n + (k === w ? 0 : handSum(p)), 0);
    const gain = blocked ? Math.max(0, others - handSum(st.players[w])) : OUT_BONUS + others;
    st.players[w].score += gain; st.players[w].gain += gain;
    st.res = { winner: w, blocked: !!blocked, gain, others, hands: st.players.map(p => p.hand.slice()), gains: st.players.map(p => p.gain) };
    log(st, blocked ? 'Plus personne ne peut bâtir : ' + st.players[w].name + ' a le plus petit reste et marque ' + gain + '.'
      : st.players[w].name + ' a posé toutes ses pierres : +' + gain + '.');
    const reached = st.target > 0 && st.players.some(p => p.score >= st.target);
    if (!st.target || reached) {
      st.phase = 'over';
      const order = st.players.map((p, k) => k).sort((a, b) => st.players[b].score - st.players[a].score || a - b);
      st.winner = order[0];
      emit(st, { t: 'end', winner: w, gain, blocked: !!blocked });
      emit(st, { t: 'over', winner: st.winner });
      log(st, st.players[st.winner].name + ' bâtit l\'empire avec ' + st.players[st.winner].score + ' points !');
    } else {
      st.phase = 'roundEnd';
      emit(st, { t: 'end', winner: w, gain, blocked: !!blocked });
    }
  }

  /* ===== Actions =====
     {t:'place', id, x, y, r} poser une tuile · {t:'draw'} piocher · {t:'pass'} passer · {t:'next'} manche suivante */
  function apply(st, i, a) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (a.t === 'next') {
      if (st.phase !== 'roundEnd') return 'La manche n\'est pas finie.';
      newRound(st); st.ver++; return null;
    }
    if (st.phase !== 'play') return 'Ce n\'est pas le moment.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t === 'place') {
      const h = p.hand.indexOf(a.id);
      if (!Number.isInteger(a.id) || h < 0) return 'Cette tuile n\'est pas dans votre main.';
      if (!Number.isInteger(a.x) || !Number.isInteger(a.y) || Math.abs(a.x) > 200 || Math.abs(a.y) > 200) return 'Case inconnue.';
      if (![0, 1, 2].includes(a.r)) return 'Rotation inconnue.';
      if (!legal(st, a.id, a.x, a.y, a.r)) return empty(st) ? 'La première tuile se pose au centre.' : 'Les chiffres ne correspondent pas à ceux qui touchent cette case.';
      const sc = scorePlace(st, a.id, a.x, a.y, a.r);
      p.hand.splice(h, 1);
      st.board[key(a.x, a.y)] = { id: a.id, r: a.r, by: i, n: ++st.placed };
      corners(a.x, a.y).forEach(([u, l], k) => { st.vx[key(u, l)] = valAt(a.id, a.r, k); });
      p.score += sc.pts; p.gain += sc.pts;
      st.passes = 0;
      if (p.fresh === a.id) p.fresh = null;
      emit(st, { t: 'place', who: i, id: a.id, x: a.x, y: a.y, r: a.r, pts: sc.pts, bonus: sc.bonus });
      log(st, p.name + ' pose ' + TILES[a.id].v.join('-') + ' : +' + sc.pts + (sc.bonus.length ? ' (' + sc.bonus.map(b => NAMES[b]).join(', ') + ')' : '') + '.');
      if (!p.hand.length) endRound(st, i, false);
      else nextTurn(st);
      st.ver++;
      return null;
    }
    if (a.t === 'draw') {
      if (!st.pool.length) return 'La réserve est vide.';
      if (st.drawn >= MAX_DRAW) return 'Vous avez déjà pioché ' + MAX_DRAW + ' fois : passez votre tour.';
      const id = st.pool.pop();
      p.hand.push(id); p.fresh = id;
      st.drawn++;
      p.score -= DRAW_PEN; p.gain -= DRAW_PEN;
      emit(st, { t: 'draw', who: i, k: st.drawn });
      log(st, p.name + ' pioche une pierre (−' + DRAW_PEN + ').');
      st.ver++;
      return null;
    }
    if (a.t === 'pass') {
      if (st.pool.length && st.drawn < MAX_DRAW) return 'Piochez d\'abord (jusqu\'à ' + MAX_DRAW + ' fois) avant de passer.';
      p.score -= PASS_PEN; p.gain -= PASS_PEN;
      st.passes++;
      emit(st, { t: 'pass', who: i });
      log(st, p.name + ' passe (−' + PASS_PEN + ').');
      if (!st.pool.length && st.passes >= st.players.length) {
        // Plus personne ne peut jouer : le plus petit reste l'emporte.
        let w = 0;
        st.players.forEach((q, k) => { if (handSum(q) < handSum(st.players[w])) w = k; });
        endRound(st, w, true);
      } else nextTurn(st);
      st.ver++;
      return null;
    }
    return 'Action inconnue.';
  }

  /* ===== Vue d'un joueur : sa main ; celles des autres seulement à la fin de la manche ===== */
  function view(st, me) {
    const open = st.phase !== 'play';
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, round: st.round, target: st.target, winner: st.winner,
      drawn: st.drawn, pool: st.pool.length, placed: st.placed,
      board: JSON.parse(JSON.stringify(st.board)), vx: Object.assign({}, st.vx),
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, score: p.score, gain: p.gain,
        handN: p.hand.length, hand: k === me || open ? p.hand.slice() : null, fresh: k === me ? p.fresh : null })),
      res: st.res ? JSON.parse(JSON.stringify(st.res)) : null,
      last: st.last, ev: (st.ev || []).slice(), log: st.log.slice(-8)
    };
  }

  /* ===== Bots =====
     Ils ne voient que leur vue. Trois niveaux (opts.level 0, 1, 2) :
     0 joue souvent un coup au hasard ; 1 prend le coup qui rapporte le plus ;
     2 cherche aussi à se débarrasser des grosses tuiles et évite d'offrir un Soleil au suivant. */
  function evalMove(B, m, level, hand) {
    const sc = scorePlace(B, m.id, m.x, m.y, m.r);
    let val = sc.pts;
    if (level >= 2) {
      val += sumOf(m.id) * 0.4;
      // Points presque entourés (5 cases sur 6) : un Soleil offert au joueur suivant.
      const has = (a, b) => (a === m.x && b === m.y) || filled(B, a, b);
      corners(m.x, m.y).forEach(([u, l]) => { const n = around(u, l).filter(([c, d]) => has(c, d)).length; if (n === 5) val -= 7; });
      // Garder une main variée : jouer un chiffre dont on a beaucoup.
      const cnt = {}; hand.forEach(id => TILES[id].v.forEach(v => { cnt[v] = (cnt[v] || 0) + 1; }));
      TILES[m.id].v.forEach(v => { val += (cnt[v] || 0) * 0.15; });
    }
    return val;
  }
  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    if (st.phase !== 'play' || st.turn !== i) return null;
    const p = st.players[i];
    const level = opts.level == null ? 1 : opts.level;
    const ms = movesFor(st, p.hand);
    if (ms.length) {
      if (level === 0 && R() < 0.5) { const m = ms[Math.floor(R() * ms.length)]; return { t: 'place', id: m.id, x: m.x, y: m.y, r: m.r }; }
      let best = null, bv = -Infinity;
      ms.forEach(m => { const v = evalMove(st, m, level, p.hand) + (level === 0 ? R() * 6 : R() * 0.01); if (v > bv) { bv = v; best = m; } });
      return { t: 'place', id: best.id, x: best.x, y: best.y, r: best.r };
    }
    if (st.pool.length && st.drawn < MAX_DRAW) return { t: 'draw' };
    return { t: 'pass' };
  }
  // Meilleur coup « simple » (aide du joueur) : celui qui rapporte le plus, ou null.
  function hint(B, hand) {
    let best = null, bv = -Infinity;
    movesFor(B, hand).forEach(m => { const v = scorePlace(B, m.id, m.x, m.y, m.r).pts; if (v > bv) { bv = v; best = m; } });
    return best;
  }
  // Coup de secours (ne jamais bloquer une partie).
  function fallback(st, i) {
    const p = st.players[i];
    const m = movesFor(st, p.hand)[0];
    if (m) return { t: 'place', id: m.id, x: m.x, y: m.y, r: m.r };
    return st.pool.length && st.drawn < MAX_DRAW ? { t: 'draw' } : { t: 'pass' };
  }
  const actor = st => st.phase !== 'play' ? -1 : st.turn;

  const api = { MAXP, MAXV, HAND_FOR, MAX_DRAW, DRAW_PEN, PASS_PEN, OUT_BONUS, BONUS, TARGETS, NAMES, TILES,
    tile, sumOf, isTriple, rotsOf, key, isUp, corners, sides, around, valAt, legal, frontier, scorePlace, movesFor, handSum,
    newGame, apply, view, botAction, hint, fallback, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DeltaEngine = api;
})(typeof window !== 'undefined' ? window : this);
