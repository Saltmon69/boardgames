/* Groupe B : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.GroupeBEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   Course de cartes de 2 à 4 pilotes, thème rallye des années 80.
   - 106 cartes : 46 cartes d'étape (25, 50, 75, 100 et 200 km), 18 coups durs, 38 parades
     et 4 atouts.
   - Chacun a 6 cartes. À son tour, on pioche une carte puis on en joue une, ou on en défausse une.
   - Pour avancer, il faut être « en course » : un Départ (feu vert) visible sur sa pile de course.
   - Coups durs, posés sur un adversaire en course : Sortie de route, Panne sèche, Crevaison,
     Drapeau rouge. Il faut alors la parade (Mécanos, Jerrican, Roue de secours, Départ),
     puis reposer un Départ pour repartir. Le Brouillard (sur la pile de vitesse) limite les
     étapes à 50 km jusqu'à l'Éclaircie ; il se pose même sur un pilote à l'arrêt.
   - Atouts : Pilote de légende (jamais de sortie de route), Réservoir d'endurance (jamais
     de panne sèche), Pneus renforcés (jamais de crevaison), Copilote hors pair (jamais de
     drapeau rouge ni de brouillard, et plus besoin de Départ pour repartir). Un atout s'abat
     à tout moment de son tour : il annule le coup dur en cours et fait rejouer (on repioche).
   - Coup fourré : quand un adversaire vous pose le coup dur dont vous tenez l'atout, vous
     pouvez l'abattre aussitôt : le coup dur part à la défausse, vous piochez, et c'est à vous
     de jouer (les pilotes entre l'attaquant et vous passent leur tour).
   - Au plus deux étapes de 200 km par manche, et l'arrivée se fait à 1000 km pile.
   - La manche s'arrête dès qu'un pilote atteint 1000 km, ou quand la pioche est vide et que
     toutes les mains sont jouées.
   - Points de la manche : 1 par km, 100 par atout, 300 en plus pour les quatre atouts,
     300 par coup fourré ; pour celui qui arrive : 400, plus 300 s'il arrive après la fin de la
     pioche, 300 sans aucune étape de 200 km, 500 si aucun autre n'a parcouru un seul km (capot).
   - La partie se joue en plusieurs manches jusqu'à l'objectif (5000 points par défaut).

   Cartes : identifiants 0..105, CARDS[id].k donne la sorte (voir KINDS).
   Le texte affiché est dans NAMES : les règles ne manipulent que des identifiants. */
