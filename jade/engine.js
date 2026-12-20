/* Jade : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.JadeEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   Jeu de tuiles numérotées, de 2 à 4 joueurs.
   - 106 tuiles : les nombres 1 à 13 en 4 couleurs, chacune en 2 exemplaires (104), plus 2 jokers.
   - Chacun reçoit 14 tuiles ; le reste forme la réserve, face cachée.
   - Une combinaison est :
       une SUITE : au moins 3 nombres consécutifs de la même couleur (1 ne suit pas 13) ;
       une SÉRIE : 3 ou 4 tuiles du même nombre, toutes de couleurs différentes.
     Un joker remplace n'importe quelle tuile.
   - À son tour, on pose au moins une tuile de son chevalet, ou bien on pioche une tuile.
   - Première pose : des combinaisons faites uniquement avec ses propres tuiles, qui valent
     au moins 30 points au total (chaque tuile vaut son nombre, un joker vaut la tuile qu'il remplace).
     Tant qu'on n'a pas fait sa première pose, on ne touche pas aux combinaisons de la table.
   - Ensuite, on peut réorganiser librement toute la table (déplacer, couper, compléter,
     reprendre un joker en le remplaçant…), à condition qu'à la fin du tour toutes les
     combinaisons soient valides, qu'aucune tuile de la table ne soit revenue sur un chevalet,
     et qu'on ait posé au moins une tuile.
   - Le premier qui vide son chevalet gagne la manche. Si la réserve est vide et que plus
     personne ne peut jouer (un tour complet sans pose), celui qui a le moins de points
     sur son chevalet l'emporte.
   - Points : chaque perdant perd la valeur de son chevalet (joker = 30) ; le gagnant marque
     la somme des chevalets des autres (moins le sien s'il lui reste des tuiles).

   Tuiles : identifiants 0..105. id < 104 : couleur c = floor(id / 26), nombre n = id % 13 + 1.
   104 et 105 : jokers.
   Le texte affiché est dans NAMES : les règles ne manipulent que des identifiants. */
