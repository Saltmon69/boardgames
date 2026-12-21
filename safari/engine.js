/* Safari : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.SafariEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   Course de la savane, sur les règles françaises classiques des petits chevaux.
   Quatre troupeaux (zèbres, gazelles, éléphants, girafes) de 4 animaux chacun font le tour
   du point d'eau, puis remontent leur sentier jusqu'à la source.
   - La piste fait 56 cases (14 par troupeau). Chaque troupeau part de sa case de départ et en
     fait le tour complet ; la case juste avant son départ est le pied de son sentier.
   - À son tour, on lance le dé et l'on déplace UN animal. Un 6 fait sortir un animal de l'enclos
     sur la case de départ, et fait rejouer.
   - Un animal qui s'arrête sur un animal adverse le renvoie à son enclos.
   - On ne peut ni dépasser un autre animal ni s'arrêter sur un animal de son troupeau
     (option « galop libre » : le dépassement est permis).
   - Il faut le nombre exact pour s'arrêter au pied du sentier ; sinon on y va et l'on recule
     de l'excédent. Puis on monte les 6 marches du sentier en faisant à chaque fois le chiffre
     de la marche suivante (1, puis 2… jusqu'à 6), et un 6 pour atteindre la source.
     Option « montée rapide » : on entre dans le sentier en continuant d'avancer, chiffre exact
     seulement pour la source.
   - Le premier troupeau qui rentre tous ses animaux (ou 1 ou 2 selon le réglage) gagne.

   Position d'un animal (relative à son troupeau) : -1 enclos, 0..55 piste (0 = case de départ,
   55 = pied du sentier), 56..61 marches 1 à 6, 62 source. Case de piste absolue : (14 * col + rel) % 56. */
