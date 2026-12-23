/* Azulejo : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.AzulejoEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   Course du patio, sur les règles classiques du parchís espagnol (un dé, 4 pions par joueur).
   - Le tour fait 68 cases, 17 par couleur, dans le sens inverse des aiguilles d'une montre.
     Chaque couleur sort sur sa case de départ, fait le tour, puis prend son couloir de 7 cases
     jusqu'à la fontaine, à atteindre au nombre exact.
   - Au tout premier lancer de chaque joueur, un pion sort quel que soit le dé.
   - Ensuite, un 5 oblige à sortir un pion de la maison s'il en reste et si la case de départ n'est pas
     occupée par deux de ses propres pions. Si elle est pleine avec au moins un pion adverse,
     le dernier adversaire arrivé est mangé.
   - 12 cases sont sûres : on n'y mange pas, et deux couleurs peuvent s'y côtoyer.
     Ailleurs, s'arrêter sur un pion adverse seul le renvoie à la maison.
   - Jamais plus de deux pions par case. Deux pions de même couleur font une barrière :
     personne ne la franchit, pas même leur propriétaire.
   - Manger compte 20, rentrer un pion à la fontaine compte 10 : on avance d'autant le pion de
     son choix. Si aucun ne peut, la prime est perdue.
   - Un 6 fait rejouer. Il vaut 7 quand on n'a plus de pion à la maison, et oblige à ouvrir
     une de ses barrières si c'est possible. Au troisième 6 de suite, le dernier pion déplacé
     retourne à la maison (sauf s'il est dans son couloir ou à la fontaine) et le tour passe.

   Position d'un pion (relative à sa couleur) : -1 maison, 0..63 tour (0 = case de départ,
   63 = entrée du couloir), 64..70 couloir, 71 fontaine. Case absolue : (17 * col + rel) % 68. */