(function (root) {
  'use strict';

  const MAXP = 4, HAND = 14, INIT = 30, JOKER_PTS = 30, MAXN = 13;
  const COLORS = ['c0', 'c1', 'c2', 'c3'];
  const NAMES = {
    game: 'Jade',
    colors: { c0: 'jade', c1: 'cinabre', c2: 'ivoire', c3: 'encre' },
    joker: 'Dragon'
  };

  /* ===== Les tuiles ===== */
  const TILES = [];
  for (let c = 0; c < 4; c++) for (let k = 0; k < 2; k++) for (let n = 1; n <= MAXN; n++) TILES.push({ id: TILES.length, c: COLORS[c], n, j: false });
  TILES.push({ id: 104, c: null, n: 0, j: true }, { id: 105, c: null, n: 0, j: true });
  const NT = TILES.length;
  const tile = id => TILES[id];
  const isJ = id => id >= 104;
  const tileName = id => isJ(id) ? NAMES.joker : TILES[id].n + ' ' + NAMES.colors[TILES[id].c];
  // Valeur d'une tuile restée sur un chevalet en fin de manche.
  const rackValue = ids => ids.reduce((s, id) => s + (isJ(id) ? JOKER_PTS : TILES[id].n), 0);

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ===== Combinaisons =====
     arrange(ids) dit si ces tuiles forment une combinaison valide, et dans quel ordre les poser.
     Renvoie { kind:'run'|'group', order:[ids], vals:[nombre de chaque place], pts } ou null.
     Pour une suite, l'ordre donné est gardé s'il est déjà valide (le joueur a pu choisir
     où placer un joker) ; sinon les jokers bouchent les trous puis prolongent la suite vers le haut. */
  function asGroup(ids) {
    if (ids.length < 3 || ids.length > 4) return null;
    const real = ids.filter(id => !isJ(id));
    if (!real.length) return null;
    const n = TILES[real[0]].n;
    if (real.some(id => TILES[id].n !== n)) return null;
    const cs = new Set(real.map(id => TILES[id].c));
    if (cs.size !== real.length) return null;
    const order = real.slice().sort((a, b) => COLORS.indexOf(TILES[a].c) - COLORS.indexOf(TILES[b].c)).concat(ids.filter(isJ));
    return { kind: 'group', order, vals: order.map(() => n), pts: n * order.length };
  }
  function asRunGiven(ids) {
    // L'ordre donné forme-t-il une suite ?
    const i0 = ids.findIndex(id => !isJ(id));
    if (i0 < 0) return null;
    const c = TILES[ids[i0]].c, start = TILES[ids[i0]].n - i0;
    if (start < 1 || start + ids.length - 1 > MAXN) return null;
    for (let i = 0; i < ids.length; i++) {
      if (isJ(ids[i])) continue;
      const t = TILES[ids[i]];
      if (t.c !== c || t.n !== start + i) return null;
    }
    const vals = ids.map((_, i) => start + i);
    return { kind: 'run', order: ids.slice(), vals, pts: vals.reduce((a, b) => a + b, 0) };
  }
  function asRun(ids) {
    if (ids.length < 3 || ids.length > MAXN) return null;
    const given = asRunGiven(ids);
    if (given) return given;
    const real = ids.filter(id => !isJ(id)).sort((a, b) => TILES[a].n - TILES[b].n);
    const jokers = ids.filter(isJ);
    if (!real.length) return null;
    const c = TILES[real[0]].c;
    if (real.some(id => TILES[id].c !== c)) return null;
    for (let i = 1; i < real.length; i++) if (TILES[real[i]].n === TILES[real[i - 1]].n) return null;
    const lo = TILES[real[0]].n, hi = TILES[real[real.length - 1]].n;
    const gaps = hi - lo + 1 - real.length;
    if (gaps > jokers.length) return null;
    let extra = jokers.length - gaps;
    const up = Math.min(extra, MAXN - hi), down = extra - up;
    if (lo - down < 1) return null;
    const order = [], vals = [];
    let j = 0, r = 0;
    for (let v = lo - down; v <= hi + up; v++) {
      if (r < real.length && TILES[real[r]].n === v) order.push(real[r++]);
      else order.push(jokers[j++]);
      vals.push(v);
    }
    return { kind: 'run', order, vals, pts: vals.reduce((a, b) => a + b, 0) };
  }
  function arrange(ids) {
    if (!Array.isArray(ids) || ids.length < 3) return null;
    // Une seule vraie tuile et deux jokers : on préfère la suite (elle vaut plus).
    const g = asGroup(ids), r = asRun(ids);
    if (r && g) return asRunGiven(ids) || r.pts >= g.pts ? r : g;
    return r || g;
  }
  const validSet = ids => !!arrange(ids);

  /* ===== Lecture de l'état ===== */
  const flat = sets => [].concat(...sets);
  const sameSet = (a, b) => a.length === b.length && a.slice().sort((x, y) => x - y).every((v, i) => v === b.slice().sort((x, y) => x - y)[i]);

  // Vérifie une pose : la nouvelle table proposée par le joueur i. Renvoie { err } ou { sets, placed, pts }.
  function checkPlay(st, i, sets) {
    const p = st.players[i];
    if (!Array.isArray(sets) || sets.length > 60) return { err: 'Table invalide.' };
    const clean = [];
    for (const s of sets) {
      if (!Array.isArray(s)) return { err: 'Table invalide.' };
      if (!s.length) continue;
      if (s.length > MAXN || s.some(id => !Number.isInteger(id) || id < 0 || id >= NT)) return { err: 'Table invalide.' };
      clean.push(s.slice());
    }
    const all = flat(clean);
    if (new Set(all).size !== all.length) return { err: 'Une tuile apparaît deux fois.' };
    const before = new Set(flat(st.table));
    const now = new Set(all);
    for (const id of before) if (!now.has(id)) return { err: 'Les tuiles de la table doivent y rester.' };
    const rack = new Set(p.rack);
    const placed = all.filter(id => !before.has(id));
    if (placed.some(id => !rack.has(id))) return { err: 'Cette tuile n\'est pas sur votre chevalet.' };
    if (!placed.length) return { err: 'Posez au moins une tuile, ou piochez.' };
    const arr = [];
    for (const s of clean) {
      const a = arrange(s);
      if (!a) return { err: 'Une combinaison n\'est pas valide : ' + s.map(tileName).join(', ') + '.' };
      arr.push(a);
    }
    let pts = 0;
    if (!p.opened) {
      // Première pose : la table d'avant ne bouge pas, et les nouvelles combinaisons ne viennent que du chevalet.
      const left = st.table.map(s => s.slice());
      for (let k = 0; k < clean.length; k++) {
        const s = clean[k];
        const fromRack = s.filter(id => rack.has(id)).length;
        if (fromRack === s.length) { pts += arr[k].pts; continue; }
        if (fromRack) return { err: 'Pour votre première pose, n\'utilisez que vos propres tuiles.' };
        const j = left.findIndex(o => sameSet(o, s));
        if (j < 0) return { err: 'Avant votre première pose, vous ne pouvez pas toucher à la table.' };
        left.splice(j, 1);
      }
      if (pts < INIT) return { err: 'Votre première pose doit valoir au moins ' + INIT + ' points (ici ' + pts + ').' };
    }
    return { sets: arr.map(a => a.order), placed, pts };
  }

  // Événements récents (numérotés) : l'interface les rejoue en animations.
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    (st.ev || (st.ev = [])).push(e);
    if (st.ev.length > 24) st.ev.splice(0, st.ev.length - 24);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }

  /* ===== Partie ===== */
  function newGame(players, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const ps = players.slice(0, MAXP);
    const pool = shuffle(TILES.map(t => t.id), R);
    const st = {
      ver: 0, phase: 'play', turn: 0, turns: 0, passes: 0,
      players: ps.map(p => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        rack: [], opened: false })),
      table: [], pool, winner: null, results: null, out: false,
      last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    st.players.forEach(p => { for (let k = 0; k < HAND; k++) p.rack.push(st.pool.pop()); });
    st.turn = Math.floor(R() * st.players.length);
    log(st, st.players[st.turn].name + ' commence.');
    startTurn(st);
    return st;
  }

  function startTurn(st) {
    st.turns++;
    emit(st, { t: 'turn', who: st.turn });
  }
  function nextTurn(st) {
    st.turn = (st.turn + 1) % st.players.length;
    startTurn(st);
  }

  function finish(st, w) {
    st.phase = 'over';
    const vals = st.players.map(p => rackValue(p.rack));
    if (w == null) {
      // Partie bloquée : le plus petit chevalet gagne (puis le moins de tuiles).
      w = 0;
      st.players.forEach((p, k) => { if (vals[k] < vals[w] || (vals[k] === vals[w] && p.rack.length < st.players[w].rack.length)) w = k; });
      st.out = false;
    } else st.out = true;
    const others = vals.reduce((s, v, k) => s + (k === w ? 0 : v), 0);
    st.results = st.players.map((p, k) => ({ left: vals[k], tiles: p.rack.length, pts: k === w ? others - vals[k] : -vals[k] }));
    st.winner = w;
    emit(st, { t: 'over', winner: w, out: st.out });
    log(st, st.players[w].name + (st.out ? ' vide son chevalet et gagne !' : ' gagne avec le plus petit chevalet.'));
  }

  /* ===== Actions =====
     {t:'play', sets:[[ids], …]}  la table entière telle qu'elle doit être à la fin du tour
     {t:'draw'}                   piocher une tuile (ou passer si la réserve est vide) */
  function apply(st, i, a) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La manche est finie.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t === 'draw') {
      if (st.pool.length) {
        const id = st.pool.pop();
        p.rack.push(id);
        st.passes = 0;
        emit(st, { t: 'draw', who: i, tile: id });
        log(st, p.name + ' pioche.');
      } else {
        st.passes++;
        emit(st, { t: 'pass', who: i });
        log(st, p.name + ' passe (réserve vide).');
        if (st.passes >= st.players.length) { finish(st, null); st.ver++; return null; }
      }
      nextTurn(st);
      st.ver++;
      return null;
    }
    if (a.t !== 'play') return 'Action inconnue.';
    const r = checkPlay(st, i, a.sets);
    if (r.err) return r.err;
    const first = !p.opened;
    const placedSet = new Set(r.placed);
    p.rack = p.rack.filter(id => !placedSet.has(id));
    st.table = r.sets;
    p.opened = true;
    st.passes = 0;
    emit(st, { t: 'play', who: i, tiles: r.placed.slice(), first, pts: first ? r.pts : 0 });
    log(st, p.name + (first ? ' fait sa première pose (' + r.pts + ' points).' : ' pose ' + r.placed.length + ' tuile' + (r.placed.length > 1 ? 's' : '') + '.'));
    if (!p.rack.length) finish(st, i);
    else nextTurn(st);
    st.ver++;
    return null;
  }

  /* ===== Vue d'un joueur : son chevalet ; ceux des autres restent cachés jusqu'à la fin ===== */
  function view(st, me) {
    const over = st.phase === 'over';
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, turns: st.turns, winner: st.winner, out: st.out,
      pool: st.pool.length, passes: st.passes,
      table: st.table.map(s => s.slice()),
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, opened: p.opened,
        rackN: p.rack.length, rack: k === me || over ? p.rack.slice() : null })),
      results: st.results ? JSON.parse(JSON.stringify(st.results)) : null,
      last: st.last && st.last.t === 'draw' && st.last.who !== me ? Object.assign({}, st.last, { tile: null }) : st.last,
      ev: (st.ev || []).map(e => e.t === 'draw' && e.who !== me ? Object.assign({}, e, { tile: null }) : e),
      log: st.log.slice(-8)
    };
  }

  /* ===== Bots =====
     Ils ne voient que leur propre vue. Trois niveaux (opts.level 0, 1, 2) :
     0 : pose seulement des combinaisons faites avec son chevalet ;
     1 : complète aussi les combinaisons de la table avec ses tuiles ;
     2 : réorganise en plus la table : échange une tuile contre une autre (et reprend les jokers),
         coupe une longue suite pour y glisser une tuile, emprunte une tuile en bout de suite
         ou dans une série de 4 pour former une nouvelle combinaison. */

  // Meilleur découpage d'une liste de tuiles en combinaisons (recherche bornée).
  // must : tuiles qui doivent toutes être utilisées (sinon la solution est refusée).
  // goal 'pts' : maximiser les points (première pose) ; sinon le nombre de tuiles posées.
  function bestMelds(ids, o) {
    o = o || {};
    const must = new Set(o.must || []);
    const goal = o.goal || 'count';
    const sorted = ids.filter(id => !isJ(id)).sort((a, b) => (COLORS.indexOf(TILES[a].c) - COLORS.indexOf(TILES[b].c)) || (TILES[a].n - TILES[b].n) || a - b);
    // Les jokers obligatoires d'abord : ce sont eux qui servent en premier.
    const jokers = ids.filter(isJ).sort((a, b) => must.has(b) - must.has(a));
    let best = { sets: [], count: 0, pts: 0 }, found = must.size === 0, nodes = 0;
    const LIMIT = o.limit || 20000;
    const used = new Set();
    const score = (count, pts) => goal === 'pts' ? pts * 100 + count : count * 1000 + pts;
    function rec(idx, jLeft, sets, count, pts) {
      if (++nodes > LIMIT) return;
      while (idx < sorted.length && used.has(sorted[idx])) idx++;
      if (idx >= sorted.length) {
        if ([...must].some(id => !used.has(id))) return;
        if (!found || score(count, pts) > score(best.count, best.pts)) { best = { sets: sets.map(s => s.slice()), count, pts }; found = true; }
        return;
      }
      const t = sorted[idx], T = TILES[t];
      // 1) Suites qui commencent par cette tuile (jokers pour boucher les trous et prolonger).
      {
        const run = [t]; let jl = jLeft, v = T.n;
        const take = [];
        while (v < MAXN) {
          v++;
          const nx = sorted.find(id => !used.has(id) && id !== t && !run.includes(id) && TILES[id].c === T.c && TILES[id].n === v);
          if (nx != null) run.push(nx);
          else if (jl > 0) { run.push(jokers[jokers.length - jl]); jl--; }
          else break;
          if (run.length >= 3) take.push({ set: run.slice(), jl });
        }
        for (let k = take.length - 1; k >= 0; k--) {
          const { set, jl: rest } = take[k];
          const a = arrange(set);
          if (!a) continue;
          set.forEach(id => used.add(id));
          sets.push(a.order);
          rec(idx + 1, rest, sets, count + set.length, pts + a.pts);
          sets.pop();
          set.forEach(id => used.delete(id));
        }
      }
      // 2) Séries avec ce nombre.
      {
        const byColor = {};
        sorted.forEach(id => { if (!used.has(id) && id !== t && TILES[id].n === T.n && TILES[id].c !== T.c && byColor[TILES[id].c] == null) byColor[TILES[id].c] = id; });
        const others = Object.values(byColor);
        const subsets = [[]];
        others.forEach(x => { const l = subsets.length; for (let s = 0; s < l; s++) subsets.push(subsets[s].concat([x])); });
        subsets.sort((a, b) => b.length - a.length);
        for (const sub of subsets) {
          for (let jn = 0; jn <= Math.min(jLeft, 2); jn++) {
            const size = 1 + sub.length + jn;
            if (size < 3 || size > 4) continue;
            const set = [t].concat(sub, jokers.slice(jokers.length - jLeft, jokers.length - jLeft + jn));
            const a = arrange(set);
            if (!a || a.kind !== 'group') continue;
            set.forEach(id => used.add(id));
            sets.push(a.order);
            rec(idx + 1, jLeft - jn, sets, count + set.length, pts + a.pts);
            sets.pop();
            set.forEach(id => used.delete(id));
          }
        }
      }
      // 3) La tuile reste sur le chevalet.
      if (!must.has(t)) rec(idx + 1, jLeft, sets, count, pts);
    }
    rec(0, jokers.length, [], 0, 0);
    return found ? best : null;
  }

  // Ajoute une tuile à une combinaison si le résultat reste valide (renvoie le nouvel ordre ou null).
  function extend(set, id) {
    const a = arrange(set.concat([id])) || arrange([id].concat(set));
    return a ? a.order : null;
  }

  function botPlan(v, level) {
    const me = v.players[v.me];
    let rack = me.rack.slice();
    const table = v.table.map(s => s.slice());
    if (!me.opened) {
      const b = bestMelds(rack, { goal: 'pts' });
      if (!b || b.pts < INIT) return null;
      return table.concat(b.sets);
    }
    const sets = table;
    let placed = 0;
    const takeFromRack = ids => { const s = new Set(ids); rack = rack.filter(id => !s.has(id)); placed += ids.length; };
    // Combinaisons du chevalet. Le joueur prudent garde ses jokers tant qu'il a beaucoup de tuiles.
    const keepJ = level >= 2 && rack.length > 6;
    const pool = keepJ ? rack.filter(id => !isJ(id)) : rack;
    const b = bestMelds(pool, {});
    if (b && b.count) { b.sets.forEach(s => sets.push(s)); takeFromRack(flat(b.sets)); }
    if (level >= 1) {
      // Compléter la table, tuile par tuile, tant que ça marche.
      let again = true, guard = 0;
      while (again && guard++ < 60) {
        again = false;
        for (const id of rack.slice()) {
          if (isJ(id) && rack.length > 3) continue;
          for (let k = 0; k < sets.length; k++) {
            const ns = extend(sets[k], id);
            if (ns) { sets[k] = ns; takeFromRack([id]); again = true; break; }
          }
        }
      }
    }
    if (level >= 2) {
      let guard = 0, again = true;
      while (again && guard++ < 8 && rack.length) {
        again = false;
        // a) Couper une suite pour y glisser une tuile : 3-4-5-6-7 + 5 → 3-4-5 et 5-6-7.
        outer: for (const id of rack) {
          if (isJ(id)) continue;
          const T = TILES[id];
          for (let k = 0; k < sets.length; k++) {
            const a = arrange(sets[k]);
            if (!a || a.kind !== 'run' || a.order.length < 5) continue;
            const pos = a.vals.indexOf(T.n);
            if (pos < 2 || pos > a.order.length - 3) continue;
            const left = a.order.slice(0, pos + 1), right = [id].concat(a.order.slice(pos + 1));
            if (arrange(left) && arrange(right)) {
              sets.splice(k, 1, arrange(left).order, arrange(right).order);
              takeFromRack([id]); again = true; break outer;
            }
          }
        }
        if (again) continue;
        // b) Libérer une tuile de la table (en la remplaçant par une du chevalet, ou en la prenant
        //    en bout de suite / dans une série de 4), puis la reposer avec des tuiles du chevalet.
        const freeable = [];
        sets.forEach((s, k) => {
          s.forEach((x, pos) => {
            const rest = s.filter(y => y !== x);
            if (rest.length >= 3 && arrange(rest)) freeable.push({ k, x, rest, swap: null });
            rack.forEach(r => { if (r === x || isJ(r)) return; const sw = s.map(y => y === x ? r : y); if (arrange(sw)) freeable.push({ k, x, rest: arrange(sw).order, swap: r }); });
          });
        });
        // Les jokers d'abord : les reprendre vaut le plus.
        freeable.sort((p, q) => (isJ(q.x) - isJ(p.x)) || ((q.swap == null) - (p.swap == null)));
        for (const f of freeable.slice(0, 40)) {
          const avail = rack.filter(id => id !== f.swap);
          const m = bestMelds(avail.concat([f.x]), { must: [f.x], limit: 1500 });
          const gain = m ? m.count - 1 + (f.swap != null ? 1 : 0) : 0;
          if (m && m.count >= 3 && gain >= 2) {
            sets[f.k] = f.rest;
            m.sets.forEach(s => sets.push(s));
            const fromRack = flat(m.sets).filter(id => id !== f.x).concat(f.swap != null ? [f.swap] : []);
            takeFromRack(fromRack); again = true; break;
          }
          // Une tuile échangée (souvent un joker) peut aussi compléter une autre combinaison.
          if (f.swap != null) {
            const j = sets.findIndex((s, kk) => kk !== f.k && extend(s, f.x));
            if (j >= 0) {
              const ns = extend(sets[j], f.x);
              sets[f.k] = f.rest; sets[j] = ns;
              takeFromRack([f.swap]); again = true; break;
            }
          }
        }
      }
    }
    if (!placed) return null;
    return sets;
  }

  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    if (st.phase !== 'play' || st.turn !== i) return null;
    const v = view(st, i);
    const level = opts.level == null ? 1 : opts.level;
    // Le plus faible oublie parfois de jouer.
    if (level === 0 && R() < 0.2) return { t: 'draw' };
    let sets = null;
    try { sets = botPlan(v, level); } catch (e) { sets = null; }
    if (sets && !checkPlay(st, i, sets).err) return { t: 'play', sets };
    // Plan refusé : on retente plus simplement, puis on pioche.
    if (level > 0) {
      try { sets = botPlan(v, 0); } catch (e) { sets = null; }
      if (sets && !checkPlay(st, i, sets).err) return { t: 'play', sets };
    }
    return { t: 'draw' };
  }
  // Joueur qui doit agir maintenant.
  const actor = st => st.phase !== 'play' ? -1 : st.turn;

  const api = { MAXP, HAND, INIT, JOKER_PTS, MAXN, COLORS, NAMES, TILES, tile, isJ, tileName, rackValue,
    arrange, validSet, checkPlay, newGame, apply, view, bestMelds, botAction, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.JadeEngine = api;
})(typeof window !== 'undefined' ? window : this);