(function (root) {
  'use strict';

  const MAXP = 4, PAWNS = 4, N = 56, SEG = 14, FOOT = 55, HOME = 62, PEN = -1;
  const GOALS = [4, 2, 1];
  const CLIMBS = ['classic', 'quick'];
  const HERDS = [
    { id: 'zebre', name: 'Zèbres', one: 'zèbre' },
    { id: 'gazelle', name: 'Gazelles', one: 'gazelle' },
    { id: 'elephant', name: 'Éléphants', one: 'éléphant' },
    { id: 'girafe', name: 'Girafes', one: 'girafe' }
  ];
  // Couleurs de départ selon le nombre de joueurs (à deux, face à face).
  const COLS = { 1: [0], 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

  function rngDefault() { return Math.random(); }
  const absOf = (col, rel) => (SEG * col + rel) % N;
  const onTrack = rel => rel >= 0 && rel <= FOOT;

  function cleanOpts(o) {
    o = o || {};
    return {
      goal: GOALS.includes(o.goal) ? o.goal : 4,
      climb: CLIMBS.includes(o.climb) ? o.climb : 'classic',
      pass: o.pass === true
    };
  }

  /* ===== Occupation ===== */
  // Qui est sur la case absolue a de la piste ? { i, k } ou null.
  function trackAt(S, a, skip) {
    for (let i = 0; i < S.players.length; i++) {
      const p = S.players[i];
      for (let k = 0; k < PAWNS; k++) {
        if (skip && skip.i === i && skip.k === k) continue;
        const r = p.pawns[k];
        if (onTrack(r) && absOf(p.col, r) === a) return { i, k };
      }
    }
    return null;
  }
  // Qui occupe la position rel du troupeau du joueur i (piste ou marches) ? La source ne compte pas.
  function occ(S, i, rel, skip) {
    if (onTrack(rel)) return trackAt(S, absOf(S.players[i].col, rel), skip);
    if (rel > FOOT && rel < HOME) {
      const p = S.players[i];
      for (let k = 0; k < PAWNS; k++) if (!(skip && skip.k === k) && p.pawns[k] === rel) return { i, k };
    }
    return null;
  }

  /* ===== Déplacements =====
     Le déplacement de l'animal k du joueur i avec le dé d, ou null s'il est impossible.
     Résultat : { k, from, to, path (positions visitées, la dernière incluse), cap ({i,k} pris ou null), bounce } */
  function moveOf(S, i, k, d) {
    const p = S.players[i], pos = p.pawns[k], O = S.opts || cleanOpts();
    const self = { i, k };
    let path = [], bounce = false;
    if (pos === HOME) return null;
    if (pos === PEN) {
      if (d !== 6) return null;
      path = [0];
    } else if (O.climb === 'classic' && pos >= FOOT) {
      // Sentier : chaque marche demande son chiffre ; la 6e marche et la source demandent un 6.
      const step = pos - FOOT;               // 0 au pied, 1 à 6 sur les marches
      if (d !== Math.min(6, step + 1)) return null;
      path = [pos + 1];
    } else {
      const r = pos + d;
      if (O.climb === 'classic' && r > FOOT) {
        const back = r - FOOT;
        for (let x = pos + 1; x <= FOOT; x++) path.push(x);
        for (let x = FOOT - 1; x >= FOOT - back; x--) path.push(x);
        bounce = true;
        if (FOOT - back === pos) return null;
      } else {
        if (r > HOME) return null;
        for (let x = pos + 1; x <= r; x++) path.push(x);
      }
    }
    const to = path[path.length - 1];
    if (!O.pass) for (let j = 0; j < path.length - 1; j++) if (occ(S, i, path[j], self)) return null;
    const o = to === HOME ? null : occ(S, i, to, self);
    if (o && o.i === i) return null;
    return { k, from: pos, to, path, cap: o, bounce };
  }
  function movesFor(S, i, d) {
    const out = [];
    if (!d) return out;
    for (let k = 0; k < PAWNS; k++) { const m = moveOf(S, i, k, d); if (m) out.push(m); }
    return out;
  }
  const homeCount = p => p.pawns.filter(r => r === HOME).length;
  // Avancement d'un troupeau (pour classer les perdants) : animaux rentrés, puis chemin parcouru.
  const progress = p => p.pawns.reduce((n, r) => n + (r === PEN ? 0 : r + 1), 0);

  /* ===== Événements et journal ===== */
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    (st.ev || (st.ev = [])).push(e);
    if (st.ev.length > 24) st.ev.splice(0, st.ev.length - 24);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }

  /* ===== Partie ===== */
  function newGame(players, opts, rng) {
    const R = rng || rngDefault;
    const ps = players.slice(0, MAXP);
    const cols = COLS[ps.length] || COLS[4];
    const st = {
      ver: 0, phase: 'play', opts: cleanOpts(opts), turn: 0, step: 'roll', die: 0, sixes: 0, rolls: 0,
      players: ps.map((p, k) => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        col: cols[k], pawns: [PEN, PEN, PEN, PEN], caps: 0, lost: 0 })),
      winner: null, rank: null, last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    st.turn = Math.floor(R() * st.players.length) % st.players.length;
    log(st, 'Les troupeaux s\'élancent : ' + st.players[st.turn].name + ' commence.');
    emit(st, { t: 'start', who: st.turn });
    return st;
  }

  function nextTurn(st, again) {
    if (again) { st.step = 'roll'; emit(st, { t: 'again', who: st.turn }); return; }
    st.turn = (st.turn + 1) % st.players.length;
    st.step = 'roll'; st.sixes = 0;
  }

  function finish(st, w) {
    st.phase = 'over'; st.winner = w; st.step = 'roll';
    st.rank = st.players.map((p, k) => k).sort((a, b) => (a === w ? -1 : b === w ? 1 : 0)
      || homeCount(st.players[b]) - homeCount(st.players[a]) || progress(st.players[b]) - progress(st.players[a]) || a - b);
    emit(st, { t: 'over', winner: w });
    log(st, st.players[w].name + ' remporte la course de la savane !');
  }

  /* ===== Actions =====
     {t:'roll'} lancer le dé · {t:'move', k} déplacer l'animal k (0 à 3) avec le dé lancé */
  function apply(st, i, a, rng) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La partie est finie.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    const herd = HERDS[p.col];
    if (a.t === 'roll') {
      if (st.step !== 'roll') return 'Le dé est déjà lancé : déplacez un animal.';
      const d = 1 + Math.floor((rng || rngDefault)() * 6);
      st.die = d; st.rolls++;
      if (d === 6) st.sixes++;
      const ms = movesFor(st, i, d);
      emit(st, { t: 'roll', who: i, d, can: ms.length });
      if (!ms.length) {
        emit(st, { t: 'nomove', who: i, d });
        log(st, p.name + ' fait ' + d + ' : aucun animal ne peut bouger.' + (d === 6 ? ' Il rejoue.' : ''));
        nextTurn(st, d === 6);
      } else st.step = 'move';
      st.ver++;
      return null;
    }
    if (a.t === 'move') {
      if (st.step !== 'move') return 'Lancez d\'abord le dé.';
      if (!Number.isInteger(a.k) || a.k < 0 || a.k >= PAWNS) return 'Animal inconnu.';
      const d = st.die, m = moveOf(st, i, a.k, d);
      if (!m) return 'Cet animal ne peut pas bouger de ' + d + '.';
      if (m.cap) {
        const q = st.players[m.cap.i];
        q.pawns[m.cap.k] = PEN; q.lost++; p.caps++;
      }
      p.pawns[a.k] = m.to;
      emit(st, { t: 'move', who: i, k: a.k, from: m.from, to: m.to, path: m.path, cap: m.cap, bounce: m.bounce, d });
      const where = m.from === PEN ? 'sort un ' + herd.one + ' de l\'enclos' : m.to === HOME ? 'mène un ' + herd.one + ' à la source'
        : m.to > FOOT ? 'monte une marche du sentier' : m.to === FOOT ? 'arrive au pied du sentier' : 'avance de ' + d;
      log(st, p.name + ' ' + where + (m.cap ? ' et renvoie un animal de ' + st.players[m.cap.i].name + ' à l\'enclos' : '') + (m.bounce ? ' (recul de l\'excédent)' : '') + '.');
      if (m.to === HOME) {
        const h = homeCount(p);
        emit(st, { t: 'home', who: i, k: a.k, h });
        if (h >= st.opts.goal) { finish(st, i); st.ver++; return null; }
      }
      nextTurn(st, d === 6);
      st.ver++;
      return null;
    }
    return 'Action inconnue.';
  }

  /* ===== Vue d'un joueur : rien n'est caché dans ce jeu ===== */
  function view(st, me) {
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, step: st.step, die: st.die, sixes: st.sixes, rolls: st.rolls,
      opts: Object.assign({}, st.opts), winner: st.winner, rank: st.rank ? st.rank.slice() : null,
      players: st.players.map(p => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, col: p.col, pawns: p.pawns.slice(), caps: p.caps, lost: p.lost })),
      last: st.last, ev: (st.ev || []).slice(), log: st.log.slice(-8)
    };
  }

  /* ===== Bots =====
     Ils ne voient que leur vue. Trois niveaux (opts.level 0, 1, 2) :
     0 joue souvent au hasard ; 1 préfère prendre, rentrer, sortir et avancer ;
     2 évite aussi de s'arrêter à portée d'un adversaire et met à l'abri ses animaux menacés. */
  // Nombre d'adversaires qui pourraient s'arrêter sur la case absolue a au prochain lancer.
  function danger(S, i, a) {
    let n = 0;
    S.players.forEach((q, j) => {
      if (j === i) return;
      q.pawns.forEach(r => {
        if (!onTrack(r) || r === FOOT) return;
        const dist = (a - absOf(q.col, r) + N) % N;
        if (dist >= 1 && dist <= 6 && r + dist <= FOOT) n++;
      });
      if (absOf(q.col, 0) === a && q.pawns.includes(PEN)) n++;
    });
    return n;
  }
  function evalMove(S, i, m, level) {
    const p = S.players[i];
    let v = 0;
    if (m.cap) v += 40 + Math.max(0, S.players[m.cap.i].pawns[m.cap.k]) * 0.4;
    if (m.to === HOME) v += 45;
    if (m.from === PEN) v += 28;
    if (m.to > FOOT && m.from <= FOOT) v += 22;
    if (m.from >= FOOT && m.to > m.from) v += 18;
    if (m.to === FOOT) v += 12;
    v += (m.to - Math.max(0, m.from)) * 0.4;
    if (level >= 2) {
      const at = r => onTrack(r) ? danger(S, i, absOf(p.col, r)) : 0;
      if (onTrack(m.from)) v += at(m.from) * 14 * (1 + m.from / 60);
      if (onTrack(m.to)) v -= at(m.to) * 16 * (1 + m.to / 60);
      // Libérer sa case de départ quand il reste des animaux à sortir.
      if (m.from === 0 && p.pawns.includes(PEN)) v += 6;
    }
    return v;
  }
  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    if (st.phase !== 'play' || st.turn !== i) return null;
    if (st.step === 'roll') return { t: 'roll' };
    const level = opts.level == null ? 1 : opts.level;
    const ms = movesFor(st, i, st.die);
    if (!ms.length) return null;
    if (level === 0 && R() < 0.5) return { t: 'move', k: ms[Math.floor(R() * ms.length)].k };
    let best = ms[0], bv = -Infinity;
    ms.forEach(m => { const v = evalMove(st, i, m, level) + R() * (level === 0 ? 20 : 0.5); if (v > bv) { bv = v; best = m; } });
    return { t: 'move', k: best.k };
  }
  // Coup de secours (ne jamais bloquer une partie).
  function fallback(st, i) {
    if (st.step === 'roll') return { t: 'roll' };
    const m = movesFor(st, i, st.die)[0];
    return m ? { t: 'move', k: m.k } : null;
  }
  const actor = st => st.phase !== 'play' ? -1 : st.turn;

  const api = { MAXP, PAWNS, N, SEG, FOOT, HOME, PEN, GOALS, CLIMBS, HERDS, COLS,
    absOf, onTrack, cleanOpts, trackAt, occ, moveOf, movesFor, homeCount, progress, danger,
    newGame, apply, view, botAction, fallback, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SafariEngine = api;
})(typeof window !== 'undefined' ? window : this);