(function (root) {
  'use strict';

  const MAXP = 4, HAND = 6, GOAL = 1000, MAX200 = 2;
  const TARGETS = [0, 2500, 5000];   // 0 : une seule manche
  const PTS = { km: 1, safe: 100, all4: 300, cf: 300, trip: 400, late: 300, safeTrip: 300, capot: 500 };

  /* ===== Les sortes de cartes =====
     type : dist (étape), haz (coup dur), rem (parade), safe (atout).
     Coups durs : pile 'battle' (pile de course) ou 'speed' (pile de vitesse). */
  const KINDS = {
    d25:  { type: 'dist', km: 25,  n: 10 },
    d50:  { type: 'dist', km: 50,  n: 10 },
    d75:  { type: 'dist', km: 75,  n: 10 },
    d100: { type: 'dist', km: 100, n: 12 },
    d200: { type: 'dist', km: 200, n: 4 },
    acc:  { type: 'haz', pile: 'battle', rem: 'rep',   safe: 'ace',   n: 3 },
    gas:  { type: 'haz', pile: 'battle', rem: 'fuel',  safe: 'tank',  n: 3 },
    flat: { type: 'haz', pile: 'battle', rem: 'spare', safe: 'proof', n: 3 },
    stop: { type: 'haz', pile: 'battle', rem: 'go',    safe: 'prio',  n: 5 },
    fog:  { type: 'haz', pile: 'speed',  rem: 'clear', safe: 'prio',  n: 4 },
    rep:   { type: 'rem', pile: 'battle', n: 6 },
    fuel:  { type: 'rem', pile: 'battle', n: 6 },
    spare: { type: 'rem', pile: 'battle', n: 6 },
    go:    { type: 'rem', pile: 'battle', n: 14 },
    clear: { type: 'rem', pile: 'speed',  n: 6 },
    ace:   { type: 'safe', n: 1 },
    tank:  { type: 'safe', n: 1 },
    proof: { type: 'safe', n: 1 },
    prio:  { type: 'safe', n: 1 }
  };
  const HAZ = ['acc', 'gas', 'flat', 'stop', 'fog'];
  const SAFES = ['ace', 'tank', 'proof', 'prio'];
  // Coups durs dont chaque atout protège.
  const GUARDS = { ace: ['acc'], tank: ['gas'], proof: ['flat'], prio: ['stop', 'fog'] };
  const NAMES = {
    game: 'Groupe B',
    kinds: {
      d25: '25 km', d50: '50 km', d75: '75 km', d100: '100 km', d200: '200 km',
      acc: 'Sortie de route', gas: 'Panne sèche', flat: 'Crevaison', stop: 'Drapeau rouge', fog: 'Brouillard',
      rep: 'Mécanos', fuel: 'Jerrican', spare: 'Roue de secours', go: 'Départ', clear: 'Éclaircie',
      ace: 'Pilote de légende', tank: 'Réservoir d’endurance', proof: 'Pneus renforcés', prio: 'Copilote hors pair'
    }
  };

  const CARDS = [];
  Object.keys(KINDS).forEach(k => { for (let i = 0; i < KINDS[k].n; i++) CARDS.push({ id: CARDS.length, k }); });
  const NC = CARDS.length;
  const kind = id => CARDS[id].k;
  const info = id => KINDS[CARDS[id].k];
  const cardName = id => NAMES.kinds[kind(id)];

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ===== Lecture de l'état d'un pilote (marche aussi sur une vue) ===== */
  const top = pile => pile.length ? pile[pile.length - 1] : null;
  const has = (p, s) => p.safe.some(x => kind(x.id) === s);
  const isHaz = id => id != null && info(id).type === 'haz';
  // Coup dur en cours sur la pile de course (ou null).
  const hazard = p => { const t = top(p.battle); return isHaz(t) ? t : null; };
  const fogged = p => !has(p, 'prio') && top(p.speed) != null && kind(top(p.speed)) === 'fog';
  // En course : Départ visible, ou Copilote hors pair et pas de coup dur.
  function rolling(p) {
    const t = top(p.battle);
    if (isHaz(t)) return false;
    if (t != null && kind(t) === 'go') return true;
    return has(p, 'prio');
  }
  // Peut-on poser un coup dur de cette sorte sur ce pilote ?
  function attackable(p, k) {
    if (SAFES.some(s => GUARDS[s].includes(k) && has(p, s))) return false;
    if (k === 'fog') return !fogged(p) && !(top(p.speed) != null && kind(top(p.speed)) === 'fog');
    // Les autres coups durs : sur un pilote déjà parti (pile de course non vide ou copilote), sans coup dur en cours.
    if (hazard(p) != null) return false;
    return p.battle.length > 0 || has(p, 'prio');
  }

  /* Le coup est-il permis ? Renvoie null, ou le texte de l'erreur.
     target : place du pilote visé (coups durs seulement). */
  function check(st, i, card, target) {
    const p = st.players[i];
    if (!Number.isInteger(card) || !p.hand.includes(card)) return 'Cette carte n\'est pas dans votre main.';
    const k = kind(card), K = KINDS[k];
    if (K.type === 'safe') return null;
    if (K.type === 'dist') {
      if (!rolling(p)) return hazard(p) != null ? 'Réparez d\'abord : ' + cardName(hazard(p)) + '.' : 'Il vous faut un ' + NAMES.kinds.go + ' pour avancer.';
      if (fogged(p) && K.km > 50) return 'Dans le ' + NAMES.kinds.fog.toLowerCase() + ', pas plus de 50 km par carte.';
      if (K.km === 200 && p.n200 >= MAX200) return 'Pas plus de deux étapes de 200 km par manche.';
      if (p.km + K.km > GOAL) return 'L\'arrivée se fait à ' + GOAL + ' km pile (il vous reste ' + (GOAL - p.km) + ' km).';
      return null;
    }
    if (K.type === 'rem') {
      if (k === 'clear') return fogged(p) ? null : 'Pas de ' + NAMES.kinds.fog.toLowerCase() + ' à dissiper.';
      const h = hazard(p);
      if (k === 'go') {
        if (has(p, 'prio')) return 'Avec votre ' + NAMES.kinds.prio + ', plus besoin de ' + NAMES.kinds.go + '.';
        if (h != null) return kind(h) === 'stop' ? null : 'Réparez d\'abord : ' + cardName(h) + '.';
        if (rolling(p)) return 'Vous êtes déjà en course.';
        return null;
      }
      if (h == null || KINDS[kind(h)].rem !== k) return 'Cette parade ne sert à rien pour l\'instant.';
      return null;
    }
    // Coup dur
    if (!Number.isInteger(target) || !st.players[target] || target === i) return 'Choisissez un adversaire.';
    const t = st.players[target];
    if (!attackable(t, k)) {
      if (SAFES.some(s => GUARDS[s].includes(k) && has(t, s))) return t.name + ' est protégé par son atout.';
      if (k === 'fog') return t.name + ' est déjà dans le ' + NAMES.kinds.fog.toLowerCase() + '.';
      if (hazard(t) != null) return t.name + ' est déjà arrêté.';
      return t.name + ' n\'est pas encore parti.';
    }
    return null;
  }
  // Tous les coups permis (pour les bots et l'interface).
  function moves(st, i) {
    const p = st.players[i], out = [];
    const seen = new Set();
    p.hand.forEach(c => {
      const k = kind(c);
      if (seen.has(k)) return;
      seen.add(k);
      if (KINDS[k].type === 'haz') st.players.forEach((_, t) => { if (t !== i && !check(st, i, c, t)) out.push({ t: 'play', card: c, target: t }); });
      else if (!check(st, i, c)) out.push({ t: 'play', card: c });
    });
    return out;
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
    const st = {
      ver: 0, phase: 'play', round: 0, target: TARGETS.includes(opts.target) ? opts.target : 5000,
      turn: 0, turns: 0, first: Math.floor(R() * ps.length),
      players: ps.map(p => ({ name: String(p.name || 'Pilote').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        total: 0, hand: [], battle: [], speed: [], dist: [], safe: [], km: 0, n200: 0 })),
      deck: [], discard: [], pend: null, res: null, winner: null, finisher: null,
      last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    newRound(st, R);
    return st;
  }

  function newRound(st, rng) {
    st.round++;
    st.deck = shuffle(CARDS.map(c => c.id), rng);
    st.discard = []; st.pend = null; st.res = null; st.finisher = null;
    st.players.forEach(p => { p.hand = []; p.battle = []; p.speed = []; p.dist = []; p.safe = []; p.km = 0; p.n200 = 0; });
    for (let k = 0; k < HAND; k++) st.players.forEach(p => p.hand.push(st.deck.pop()));
    st.phase = 'play';
    emit(st, { t: 'round', round: st.round });
    const w = (st.first + st.round - 1) % st.players.length;
    log(st, 'Manche ' + st.round + ' : ' + st.players[w].name + ' prend le départ.');
    startTurn(st, w);
  }

  function draw(st, i) {
    if (!st.deck.length) return null;
    const c = st.deck.pop();
    st.players[i].hand.push(c);
    return c;
  }
  // Début du tour du pilote i : il pioche. Sans carte (pioche vide), il passe ; mains toutes vides : fin de manche.
  function startTurn(st, i) {
    for (let guard = 0; guard <= st.players.length; guard++) {
      if (st.players.every(p => !p.hand.length) && !st.deck.length) return endRound(st);
      st.turn = i;
      st.turns++;
      const c = draw(st, i);
      if (st.players[i].hand.length) { emit(st, { t: 'turn', who: i, card: c, d: c != null }); return; }
      i = (i + 1) % st.players.length;
    }
    endRound(st);
  }
  const nextTurn = (st, from) => startTurn(st, ((from == null ? st.turn : from) + 1) % st.players.length);

  // Un atout posé : il annule le coup dur qu'il couvre (on retrouve la carte d'en dessous).
  function laySafe(st, p, card, cf) {
    p.hand.splice(p.hand.indexOf(card), 1);
    p.safe.push({ id: card, cf: !!cf });
    const g = GUARDS[kind(card)];
    const h = hazard(p);
    if (h != null && g.includes(kind(h))) st.discard.push(p.battle.pop());
    if (g.includes('fog') && top(p.speed) != null && kind(top(p.speed)) === 'fog') st.discard.push(p.speed.pop());
  }

  function score(st) {
    const f = st.finisher;
    const late = f != null && st.lateFinish;
    const lines = st.players.map((p, k) => {
      const L = [];
      if (p.km) L.push(['km', p.km * PTS.km]);
      const ns = p.safe.length, ncf = p.safe.filter(x => x.cf).length;
      if (ns) L.push(['safe', ns * PTS.safe, ns]);
      if (ns === 4) L.push(['all4', PTS.all4]);
      if (ncf) L.push(['cf', ncf * PTS.cf, ncf]);
      if (k === f) {
        L.push(['trip', PTS.trip]);
        if (late) L.push(['late', PTS.late]);
        if (!p.n200) L.push(['safeTrip', PTS.safeTrip]);
        if (st.players.every((o, j) => j === k || !o.km)) L.push(['capot', PTS.capot]);
      }
      return L;
    });
    return lines.map(L => ({ lines: L, pts: L.reduce((s, l) => s + l[1], 0) }));
  }

  function endRound(st) {
    st.pend = null;
    const sc = score(st);
    st.players.forEach((p, k) => { p.total += sc[k].pts; });
    st.res = sc.map((s, k) => ({ lines: s.lines, pts: s.pts, km: st.players[k].km, total: st.players[k].total }));
    const best = Math.max(...st.players.map(p => p.total));
    const done = !st.target || best >= st.target;
    if (st.finisher != null) log(st, st.players[st.finisher].name + ' franchit l\'arrivée !');
    else log(st, 'Plus de cartes : la manche s\'arrête.');
    if (done) {
      // Vainqueur : le plus haut total, puis le plus de km dans la dernière manche.
      let w = 0;
      st.players.forEach((p, k) => { const o = st.players[w]; if (p.total > o.total || (p.total === o.total && p.km > o.km)) w = k; });
      st.winner = w; st.phase = 'over';
      emit(st, { t: 'over', winner: w, finisher: st.finisher });
      log(st, st.players[w].name + ' remporte le rallye avec ' + st.players[w].total + ' points.');
    } else {
      st.phase = 'roundEnd';
      emit(st, { t: 'roundEnd', finisher: st.finisher });
    }
  }

  /* ===== Actions =====
     {t:'play', card, target}  jouer une carte (target : adversaire visé par un coup dur)
     {t:'discard', card}       défausser une carte
     {t:'cf', yes}             coup fourré : abattre (yes:true) ou non l'atout qui contre le coup dur reçu
     {t:'next'}                manche suivante */
  function apply(st, i, a) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Pilote inconnu.';
    if (a.t === 'next') {
      if (st.phase !== 'roundEnd') return 'La manche n\'est pas finie.';
      newRound(st);
      st.ver++;
      return null;
    }
    if (st.phase !== 'play') return 'La manche est finie.';
    if (st.pend) {
      if (a.t !== 'cf' || st.pend.who !== i) return 'Attendez la réponse de ' + st.players[st.pend.who].name + '.';
      const P = st.pend;
      st.pend = null;
      if (a.yes) {
        // Le coup dur part à la défausse, l'atout est posé de travers, on pioche et on joue.
        const pile = KINDS[kind(P.card)].pile;
        const idx = p[pile].lastIndexOf(P.card);
        if (idx >= 0) st.discard.push(p[pile].splice(idx, 1)[0]);
        laySafe(st, p, P.safe, true);
        const c = draw(st, i);
        emit(st, { t: 'cf', who: i, by: P.by, card: P.card, safe: P.safe, drew: c });
        log(st, p.name + ' réussit un coup fourré : ' + cardName(P.safe) + ' !');
        startTurn(st, i);
      } else {
        emit(st, { t: 'nocf', who: i });
        nextTurn(st, P.by);
      }
      st.ver++;
      return null;
    }
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t === 'discard') {
      if (!Number.isInteger(a.card) || !p.hand.includes(a.card)) return 'Cette carte n\'est pas dans votre main.';
      p.hand.splice(p.hand.indexOf(a.card), 1);
      st.discard.push(a.card);
      emit(st, { t: 'discard', who: i, card: a.card });
      log(st, p.name + ' défausse ' + cardName(a.card) + '.');
      nextTurn(st);
      st.ver++;
      return null;
    }
    if (a.t !== 'play') return 'Action inconnue.';
    const err = check(st, i, a.card, a.target);
    if (err) return err;
    const c = a.card, k = kind(c), K = KINDS[k];
    if (K.type === 'safe') {
      laySafe(st, p, c, false);
      emit(st, { t: 'safe', who: i, card: c });
      log(st, p.name + ' abat un atout : ' + cardName(c) + '. Il rejoue.');
      startTurn(st, i);   // il repioche et rejoue
      st.ver++;
      return null;
    }
    p.hand.splice(p.hand.indexOf(c), 1);
    if (K.type === 'dist') {
      p.dist.push(c); p.km += K.km;
      if (K.km === 200) p.n200++;
      emit(st, { t: 'dist', who: i, card: c, km: p.km });
      log(st, p.name + ' avance de ' + K.km + ' km (' + p.km + ').');
      if (p.km === GOAL) { st.finisher = i; st.lateFinish = !st.deck.length; endRound(st); }
      else nextTurn(st);
      st.ver++;
      return null;
    }
    if (K.type === 'rem') {
      if (k === 'clear') p.speed.push(c); else p.battle.push(c);
      emit(st, { t: 'rem', who: i, card: c });
      log(st, p.name + ' joue ' + cardName(c) + '.');
      nextTurn(st);
      st.ver++;
      return null;
    }
    // Coup dur sur un adversaire.
    const t = st.players[a.target];
    t[K.pile].push(c);
    emit(st, { t: 'haz', who: i, target: a.target, card: c });
    log(st, p.name + ' inflige ' + cardName(c) + ' à ' + t.name + '.');
    const counter = t.hand.find(x => kind(x) === K.safe);
    if (counter != null) {
      st.pend = { who: a.target, by: i, card: c, safe: counter };
      emit(st, { t: 'ask', who: a.target, by: i });
    } else nextTurn(st);
    st.ver++;
    return null;
  }

  /* ===== Vue d'un joueur : sa main ; celles des autres restent cachées ===== */
  function view(st, me) {
    const P = st.pend;
    const hideDraw = e => (e.t === 'turn' || e.t === 'cf') && e.who !== me ? Object.assign({}, e, { card: e.t === 'cf' ? e.card : null, drew: null }) : e;
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, turns: st.turns, round: st.round, target: st.target,
      winner: st.winner, finisher: st.finisher, deck: st.deck.length, discard: st.discard.length ? top(st.discard) : null,
      pend: P ? (P.who === me ? { who: P.who, by: P.by, card: P.card, safe: P.safe } : { who: P.who, by: P.by, card: P.card }) : null,
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, total: p.total,
        handN: p.hand.length, hand: k === me ? p.hand.slice() : null,
        battle: p.battle.slice(-3), speed: p.speed.slice(-2), safe: p.safe.map(x => ({ id: x.id, cf: x.cf })),
        dist: p.dist.slice(), km: p.km, n200: p.n200 })),
      res: st.res ? JSON.parse(JSON.stringify(st.res)) : null,
      last: st.last ? hideDraw(st.last) : null,
      ev: (st.ev || []).map(hideDraw),
      log: st.log.slice(-8)
    };
  }

  /* ===== Bots =====
     Ils ne voient que leur propre vue. Trois niveaux (opts.level 0, 1, 2) :
     0 : joue un coup permis au hasard (en préférant avancer), oublie parfois le coup fourré ;
     1 : se répare, avance le plus loin possible, attaque celui qui mène, défausse ce qui ne sert à rien ;
     2 : garde en plus ses atouts pour un coup fourré tant que la pioche est bien garnie,
         vise l'arrivée pile, garde des parades pour les coups durs encore en jeu. */
  function keepValue(v, c, lvl) {
    const me = v.players[v.me], k = kind(c), K = KINDS[k];
    const hand = me.hand;
    const same = hand.filter(x => kind(x) === k).length;
    if (K.type === 'safe') return 1000;
    if (K.type === 'dist') {
      if (me.km + K.km > GOAL) return 0;
      if (K.km === 200 && me.n200 >= MAX200) return 0;
      return 20 + K.km / 4 - (same > 2 ? 6 : 0);
    }
    if (K.type === 'rem') {
      if (k === 'go') return has(me, 'prio') ? 0 : same > 2 ? 18 : 55;
      if (k === 'clear') return has(me, 'prio') ? 0 : same > 1 ? 8 : 30;
      const hz = Object.keys(KINDS).find(h => KINDS[h].rem === k);
      if (has(me, KINDS[hz].safe)) return 0;
      // Niveau 2 : moins utile si les coups durs de cette sorte sont déjà presque tous sortis.
      let val = same > 1 ? 12 : 45;
      if (lvl >= 2) {
        const out = v.players.reduce((s, p) => s + p.battle.filter(x => kind(x) === hz).length, 0) + (v.discard != null && kind(v.discard) === hz ? 1 : 0);
        if (out >= KINDS[hz].n) val = 5;
      }
      return val;
    }
    // Coup dur : utile s'il reste quelqu'un à qui le poser un jour.
    const targets = v.players.filter((p, j) => j !== v.me && !SAFES.some(s => GUARDS[s].includes(k) && has(p, s))).length;
    return targets ? 40 + (k === 'stop' ? 0 : 6) : 2;
  }

  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const lvl = opts.level == null ? 1 : opts.level;
    if (st.phase !== 'play') return null;
    if (st.pend) {
      if (st.pend.who !== i) return null;
      return { t: 'cf', yes: lvl === 0 ? R() < 0.7 : true };
    }
    if (st.turn !== i) return null;
    const v = view(st, i), me = v.players[i];
    const ms = moves(st, i);
    const discardWorst = () => {
      let best = null, bv = Infinity;
      me.hand.forEach(c => { const val = keepValue(v, c, lvl) + R() * 0.5; if (val < bv) { bv = val; best = c; } });
      return { t: 'discard', card: best };
    };
    if (!ms.length) return discardWorst();
    if (lvl === 0) {
      const dist = ms.filter(m => info(m.card).type === 'dist');
      if (dist.length && R() < 0.6) return dist[Math.floor(R() * dist.length)];
      return ms[Math.floor(R() * ms.length)];
    }
    const others = v.players.map((p, j) => j).filter(j => j !== i);
    const leadKm = Math.max(...others.map(j => v.players[j].km));
    const left = GOAL - me.km;
    let best = null, bs = -Infinity;
    ms.forEach(m => {
      const k = kind(m.card), K = KINDS[k];
      let s = 0;
      if (K.type === 'safe') {
        const h = hazard(me);
        const fixes = (h != null && GUARDS[k].includes(kind(h))) || (k === 'prio' && (fogged(me) || !rolling(me)));
        if (fixes) s = 1000;
        else if (lvl >= 2 && v.deck > 12) s = -1;          // gardé pour un coup fourré
        else s = 650;                                       // on rejoue tout de suite
      } else if (K.type === 'rem') {
        s = k === 'clear' ? (me.hand.some(c => info(c).type === 'dist' && info(c).km > 50 && info(c).km <= left) ? 880 : 300) : 950;
      } else if (K.type === 'dist') {
        s = 500 + K.km;
        if (K.km === left) s += 600;                        // l'arrivée
        if (lvl >= 2 && K.km === 200 && me.km === 0 && v.deck > 60) s -= 40;
        // Niveau 2 : éviter de laisser un reste impossible à combler (ex. 25 km sans carte de 25).
        if (lvl >= 2 && K.km !== left) {
          const rest = left - K.km;
          if (rest < 25) s -= 300;
        }
      } else {
        const t = v.players[m.target];
        s = 430 + t.km * 0.45 + (t.km >= me.km ? 160 : 0) + (t.km === leadKm ? 80 : 0) + (GOAL - t.km <= 200 ? 250 : 0);
        if (k === 'fog') s -= 60 + (GOAL - t.km <= 100 ? 120 : 0);   // peu gênant tout près de l'arrivée
      }
      s += R() * 8;
      if (s > bs) { bs = s; best = m; }
    });
    if (bs < 0) return discardWorst();
    return best;
  }
  // Coup de secours si le coup d'un bot est refusé.
  function fallback(st, i) {
    if (st.phase === 'roundEnd') return null;
    if (st.pend && st.pend.who === i) return { t: 'cf', yes: false };
    const p = st.players[i];
    return p.hand.length ? { t: 'discard', card: p.hand[0] } : null;
  }
  // Joueur qui doit agir maintenant.
  const actor = st => st.phase !== 'play' ? -1 : st.pend ? st.pend.who : st.turn;

  const api = { MAXP, HAND, GOAL, MAX200, TARGETS, PTS, KINDS, HAZ, SAFES, GUARDS, NAMES, CARDS, kind, info, cardName,
    top, has, hazard, fogged, rolling, attackable, check, moves, newGame, apply, view, botAction, fallback, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GroupeBEngine = api;
})(typeof window !== 'undefined' ? window : this);