(function (root) {
  'use strict';

  const MAXP = 4, PAWNS = 4, N = 68, SEG = 17, GATE = 63, HOME = 71, PEN = -1;
  const CAP_BONUS = 20, HOME_BONUS = 10;
  const GOALS = [4, 2, 1];
  const COLORS = [
    { id: 'citron', name: 'Citron' },
    { id: 'cobalt', name: 'Cobalt' },
    { id: 'grenade', name: 'Grenade' },
    { id: 'olive', name: 'Olive' }
  ];
  // Couleurs selon le nombre de joueurs (à deux, face à face).
  const COLS = { 1: [0], 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

  function rngDefault() { return Math.random(); }
  const absOf = (col, rel) => (SEG * col + rel) % N;
  const onTrack = rel => rel >= 0 && rel <= GATE;
  const isSafe = a => { const m = a % SEG; return m === 0 || m === 7 || m === 12; };

  function cleanOpts(o) {
    o = o || {};
    return { goal: GOALS.includes(o.goal) ? o.goal : 4, quick: o.quick === true };
  }

  /* ===== Occupation ===== */
  // Pions sur la case rel du joueur i (tour ou couloir), du plus ancien au dernier arrivé.
  function at(S, i, rel, skip) {
    const out = [];
    if (rel < 0 || rel >= HOME) return out;
    const track = onTrack(rel), a = track ? absOf(S.players[i].col, rel) : -1;
    S.players.forEach((p, j) => {
      if (!track && j !== i) return;
      p.pawns.forEach((r, k) => {
        if (skip === k && j === i) return;
        if (track ? onTrack(r) && absOf(p.col, r) === a : r === rel) out.push({ i: j, k, at: p.at[k] });
      });
    });
    return out.sort((x, y) => x.at - y.at);
  }
  const isWall = list => list.length >= 2 && list[0].i === list[1].i;
  // Le pion k du joueur i fait-il partie d'une barrière sur le tour ?
  function inWall(S, i, k) {
    const r = S.players[i].pawns[k];
    return onTrack(r) && S.players[i].pawns.some((x, j) => j !== k && x === r);
  }

  /* ===== Déplacements =====
     Avancer le pion k du joueur i de n cases, ou null si c'est impossible.
     Résultat : { k, from, to, path (cases visitées, la dernière incluse), cap ({i, k, pos} ou null) } */
  function stepOf(S, i, k, n) {
    const p = S.players[i], pos = p.pawns[k];
    if (pos === PEN || pos === HOME) return null;
    const to = pos + n;
    if (to > HOME) return null;
    const path = [];
    for (let r = pos + 1; r <= to; r++) {
      path.push(r);
      if (r < to && isWall(at(S, i, r, k))) return null;
    }
    let cap = null;
    if (to < HOME) {
      const o = at(S, i, to, k);
      if (o.length >= 2) return null;
      if (o.length === 1 && o[0].i !== i && !isSafe(absOf(p.col, to))) cap = { i: o[0].i, k: o[0].k, pos: S.players[o[0].i].pawns[o[0].k] };
    }
    return { k, from: pos, to, path, cap };
  }
  // Sortir un pion de la maison (sur un 5, ou au premier lancer du joueur).
  function exitOf(S, i) {
    const p = S.players[i], k = p.pawns.indexOf(PEN);
    if (k < 0) return null;
    const o = at(S, i, 0);
    let cap = null;
    if (o.length >= 2) {
      const foes = o.filter(x => x.i !== i);
      if (!foes.length) return null;
      const f = foes[foes.length - 1];
      cap = { i: f.i, k: f.k, pos: S.players[f.i].pawns[f.k] };
    }
    return { k, from: PEN, to: 0, path: [0], cap };
  }
  // Tous les coups permis du joueur dont c'est le tour, pour le dé ou la prime en cours.
  function moves(S) {
    if (S.phase !== 'play' || S.step !== 'move') return [];
    return movesFor(S, S.turn, S.count, S.why !== 'die' ? 0 : S.free ? 5 : S.die);
  }
  // n : nombre de cases à avancer ; d : face du dé (5 aussi quand la sortie est libre), ou 0 pour une prime.
  function movesFor(S, i, n, d) {
    if (d === 5) { const e = exitOf(S, i); if (e) return [e]; }
    const out = [];
    for (let k = 0; k < PAWNS; k++) { const m = stepOf(S, i, k, n); if (m) out.push(m); }
    if (d === 6) { const open = out.filter(m => inWall(S, i, m.k)); if (open.length) return open; }
    return out;
  }
  const homeCount = p => p.pawns.filter(r => r === HOME).length;
  // Avancement d'une couleur (pour classer les perdants) : chemin parcouru par ses pions.
  const progress = p => p.pawns.reduce((n, r) => n + (r === PEN ? 0 : r + 1), 0);

  /* ===== Événements et journal ===== */
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    st.ev.push(e);
    if (st.ev.length > 24) st.ev.splice(0, st.ev.length - 24);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }

  /* ===== Partie ===== */
  function newGame(players, opts, rng) {
    const R = rng || rngDefault, O = cleanOpts(opts);
    const ps = players.slice(0, MAXP);
    const cols = COLS[ps.length] || COLS[4];
    const st = {
      ver: 0, phase: 'play', opts: O, turn: 0, step: 'roll', die: 0, count: 0, why: 'die', queue: [], sixes: 0, lastK: -1, free: false,
      rolls: 0, clock: 1, mark: 0,
      players: ps.map((p, k) => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        col: cols[k], pawns: O.quick ? [0, PEN, PEN, PEN] : [PEN, PEN, PEN, PEN], at: [0, 0, 0, 0], rolled: false, caps: 0, lost: 0 })),
      winner: null, rank: null, last: null, ev: [], seq: 0, log: []
    };
    st.turn = Math.floor(R() * st.players.length) % st.players.length;
    log(st, 'Le patio s\'éveille : ' + st.players[st.turn].name + ' commence.');
    emit(st, { t: 'start', who: st.turn });
    return st;
  }

  function endTurn(st) {
    st.turn = (st.turn + 1) % st.players.length;
    st.step = 'roll'; st.sixes = 0; st.lastK = -1; st.queue = []; st.why = 'die';
  }
  // Après un déplacement (ou un dé injouable) : primes en attente, puis relance sur un 6, sinon au suivant.
  function advance(st) {
    const p = st.players[st.turn];
    while (st.queue.length) {
      const b = st.queue.shift();
      if (movesFor(st, st.turn, b.n, 0).length) {
        st.step = 'move'; st.count = b.n; st.why = b.why;
        emit(st, { t: 'bonus', who: st.turn, v: b.n, why: b.why });
        return;
      }
      emit(st, { t: 'lostbonus', who: st.turn, v: b.n });
      log(st, p.name + ' ne peut pas avancer de ' + b.n + ' : prime perdue.');
    }
    st.why = 'die';
    if (st.die === 6) { st.step = 'roll'; emit(st, { t: 'again', who: st.turn }); } else endTurn(st);
  }

  function finish(st, w) {
    st.phase = 'over'; st.winner = w; st.step = 'roll'; st.queue = [];
    st.rank = st.players.map((p, k) => k).sort((a, b) => (a === w ? -1 : b === w ? 1 : 0)
      || homeCount(st.players[b]) - homeCount(st.players[a]) || progress(st.players[b]) - progress(st.players[a]) || a - b);
    emit(st, { t: 'over', winner: w });
    log(st, st.players[w].name + ' remporte la course du patio !');
  }

  /* ===== Actions =====
     {t:'roll'} lancer le dé · {t:'move', k} jouer le pion k (0 à 3) avec le dé ou la prime en cours */
  function apply(st, i, a, rng) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La partie est finie.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t === 'roll') {
      if (st.step !== 'roll') return 'Le dé est déjà lancé : déplacez un pion.';
      const d = 1 + Math.floor((rng || rngDefault)() * 6);
      st.mark = st.seq;
      st.die = d; st.rolls++; st.why = 'die';
      // Premier lancer du joueur, tous ses pions à la maison : la sortie est libre.
      st.free = !p.rolled && p.pawns.every(r => r === PEN);
      p.rolled = true;
      st.sixes = d === 6 ? st.sixes + 1 : 0;
      st.count = d === 6 && !p.pawns.includes(PEN) ? 7 : d;
      if (st.sixes >= 3) {
        emit(st, { t: 'roll', who: i, d, v: st.count });
        const k = st.lastK, r = k < 0 ? PEN : p.pawns[k], back = onTrack(r);
        if (back) { p.pawns[k] = PEN; p.lost++; }
        emit(st, { t: 'three', who: i, k, from: r, back });
        log(st, p.name + ' fait un troisième 6 : ' + (back ? 'son dernier pion joué rentre à la maison.' : 'le tour passe.'));
        endTurn(st);
      } else {
        const ms = movesFor(st, i, st.count, st.free ? 5 : d);
        emit(st, { t: 'roll', who: i, d, v: st.count });
        if (ms.length) st.step = 'move';
        else {
          emit(st, { t: 'nomove', who: i, d });
          log(st, p.name + ' fait ' + d + ' : aucun pion ne peut bouger.');
          advance(st);
        }
      }
      st.ver++;
      return null;
    }
    if (a.t === 'move') {
      if (st.step !== 'move') return 'Lancez d\'abord le dé.';
      const m = moves(st).find(x => x.k === a.k);
      if (!m) {
        if (!Number.isInteger(a.k) || a.k < 0 || a.k >= PAWNS) return 'Pion inconnu.';
        if (st.why === 'die' && st.die === 5 && exitOf(st, i)) return 'Avec un 5, il faut sortir un pion de la maison.';
        if (st.why === 'die' && st.die === 6 && stepOf(st, i, a.k, st.count)) return 'Avec un 6, il faut ouvrir votre barrière.';
        return 'Ce pion ne peut pas avancer de ' + st.count + '.';
      }
      st.mark = st.seq;
      const why = st.why;
      if (m.cap) {
        const q = st.players[m.cap.i];
        q.pawns[m.cap.k] = PEN; q.lost++; p.caps++;
        st.queue.push({ n: CAP_BONUS, why: 'cap' });
      }
      p.pawns[m.k] = m.to; p.at[m.k] = st.clock++;
      st.lastK = m.k;
      const wall = onTrack(m.to) && inWall(st, i, m.k);
      emit(st, { t: 'move', who: i, k: m.k, from: m.from, to: m.to, path: m.path, cap: m.cap, why, wall });
      log(st, p.name + ' ' + (m.from === PEN ? 'sort un pion' : m.to === HOME ? 'mène un pion à la fontaine' : 'avance de ' + st.count)
        + (m.cap ? ' et mange un pion de ' + st.players[m.cap.i].name : '') + (wall ? ' et forme une barrière' : '') + '.');
      if (m.to === HOME) {
        const h = homeCount(p);
        emit(st, { t: 'home', who: i, k: m.k, h });
        if (h >= st.opts.goal) { finish(st, i); st.ver++; return null; }
        st.queue.push({ n: HOME_BONUS, why: 'home' });
      }
      advance(st);
      st.ver++;
      return null;
    }
    return 'Action inconnue.';
  }

  /* ===== Vue d'un joueur : rien n'est caché dans ce jeu ===== */
  function view(st, me) {
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, step: st.step, die: st.die, count: st.count, why: st.why, free: !!st.free, sixes: st.sixes, rolls: st.rolls,
      opts: Object.assign({}, st.opts), winner: st.winner, rank: st.rank ? st.rank.slice() : null,
      players: st.players.map(p => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, col: p.col, pawns: p.pawns.slice(), at: p.at.slice(), rolled: !!p.rolled, caps: p.caps, lost: p.lost })),
      last: st.last, ev: st.ev.slice(), log: st.log.slice(-8)
    };
  }

  /* ===== Rythme : durée des animations, commune à la page et au serveur (ms) ===== */
  const stepMs = e => e.from === PEN ? 300 : e.path.length > 9 ? 80 : 130;
  function evMs(e) {
    return e.t === 'roll' ? 700 : e.t === 'move' ? 200 + stepMs(e) * e.path.length + (e.cap ? 900 : 0)
      : ({ start: 700, nomove: 700, bonus: 800, lostbonus: 700, three: 1500, home: 900, again: 100 })[e.t] || 0;
  }
  // Attente avant le coup d'un bot : tout ce que la dernière action a montré, plus un temps de réflexion.
  const pace = st => 350 + st.ev.filter(e => e.n > st.mark).reduce((n, e) => n + evMs(e), 0);

  /* ===== Bots =====
     Trois niveaux (opts.level 0, 1, 2) : 0 joue souvent au hasard ; 1 mange, rentre et se met à
     l'abri ; 2 compte aussi les pions adverses à portée et garde ses barrières utiles. */
  // Menace sur un pion seul du joueur i posé en rel : adversaires qui peuvent s'y arrêter au prochain dé.
  function danger(S, i, rel) {
    if (!onTrack(rel)) return 0;
    const a = absOf(S.players[i].col, rel);
    if (isSafe(a)) return 0;
    let n = 0;
    S.players.forEach((q, j) => {
      if (j === i) return;
      const seven = !q.pawns.includes(PEN);
      q.pawns.forEach(r => {
        if (!onTrack(r)) return;
        const d = (a - absOf(q.col, r) + N) % N;
        if (r + d > GATE) return;
        if (d >= 1 && (seven ? d <= 7 && d !== 6 : d <= 6 && d !== 5)) n += 1;
        else if (d === CAP_BONUS || d === HOME_BONUS) n += 0.2;
      });
    });
    return n;
  }
  function evalMove(S, i, m, level) {
    const p = S.players[i];
    let v = (m.to - Math.max(0, m.from)) * 0.3;
    if (m.cap) v += 50 + m.cap.pos * 0.5;
    if (m.to === HOME) v += 40;
    if (m.from === PEN) v += 30;
    if (m.to > GATE && m.from <= GATE) v += 20;
    const mate = r => onTrack(r) && p.pawns.some((x, j) => j !== m.k && x === r);
    const safe = r => !onTrack(r) || isSafe(absOf(p.col, r)) || mate(r);
    if (onTrack(m.from) && !safe(m.from)) v += 8;
    if (safe(m.to)) v += 10;
    if (level >= 2) {
      if (!safe(m.from)) v += danger(S, i, m.from) * 14 * (1 + m.from / 40);
      if (!safe(m.to)) v -= danger(S, i, m.to) * 16 * (1 + m.to / 40);
      if (mate(m.from)) v -= danger(S, i, m.from) * 14 * (1 + m.from / 40);   // le pion laissé seul
      if (mate(m.to)) v += 6;
      if (m.from === 0 && mate(0) && p.pawns.includes(PEN)) v += 12;          // libérer la case de départ
    }
    return v;
  }
  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    if (st.phase !== 'play' || st.turn !== i) return null;
    if (st.step === 'roll') return { t: 'roll' };
    const level = opts.level == null ? 1 : opts.level;
    const ms = moves(st);
    if (!ms.length) return null;
    if (level === 0 && R() < 0.5) return { t: 'move', k: ms[Math.floor(R() * ms.length)].k };
    let best = ms[0], bv = -Infinity;
    ms.forEach(m => { const v = evalMove(st, i, m, level) + R() * (level === 0 ? 20 : 0.5); if (v > bv) { bv = v; best = m; } });
    return { t: 'move', k: best.k };
  }
  // Coup de secours (ne jamais bloquer une partie).
  function fallback(st) {
    if (st.step === 'roll') return { t: 'roll' };
    const m = moves(st)[0];
    return m ? { t: 'move', k: m.k } : null;
  }
  const actor = st => st.phase !== 'play' ? -1 : st.turn;

  const api = { MAXP, PAWNS, N, SEG, GATE, HOME, PEN, CAP_BONUS, HOME_BONUS, GOALS, COLORS, COLS,
    absOf, onTrack, isSafe, cleanOpts, at, isWall, inWall, stepOf, exitOf, moves, movesFor, homeCount, progress, danger,
    stepMs, evMs, pace, newGame, apply, view, botAction, fallback, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AzulejoEngine = api;
})(typeof window !== 'undefined' ? window : this);
