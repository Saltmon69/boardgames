/* Arcanes : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.ArcanesEngine) comme dans Node (require). Aucune dépendance : il pourra tourner
   tel quel sur un serveur de jeu.

   Jeu de patience à deux : la Crapette française, sous le thème d'un duel de mages.
   Les règles ci-dessous gardent les mots du jeu classique ; NAMES donne ceux du thème.
   Chaque joueur a son propre paquet de 52 cartes :
   - sa crapette : 13 cartes, seule celle du dessus est visible et jouable ;
   - 4 cartes posées face visible au tableau (8 piles en tout, communes aux deux joueurs) ;
   - sa pioche : les 35 autres cartes, face cachée ; sa défausse se forme à côté.
   But : se débarrasser le premier de sa crapette, de sa pioche et de sa défausse.

   Où va une carte :
   - fondations (8 piles au centre) : par couleur, de l'As au Roi ;
   - tableau : en descendant, rouge sur noir ou noir sur rouge ; une pile vide prend n'importe quelle carte ;
   - chez l'adversaire (« charger ») : sur sa crapette ou sa défausse, même couleur, une de plus ou une de moins.
   On ne joue que la carte du dessus d'une pile, une carte à la fois. On ne joue jamais de sa propre défausse.
   Aux fondations seulement, on peut aussi monter la carte visible de la crapette ou de la défausse adverses.

   Début : la plus forte carte de crapette commence (à égalité, la plus forte carte posée au tableau).
   Le tour : on commence en retournant la carte du dessus de son talon (pioche), elle est « en main » ;
   on joue tant qu'on veut, et quand on a placé la carte en main on retourne la suivante.
   Le tour s'arrête quand on pose la carte en main sur sa défausse.
   Talon vide : on retourne sa défausse pour en refaire un.

   Les priorités (règle la plus stricte de la Crapette française, sinon c'est une faute) :
   - une de ses cartes visibles qui peut monter aux fondations doit y aller avant tout autre coup ;
   - la carte de crapette doit être jouée, si elle le peut, avant celles du talon (carte en main, carte suivante).
   Après une faute, l'adversaire peut crier « Crapette ! » avant le coup suivant : le tour lui passe.
   Une fausse alerte lui interdit de crier jusqu'au prochain tour.
   Variante indulgente (opts.strict) : les coups fautifs sont refusés.

   Identifiants (le texte affiché est dans NAMES) :
   carte   : 0..103 ; d = paquet (0 ou 1, au joueur 0 ou 1), s = couleur 0..3 (0 pique, 1 cœur, 2 carreau, 3 trèfle),
             r = rang 1..13 (1 As, 11 Valet, 12 Dame, 13 Roi)
   source  : 'c' (sa crapette), 'h' (la carte en main), 't0'..'t7' (tableau),
             'oc' / 'ow' (crapette / défausse adverses, vers les fondations seulement)
   cible   : 'f0'..'f7' (fondations), 't0'..'t7' (tableau), 'oc' (crapette adverse), 'ow' (défausse adverse)
   actions : { t:'move', from, to }, { t:'draw' }, { t:'discard' }, { t:'pass' }, { t:'crapette' } */
(function (root) {
  'use strict';

  const NP = 2, CRAP = 13, TAB = 8, FOUND = 8, PER_SIDE = 4, MOVE_CAP = 6000, SHUFFLE_CAP = 60, IDLE_CAP = 80;

  // Thème « Arcanes » : un duel de mages. Quatre éléments en deux camps (lumière / ombre, l'équivalent
  // du rouge et du noir), cartes de 1 à 13 (11 Apprenti, 12 Enchanteresse, 13 Archimage).
  // La crapette est le grimoire, les fondations sont les autels, le cri de faute est « Contresort ! ».
  const NAMES = {
    suits: ['Lune', 'Flamme', 'Soleil', 'Givre'],
    ranks: ['', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Apprenti', 'Enchanteresse', 'Archimage'],
    crap: 'grimoire', stock: 'pioche', waste: 'défausse', found: 'autel', tab: 'cercle',
    call: 'Contresort !'
  };

  /* ===== Les cartes ===== */
  const CARDS = [];
  for (let id = 0; id < 104; id++) CARDS.push({ id, d: id >= 52 ? 1 : 0, s: Math.floor((id % 52) / 13), r: (id % 13) + 1 });
  const card = id => CARDS[id];
  // « Rouge » : camp de la lumière (Flamme, Soleil) ; « noir » : camp de l'ombre (Lune, Givre).
  const red = id => { const s = CARDS[id].s; return s === 1 || s === 2; };
  const cardName = id => { const c = CARDS[id]; return c ? NAMES.ranks[c.r] + ' de ' + NAMES.suits[c.s] : '?'; };
  const top = a => a.length ? a[a.length - 1] : null;

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ===== Règles de placement ===== */
  function canFound(st, id, f) {
    const pile = st.found[f];
    if (!pile) return false;
    const t = top(pile), c = CARDS[id];
    return t == null ? c.r === 1 : CARDS[t].s === c.s && c.r === CARDS[t].r + 1;
  }
  function canTab(st, id, t) {
    const pile = st.tab[t];
    if (!pile) return false;
    const x = top(pile);
    return x == null || (CARDS[x].r === CARDS[id].r + 1 && red(x) !== red(id));
  }
  // Charger l'adversaire : même couleur, une de plus ou une de moins.
  function canLoad(pile, id) {
    const x = top(pile);
    return x != null && CARDS[x].s === CARDS[id].s && Math.abs(CARDS[x].r - CARDS[id].r) === 1;
  }

  const opp = i => 1 - i;
  // Carte de la source pour le joueur i (ou null).
  function srcCard(st, i, s) {
    if (s === 'c') return top(st.players[i].crap);
    if (s === 'oc') return top(st.players[opp(i)].crap);
    if (s === 'ow') return top(st.players[opp(i)].waste);
    if (s === 'h') return st.turn === i ? st.held : null;
    if (/^t[0-7]$/.test(s)) return top(st.tab[+s[1]]);
    return null;
  }
  function canGo(st, i, id, to) {
    if (id == null || typeof to !== 'string') return false;
    if (/^f[0-7]$/.test(to)) return canFound(st, id, +to[1]);
    if (/^t[0-7]$/.test(to)) return canTab(st, id, +to[1]);
    if (to === 'oc') return canLoad(st.players[opp(i)].crap, id);
    if (to === 'ow') return canLoad(st.players[opp(i)].waste, id);
    return false;
  }
  const SOURCES = ['c', 'h', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'oc', 'ow'];
  const OPP_SRC = { oc: true, ow: true };
  const TARGETS = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'oc', 'ow'];

  // Tous les coups possibles du joueur i : [{ from, to, card }].
  function moves(st, i) {
    const out = [];
    if (st.phase !== 'play' || st.turn !== i) return out;
    SOURCES.forEach(from => {
      const id = srcCard(st, i, from);
      if (id == null) return;
      TARGETS.forEach(to => {
        if (to === from) return;
        // Les cartes de l'adversaire ne vont qu'aux fondations.
        if (OPP_SRC[from] && to[0] !== 'f') return;
        // Une carte seule au tableau ne change pas de pile vide pour une autre pile vide.
        if (from[0] === 't' && to[0] === 't' && st.tab[+from[1]].length === 1 && !st.tab[+to[1]].length) return;
        if (canGo(st, i, id, to)) out.push({ from, to, card: id });
      });
    });
    return out;
  }
  // Coups vers les fondations depuis ses propres cartes (ceux qui sont obligatoires).
  const foundMoves = (st, i) => moves(st, i).filter(m => m.to[0] === 'f' && !OPP_SRC[m.from]);
  // La carte de crapette peut-elle aller quelque part ?
  const crapMoves = (st, i) => moves(st, i).filter(m => m.from === 'c');

  /* ===== Événements et journal ===== */
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    (st.ev || (st.ev = [])).push(e);
    if (st.ev.length > 24) st.ev.splice(0, st.ev.length - 24);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }

  const left = p => p.crap.length + p.stock.length + p.waste.length;
  // Cartes restantes d'un joueur (avec la carte qu'il a en main).
  const remaining = (st, k) => left(st.players[k]) + (st.turn === k && st.held != null ? 1 : 0);

  /* ===== Partie ===== */
  function newGame(players, opts, rng) {
    opts = opts || {};
    rng = rng || rngDefault;
    const st = {
      ver: 0, phase: 'play', turn: 0, turns: 0, moves: 0, passes: 0, recycles: 0,
      strict: !!opts.strict,
      players: players.slice(0, NP).map(p => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        crap: [], stock: [], waste: [] })),
      tab: Array.from({ length: TAB }, () => []),
      found: Array.from({ length: FOUND }, () => []),
      held: null, fault: null, noCall: null, winner: null, why: null, tabMoves: 0, idle: 0, idleKey: '',
      last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    while (st.players.length < NP) st.players.push({ name: 'Bot', bot: true, pid: null, sub: false, crap: [], stock: [], waste: [] });
    st.players.forEach((p, k) => {
      const deck = shuffle(CARDS.filter(c => c.d === k).map(c => c.id), rng);
      p.crap = deck.splice(0, CRAP);
      for (let j = 0; j < PER_SIDE; j++) st.tab[k * PER_SIDE + j].push(deck.pop());
      p.stock = deck;
    });
    // La plus forte carte de crapette commence ; à égalité, la plus forte carte posée au tableau ; puis au hasard.
    const r0 = CARDS[top(st.players[0].crap)].r, r1 = CARDS[top(st.players[1].crap)].r;
    const best = k => Math.max(...st.tab.slice(k * PER_SIDE, k * PER_SIDE + PER_SIDE).map(t => CARDS[t[0]].r));
    const b0 = best(0), b1 = best(1);
    st.turn = r0 !== r1 ? (r0 > r1 ? 0 : 1) : b0 !== b1 ? (b0 > b1 ? 0 : 1) : (rng() < 0.5 ? 0 : 1);
    st.turns = 1;
    log(st, st.players[st.turn].name + ' commence (plus forte page de ' + NAMES.crap + ').');
    emit(st, { t: 'start', who: st.turn });
    startTurn(st);
    return st;
  }

  // Début de tour : on retourne la carte du dessus de son talon (talon vide : la défausse est retournée).
  function startTurn(st) {
    const p = st.players[st.turn];
    if (!p.stock.length && p.waste.length) recycle(st, st.turn);
    if (p.stock.length) { st.held = p.stock.pop(); emit(st, { t: 'draw', who: st.turn, card: st.held, auto: true }); }
  }
  function recycle(st, i) {
    const p = st.players[i];
    p.stock = p.waste.reverse(); p.waste = [];
    st.recycles++;
    emit(st, { t: 'recycle', who: i, n2: p.stock.length });
    log(st, p.name + ' retourne sa ' + NAMES.waste + '.');
  }

  function nextTurn(st, i, why) {
    st.held = null; st.fault = null; st.noCall = null; st.tabMoves = 0;
    st.turn = opp(i); st.turns++;
    emit(st, { t: 'turn', who: st.turn, why: why || null });
    startTurn(st);
    // Partie bloquée : plus aucune carte ne quitte les crapettes, pioches et défausses, ni ne monte aux fondations.
    const key = left(st.players[0]) + ':' + left(st.players[1]) + ':' + st.found.reduce((n, f) => n + f.length, 0);
    st.idle = key === st.idleKey ? (st.idle || 0) + 1 : 0;
    st.idleKey = key;
    if (st.idle >= IDLE_CAP || st.recycles > SHUFFLE_CAP * 4) finish(st, null, 'Plus rien n\'avance : le joueur avec le moins de cartes l\'emporte.');
  }

  function finish(st, w, msg) {
    if (w == null) {
      // Départage : le moins de cartes restantes, puis la crapette la plus courte.
      const a = st.players[0], b = st.players[1];
      w = left(a) !== left(b) ? (left(a) < left(b) ? 0 : 1) : a.crap.length !== b.crap.length ? (a.crap.length < b.crap.length ? 0 : 1) : st.turn;
    }
    st.phase = 'over'; st.winner = w; st.held = null; st.fault = null; st.why = msg || null;
    if (msg) log(st, msg);
    log(st, st.players[w].name + ' gagne la partie !');
    emit(st, { t: 'win', who: w });
  }
  function checkWin(st, i) {
    const p = st.players[i];
    if (!p.crap.length && !p.stock.length && !p.waste.length && (st.held == null || st.turn !== i)) { finish(st, i); return true; }
    return false;
  }

  // Faute que ferait ce coup (ou null).
  function faultOf(st, i, a) {
    if (a.t === 'move' && typeof a.to === 'string' && a.to[0] !== 'f' && foundMoves(st, i).length) return 'fond';
    if (a.t === 'move' && a.from === 'h' && typeof a.to === 'string' && a.to[0] !== 'f' && crapMoves(st, i).length) return 'crap';
    if (a.t === 'draw') {
      if (foundMoves(st, i).length) return 'fond';
      if (crapMoves(st, i).length) return 'crap';
    }
    return null;
  }
  const FAULT_TEXT = {
    fond: 'une carte pouvait monter sur un autel',
    crap: 'la page du grimoire passait avant les cartes de la pioche'
  };

  function apply(st, i, a, rng) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La partie est finie.';
    const r = a.t === 'crapette' ? call(st, i) : turnAction(st, i, a, rng);
    if (r) return r;
    st.ver++;
    return null;
  }

  function call(st, i) {
    if (st.turn === i) return 'C\'est votre tour : vous ne pouvez crier que pendant celui de l\'adversaire.';
    if (st.noCall === i) return 'Fausse alerte : vous ne pouvez plus crier avant le prochain tour.';
    const f = st.turn, P = st.players[f];
    if (!st.fault || st.fault.by !== f) {
      st.noCall = i;
      emit(st, { t: 'false', who: i });
      log(st, st.players[i].name + ' crie « ' + NAMES.call + ' » à tort.');
      return null;
    }
    const why = st.fault.why;
    if (st.held != null) { P.waste.push(st.held); emit(st, { t: 'discard', who: f, card: st.held, forced: true }); st.held = null; }
    emit(st, { t: 'call', who: i, against: f, why });
    log(st, st.players[i].name + ' crie « ' + NAMES.call + ' » : ' + FAULT_TEXT[why] + '.');
    nextTurn(st, f, 'call');
    st.passes = 0;
    return null;
  }

  function turnAction(st, i, a, rng) {
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    const p = st.players[i];
    const fault = faultOf(st, i, a);
    if (fault && st.strict && (a.t === 'move' || a.t === 'draw')) {
      return fault === 'fond' ? 'Une carte peut monter sur un autel : jouez-la d\'abord.' : 'Jouez d\'abord la page de votre ' + NAMES.crap + '.';
    }

    if (a.t === 'move') {
      if (typeof a.from !== 'string' || typeof a.to !== 'string') return 'Coup incomplet.';
      const id = srcCard(st, i, a.from);
      if (id == null) return 'Aucune carte à jouer ici.';
      if (a.from === a.to) return 'La carte est déjà là.';
      if (OPP_SRC[a.from] && a.to[0] !== 'f') return 'Les cartes de l\'adversaire ne peuvent monter que sur un autel.';
      if (!canGo(st, i, id, a.to)) return 'Cette carte ne peut pas aller là.';
      if (a.from[0] === 't' && a.to[0] === 't' && st.tab[+a.from[1]].length === 1 && !st.tab[+a.to[1]].length) return 'Ce coup ne change rien.';
      // Retire de la source.
      if (a.from === 'c') p.crap.pop();
      else if (a.from === 'h') st.held = null;
      else if (a.from === 'oc') st.players[opp(i)].crap.pop();
      else if (a.from === 'ow') st.players[opp(i)].waste.pop();
      else st.tab[+a.from[1]].pop();
      // Pose sur la cible.
      if (a.to[0] === 'f') st.found[+a.to[1]].push(id);
      else if (a.to[0] === 't') st.tab[+a.to[1]].push(id);
      else if (a.to === 'oc') st.players[opp(i)].crap.push(id);
      else st.players[opp(i)].waste.push(id);
      st.moves++; st.passes = 0;
      if (a.from[0] === 't' && a.to[0] === 't') st.tabMoves = (st.tabMoves || 0) + 1;
      st.fault = fault ? { by: i, why: fault, n: (st.seq || 0) + 1 } : null;
      // La faute n'apparaît pas dans l'événement : l'adversaire doit la repérer lui-même.
      const e = { t: 'move', who: i, from: a.from, to: a.to, card: id };
      if (a.to[0] === 'f' && CARDS[id].r === 13) e.king = true;
      emit(st, e);
      if (a.to === 'oc' || a.to === 'ow') log(st, p.name + ' maudit ' + st.players[opp(i)].name + ' : ' + cardName(id) + '.');
      if (checkWin(st, i)) return null;
      if (OPP_SRC[a.from] && checkWin(st, opp(i))) return null;
      if (st.moves > MOVE_CAP) finish(st, null, 'La partie s\'éternise : le joueur avec le moins de cartes l\'emporte.');
      return null;
    }

    if (a.t === 'draw') {
      if (st.held != null) return 'Vous avez déjà une carte en main : placez-la ou défaussez-la.';
      if (!p.stock.length) {
        if (!p.waste.length) return 'Votre ' + NAMES.stock + ' et votre ' + NAMES.waste + ' sont vides.';
        // On retourne la défausse : elle redevient la pioche, dans le même ordre de tirage.
        recycle(st, i);
        if (st.recycles > SHUFFLE_CAP * 4) { finish(st, null, 'La partie tourne en rond : le joueur avec le moins de cartes l\'emporte.'); return null; }
      }
      st.held = p.stock.pop();
      st.moves++; st.passes = 0;
      st.fault = fault ? { by: i, why: fault, n: (st.seq || 0) + 1 } : null;
      emit(st, { t: 'draw', who: i, card: st.held });
      return null;
    }

    if (a.t === 'discard') {
      if (st.held == null) return 'Vous n\'avez pas de carte en main.';
      if (foundMoves(st, i).length) return 'Une carte peut monter sur un autel : jouez-la d\'abord.';
      const id = st.held;
      p.waste.push(id); st.held = null;
      st.moves++; st.passes = 0;
      emit(st, { t: 'discard', who: i, card: id });
      nextTurn(st, i, 'discard');
      return null;
    }

    if (a.t === 'pass') {
      if (st.held != null) return 'Placez ou défaussez d\'abord votre carte.';
      if (p.stock.length || p.waste.length) return 'Retournez une carte de votre ' + NAMES.stock + '.';
      if (foundMoves(st, i).length) return 'Une carte peut monter sur un autel : jouez-la d\'abord.';
      if (crapMoves(st, i).length) return 'La page de votre ' + NAMES.crap + ' peut être jouée.';
      st.passes++;
      emit(st, { t: 'pass', who: i });
      log(st, p.name + ' passe.');
      if (st.passes >= 4) { finish(st, null, 'Plus personne ne peut jouer : le joueur avec le moins de cartes l\'emporte.'); return null; }
      nextTurn(st, i, 'pass');
      return null;
    }

    return 'Action inconnue.';
  }

  /* ===== Vue d'un joueur =====
     Tout est visible sauf l'ordre des pioches et les cartes cachées des crapettes (on donne leur nombre). */
  function view(st, me) {
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, turns: st.turns, winner: st.winner, why: st.why, strict: st.strict,
      held: st.held, noCall: st.noCall,   // la faute en cours reste secrète
      players: st.players.map(p => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub,
        crapN: p.crap.length, crapTop: top(p.crap), stockN: p.stock.length, wasteN: p.waste.length, wasteTop: top(p.waste) })),
      tab: st.tab.map(t => t.slice()),
      found: st.found.map(f => ({ n: f.length, top: top(f) })),
      last: st.last, ev: (st.ev || []).slice(), log: st.log.slice(-8)
    };
  }
  // Une vue garde assez pour vérifier les coups dans l'interface (mêmes règles que le moteur).
  function viewState(v) {
    return {
      phase: v.phase, turn: v.turn, held: v.held,
      tab: v.tab, found: v.found.map(f => f.top == null ? [] : [f.top]),
      players: v.players.map(p => ({ crap: p.crapTop == null ? [] : [p.crapTop], waste: p.wasteTop == null ? [] : [p.wasteTop] }))
    };
  }

  /* ===== Bots =====
     Trois niveaux (opts.level 0, 1, 2). Tous respectent les priorités, sauf quelques fautes
     volontaires aux niveaux faibles (pour qu'on puisse crier « Contresort ! »).
     Le plus fort charge l'adversaire depuis le tableau et prépare ses coups (piles vidées,
     cartes dégagées pour les fondations). */
  const FAULT_RATE = [0.14, 0.05, 0];
  const CALL_RATE = [0.35, 0.7, 0.95];

  function scoreLoad(st, i, m) {
    // Charger sur la crapette adverse la bloque plus longtemps que sur sa défausse.
    return m.to === 'oc' ? 3 : 2;
  }
  function pick(R, list) { return list.length ? list[Math.floor(R() * list.length)] : null; }

  // Meilleur coup « normal » (hors fondations) du joueur i, ou null.
  function planMove(st, i, level, R) {
    const all = moves(st, i).filter(m => m.to[0] !== 'f');
    const from = f => all.filter(m => m.from === f);
    const nonEmptyTab = m => m.to[0] === 't' && st.tab[+m.to[1]].length > 0;
    const emptyTab = m => m.to[0] === 't' && !st.tab[+m.to[1]].length;
    const loads = m => m.to === 'oc' || m.to === 'ow';
    // 1. La crapette : charger l'adversaire, sinon le tableau, sinon une pile vide.
    for (const src of ['c', 'h']) {
      const ms = from(src);
      if (!ms.length) continue;
      const ld = ms.filter(loads).sort((a, b) => scoreLoad(st, i, b) - scoreLoad(st, i, a));
      if (ld.length && (level > 0 || R() < 0.6)) return ld[0];
      const nt = ms.filter(nonEmptyTab);
      if (nt.length) return level === 0 ? pick(R, nt) : nt[0];
      if (ld.length) return ld[0];
      const et = ms.filter(emptyTab);
      if (et.length) return et[0];
    }
    const tabTab = st.tabMoves || 0;
    // 2. Charger l'adversaire depuis le tableau (niveaux 1 et 2).
    if (level >= 1) {
      const ld = all.filter(m => m.from[0] === 't' && loads(m));
      if (ld.length) return ld[0];
    }
    if (tabTab > 40) return null;
    const crapTop = top(st.players[i].crap), held = st.held;
    const waiting = [crapTop, held].filter(x => x != null);
    // 3. Vider une pile du tableau pour y poser la carte de crapette ou la carte en main.
    if (level >= 1 && waiting.length && !st.tab.some(t => !t.length)) {
      const ms = all.filter(m => m.from[0] === 't' && nonEmptyTab(m) && st.tab[+m.from[1]].length === 1);
      if (ms.length) return ms[0];
    }
    // 4. Dégager une carte qui monte aux fondations ou qui accueille la crapette / la carte en main.
    if (level >= 2) {
      for (const m of all.filter(x => x.from[0] === 't' && nonEmptyTab(x) && st.tab[+x.from[1]].length > 1)) {
        const pile = st.tab[+m.from[1]], under = pile[pile.length - 2];
        const ok = st.found.some((_, f) => canFound(st, under, f))
          || waiting.some(w => CARDS[under].r === CARDS[w].r + 1 && red(under) !== red(w));
        if (ok) return m;
      }
    }
    return null;
  }

  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const level = Math.max(0, Math.min(2, opts.level == null ? 1 : opts.level | 0));
    if (st.phase !== 'play' || st.turn !== i) return null;
    const p = st.players[i];
    const fm = foundMoves(st, i);
    const careless = !st.strict && R() < FAULT_RATE[level];
    if (fm.length) {
      // Faute volontaire possible : un autre coup avant la fondation.
      if (careless) { const m = planMove(st, i, level, R); if (m) return { t: 'move', from: m.from, to: m.to }; }
      const order = { c: 0, h: 1 };
      fm.sort((a, b) => (order[a.from] ?? 2) - (order[b.from] ?? 2));
      const m = fm[0];
      return { t: 'move', from: m.from, to: m.to };
    }
    if (careless && st.held == null && (p.stock.length || p.waste.length) && crapMoves(st, i).length) return { t: 'draw' };
    // Monter une carte de l'adversaire sur un autel quand l'une des siennes peut suivre (niveaux 1 et 2),
    // sans jamais lui retirer ses dernières cartes.
    if (level >= 1 && left(st.players[opp(i)]) > 1) {
      const mine = [top(p.crap), st.held].concat(st.tab.map(top)).filter(x => x != null);
      for (const m of moves(st, i)) {
        if (!OPP_SRC[m.from] || m.to[0] !== 'f') continue;
        const c = CARDS[m.card];
        if (mine.some(x => CARDS[x].s === c.s && CARDS[x].r === c.r + 1)) return { t: 'move', from: m.from, to: m.to };
      }
    }
    const m = planMove(st, i, level, R);
    if (m) return { t: 'move', from: m.from, to: m.to };
    if (st.held != null) return { t: 'discard' };
    if (p.stock.length || p.waste.length) return { t: 'draw' };
    return { t: 'pass' };
  }
  // Le bot i crie-t-il « Crapette ! » sur la faute en cours ? (tiré une fois par faute)
  function botCall(st, i, opts, rng) {
    const level = Math.max(0, Math.min(2, (opts && opts.level) == null ? 1 : opts.level | 0));
    if (st.phase !== 'play' || st.turn === i || !st.fault || st.fault.by === i || st.noCall === i) return false;
    return (rng || rngDefault)() < CALL_RATE[level];
  }
  // Joueur qui doit agir maintenant.
  const actor = st => st.phase !== 'play' ? -1 : st.turn;

  // Toutes les cartes du jeu, où qu'elles soient (vérification : aucune perdue ni dupliquée).
  function allCards(st) {
    const out = [];
    st.players.forEach(p => out.push(...p.crap, ...p.stock, ...p.waste));
    st.tab.forEach(t => out.push(...t));
    st.found.forEach(f => out.push(...f));
    if (st.held != null) out.push(st.held);
    return out;
  }

  const api = { NP, CRAP, TAB, FOUND, PER_SIDE, NAMES, CARDS, card, red, cardName, top,
    canFound, canTab, canLoad, canGo, srcCard, moves, foundMoves, crapMoves, faultOf, FAULT_TEXT, remaining,
    newGame, apply, view, viewState, botAction, botCall, actor, allCards };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArcanesEngine = api;
})(typeof window !== 'undefined' ? window : this);
