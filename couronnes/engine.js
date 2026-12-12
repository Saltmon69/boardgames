/* Couronnes : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.CouronnesEngine) comme dans Node (require). Aucune dépendance : il pourra tourner
   tel quel sur un serveur de jeu.

   But : réunir 3 domaines complets (tous les fiefs d'une même terre), de terres différentes.

   Un tour :
   - on pioche 2 cartes (5 si la main est vide) ;
   - on joue jusqu'à 3 cartes : poser un fief, mettre une carte au trésor (écus ou action
     jouée comme argent), jouer une action ;
   - déplacer un fief frontalier d'une terre à l'autre est gratuit, pendant son tour ;
   - en fin de tour, on ne garde que 7 cartes en main.
   Payer : on choisit quoi donner dans son trésor et ses fiefs posés (jamais dans sa main) ;
   on ne rend pas la monnaie ; si l'on n'a pas assez, on donne tout. Les fiefs reçus en
   paiement se posent chez celui qui reçoit.
   Le Veto royal annule une action qui vous vise ; il peut lui-même être annulé par un Veto.

   Identifiants (le texte affiché est dans NAMES) :
   cartes   : { id, k:'money'|'prop'|'wild'|'action'|'rent', v:valeur, c:[terres], a:action }
   actions  : draw (Récolte), seize (Siège), no (Veto royal), steal (Intrigue), swap (Mariage),
              debt (Rançon), gift (Couronnement), double (Édit), house (Rempart), hotel (Donjon)
   terres   : t0..t9 (voir LANDS). '*' = toutes (Terre libre, Gabelle). */
(function (root) {
  'use strict';

  const MAXP = 5, HAND_MAX = 7, PLAYS = 3, WIN_SETS = 3, START_HAND = 5, TURN_CAP = 600;
  const HOUSE = 3, HOTEL = 4;

  // Les dix terres : nombre de fiefs du domaine et impôt selon le nombre de fiefs posés.
  const LANDS = [
    { id: 't0', size: 2, rent: [1, 2], build: true },
    { id: 't1', size: 3, rent: [1, 2, 3], build: true },
    { id: 't2', size: 3, rent: [1, 2, 4], build: true },
    { id: 't3', size: 3, rent: [1, 3, 5], build: true },
    { id: 't4', size: 3, rent: [2, 3, 6], build: true },
    { id: 't5', size: 3, rent: [2, 4, 6], build: true },
    { id: 't6', size: 3, rent: [2, 4, 7], build: true },
    { id: 't7', size: 2, rent: [3, 8], build: true },
    { id: 't8', size: 4, rent: [1, 2, 3, 4], build: false },
    { id: 't9', size: 2, rent: [1, 2], build: false }
  ];
  const LAND = {}; LANDS.forEach(l => { LAND[l.id] = l; });
  const LAND_IDS = LANDS.map(l => l.id);

  const NAMES = {
    unit: 'écus',
    lands: { t0: 'Landes', t1: 'Rivages', t2: 'Roseraies', t3: 'Vignobles', t4: 'Forges', t5: 'Blés d\'or',
             t6: 'Forêts', t7: 'Cimes', t8: 'Routes royales', t9: 'Moulins' },
    actions: { draw: 'Récolte', seize: 'Siège', no: 'Veto royal', steal: 'Intrigue', swap: 'Mariage',
               debt: 'Rançon', gift: 'Couronnement', double: 'Édit', house: 'Rempart', hotel: 'Donjon' },
    rent: 'Impôt', rentAny: 'Gabelle', wild: 'Fief frontalier', wildAll: 'Terre libre', money: 'Écus'
  };
  const landName = id => NAMES.lands[id] || id;

  /* ===== Le paquet : 108 cartes ===== */
  const CARDS = [];
  (function build() {
    const add = (n, c) => { for (let i = 0; i < n; i++) CARDS.push(Object.assign({ id: CARDS.length }, c)); };
    // Écus : 20 cartes
    [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]].forEach(([v, n]) => add(n, { k: 'money', v }));
    // Fiefs : 28 cartes (valeur au trésor quand on les donne en paiement)
    const PV = { t0: 1, t1: 1, t2: 2, t3: 2, t4: 3, t5: 3, t6: 4, t7: 4, t8: 2, t9: 2 };
    LANDS.forEach(l => add(l.size, { k: 'prop', v: PV[l.id], c: [l.id] }));
    // Fiefs frontaliers : 11 cartes à deux terres, 2 Terres libres (toutes les terres, valeur 0)
    [[['t7', 't6'], 4, 1], [['t6', 't5'], 4, 2], [['t5', 't4'], 3, 2], [['t3', 't2'], 2, 2],
     [['t1', 't8'], 4, 1], [['t8', 't6'], 4, 1], [['t9', 't8'], 2, 1], [['t1', 't0'], 1, 1]]
      .forEach(([c, v, n]) => add(n, { k: 'wild', v, c }));
    add(2, { k: 'wild', v: 0, c: ['*'] });
    // Actions : 34 cartes
    [['draw', 1, 10], ['seize', 5, 2], ['no', 4, 3], ['steal', 3, 3], ['swap', 3, 3], ['debt', 3, 3],
     ['gift', 2, 3], ['double', 1, 2], ['house', 3, 3], ['hotel', 4, 2]].forEach(([a, v, n]) => add(n, { k: 'action', a, v }));
    // Impôts : 10 à deux terres, 3 Gabelles (toute terre, un seul joueur)
    [['t7', 't6'], ['t5', 't4'], ['t3', 't2'], ['t1', 't0'], ['t8', 't9']].forEach(c => add(2, { k: 'rent', v: 1, c }));
    add(3, { k: 'rent', v: 3, c: ['*'] });
  })();
  const DECK_SIZE = CARDS.length;
  const card = id => CARDS[id];
  const isWild = id => CARDS[id] && CARDS[id].k === 'wild';
  const canGo = (id, land) => { const c = CARDS[id]; return !!c && (c.k === 'prop' || c.k === 'wild') && !!LAND[land] && (c.c[0] === '*' || c.c.includes(land)); };

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ===== Lecture d'un joueur ===== */
  const countIn = (p, land) => p.props.reduce((n, x) => n + (x.land === land ? 1 : 0), 0);
  const complete = (p, land) => countIn(p, land) >= LAND[land].size;
  const completeLands = p => LAND_IDS.filter(l => complete(p, l));
  const setsOf = p => completeLands(p).length;
  function rentOf(p, land) {
    const L = LAND[land], n = Math.min(countIn(p, land), L.size);
    if (!n) return 0;
    let r = L.rent[n - 1];
    const b = p.build[land];
    if (n >= L.size && b) { if (b.house != null) r += HOUSE; if (b.hotel != null) r += HOTEL; }
    return r;
  }
  // Cartes qu'on peut donner en paiement : trésor, fiefs posés, bâtiments.
  function payables(p) {
    const out = p.bank.slice();
    p.props.forEach(x => out.push(x.id));
    LAND_IDS.forEach(l => { const b = p.build[l]; if (b) { if (b.house != null) out.push(b.house); if (b.hotel != null) out.push(b.hotel); } });
    return out;
  }
  const worth = ids => ids.reduce((s, id) => s + CARDS[id].v, 0);
  const bankTotal = p => worth(p.bank);
  const propIndex = (p, id) => p.props.findIndex(x => x.id === id);

  // Un bâtiment sur une terre qui n'est plus complète retourne au trésor de son propriétaire.
  function fixBuildings(p) {
    LAND_IDS.forEach(l => {
      const b = p.build[l];
      if (!b) return;
      if (!complete(p, l)) {
        if (b.house != null) p.bank.push(b.house);
        if (b.hotel != null) p.bank.push(b.hotel);
        delete p.build[l];
      } else if (b.house == null && b.hotel != null) { p.bank.push(b.hotel); b.hotel = null; }
    });
  }
  // Retire une carte posée (fief ou bâtiment) ; renvoie 'prop' | 'build' | null.
  function takeFromTable(p, id) {
    const i = propIndex(p, id);
    if (i >= 0) return { kind: 'prop', land: p.props.splice(i, 1)[0].land };
    for (const l of LAND_IDS) {
      const b = p.build[l];
      if (!b) continue;
      if (b.house === id) { b.house = null; return { kind: 'build' }; }
      if (b.hotel === id) { b.hotel = null; return { kind: 'build' }; }
    }
    return null;
  }

  // Événements récents (numérotés) : l'interface les rejoue en animations, même s'il y en a eu plusieurs d'un coup.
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
    const st = {
      ver: 0, phase: 'play', turn: 0, plays: 0, turns: 0,
      players: players.slice(0, MAXP).map(p => ({ name: String(p.name || 'Seigneur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        hand: [], bank: [], props: [], build: {} })),
      deck: shuffle(CARDS.map(c => c.id), rng), discard: [], pend: null, winner: null,
      last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    st.players.forEach(p => { draw(st, p, START_HAND, rng); });
    st.turn = Math.floor((rng || rngDefault)() * st.players.length);
    log(st, st.players[st.turn].name + ' ouvre la partie.');
    startTurn(st, rng);
    return st;
  }

  function draw(st, p, n, rng) {
    let got = 0;
    for (let k = 0; k < n; k++) {
      if (!st.deck.length) {
        if (!st.discard.length) break;
        st.deck = shuffle(st.discard, rng); st.discard = [];
      }
      p.hand.push(st.deck.pop()); got++;
    }
    return got;
  }

  function startTurn(st, rng) {
    const p = st.players[st.turn];
    st.plays = 0; st.turns++;
    const n = draw(st, p, p.hand.length ? 2 : 5, rng);
    emit(st, { t: 'draw', who: st.turn, n, turn: true });
  }

  function nextTurn(st, rng) {
    st.turn = (st.turn + 1) % st.players.length;
    startTurn(st, rng);
    if (st.turns > TURN_CAP) finish(st, null, 'La partie s\'éternise : le plus riche en domaines l\'emporte.');
  }

  function finish(st, w, msg) {
    if (w == null) {
      // Départage : domaines complets, puis valeur des fiefs et du trésor.
      w = st.players.map((p, k) => k).sort((a, b) => (setsOf(st.players[b]) - setsOf(st.players[a]))
        || (worth(payables(st.players[b])) - worth(payables(st.players[a]))) || a - b)[0];
    }
    st.phase = 'over'; st.winner = w; st.pend = null;
    if (msg) log(st, msg);
    log(st, st.players[w].name + ' est couronné !');
  }

  function checkWin(st) {
    if (st.phase !== 'play') return;
    const n = st.players.length;
    for (let d = 0; d < n; d++) {
      const k = (st.turn + d) % n;
      if (setsOf(st.players[k]) >= WIN_SETS) { finish(st, k); return; }
    }
  }

  /* ===== Demandes (paiements, vols) et réponses ===== */
  // Qui doit répondre : la cible (nombre pair de Vetos joués), sinon l'auteur de l'action.
  function responder(st) {
    const P = st.pend;
    if (!P || !P.targets.length) return -1;
    return P.chain % 2 === 0 ? P.targets[0] : P.src;
  }
  const hasNo = p => p.hand.some(id => CARDS[id].a === 'no');

  function advance(st) {
    let guard = 0;
    while (st.pend && st.phase === 'play' && guard++ < 50) {
      const P = st.pend;
      if (!P.targets.length) { st.pend = null; break; }
      const t = P.targets[0], tp = st.players[t];
      if (P.chain % 2 === 0) {
        if (hasNo(tp)) return; // la cible peut opposer son Veto : on attend sa réponse
        if (P.kind !== 'pay') { resolve(st); continue; }
        const all = payables(tp);
        if (worth(all) <= P.amount) { pay(st, all); continue; } // pas de choix : on donne tout
        return;
      } else {
        if (hasNo(st.players[P.src])) return;
        cancelTarget(st);
      }
    }
    checkWin(st);
  }

  function cancelTarget(st) {
    const P = st.pend;
    const t = P.targets.shift();
    P.chain = 0;
    P.done.push({ t, ok: false });
    log(st, 'Le Veto de ' + st.players[t].name + ' tient bon.');
  }

  function pay(st, ids) {
    const P = st.pend;
    const t = P.targets.shift(), tp = st.players[t], sp = st.players[P.src];
    P.chain = 0;
    const moved = [];
    ids.forEach(id => {
      const bi = tp.bank.indexOf(id);
      if (bi >= 0) { tp.bank.splice(bi, 1); sp.bank.push(id); moved.push({ id, to: 'bank' }); return; }
      const r = takeFromTable(tp, id);
      if (!r) return;
      if (r.kind === 'prop') { sp.props.push({ id, land: r.land }); moved.push({ id, to: 'prop', land: r.land }); }
      else { sp.bank.push(id); moved.push({ id, to: 'bank' }); }
    });
    fixBuildings(tp); fixBuildings(sp);
    const total = worth(ids);
    P.done.push({ t, ok: true, moved, total });
    emit(st, { t: 'paid', who: t, to: P.src, moved, total, amount: P.amount });
    log(st, tp.name + (ids.length ? ' paie ' + total + ' ' + NAMES.unit + ' à ' + sp.name + '.' : ' n\'a rien à donner.'));
  }

  function resolve(st) {
    const P = st.pend;
    const t = P.targets.shift(), tp = st.players[t], sp = st.players[P.src];
    P.chain = 0;
    let ok = false, moved = [];
    if (P.kind === 'steal') {
      const i = propIndex(tp, P.card);
      if (i >= 0 && !complete(tp, tp.props[i].land)) {
        const x = tp.props.splice(i, 1)[0]; sp.props.push(x); ok = true; moved.push({ id: x.id, to: 'prop', land: x.land });
        log(st, sp.name + ' s\'empare d\'un fief des ' + landName(x.land) + ' de ' + tp.name + '.');
      }
    } else if (P.kind === 'swap') {
      const i = propIndex(tp, P.card), j = propIndex(sp, P.mine);
      if (i >= 0 && j >= 0 && !complete(tp, tp.props[i].land) && !complete(sp, sp.props[j].land)) {
        const a = tp.props.splice(i, 1)[0], b = sp.props.splice(propIndex(sp, P.mine), 1)[0];
        sp.props.push(a); tp.props.push(b); ok = true;
        moved.push({ id: a.id, to: 'prop', land: a.land, from: t }, { id: b.id, to: 'prop', land: b.land, from: P.src, toWho: t });
        log(st, sp.name + ' et ' + tp.name + ' échangent un fief (' + landName(b.land) + ' contre ' + landName(a.land) + ').');
      }
    } else if (P.kind === 'seize') {
      if (complete(tp, P.land)) {
        const keep = [];
        tp.props.forEach(x => { if (x.land === P.land) { sp.props.push(x); moved.push({ id: x.id, to: 'prop', land: x.land }); } else keep.push(x); });
        tp.props = keep;
        const b = tp.build[P.land]; delete tp.build[P.land];
        if (b) {
          const mine = sp.build[P.land] || (sp.build[P.land] = { house: null, hotel: null });
          if (b.house != null) { if (mine.house == null) mine.house = b.house; else sp.bank.push(b.house); }
          if (b.hotel != null) { if (mine.hotel == null) mine.hotel = b.hotel; else sp.bank.push(b.hotel); }
        }
        ok = true;
        log(st, sp.name + ' assiège et prend le domaine des ' + landName(P.land) + ' de ' + tp.name + ' !');
      }
    }
    fixBuildings(tp); fixBuildings(sp);
    P.done.push({ t, ok, moved });
    emit(st, { t: 'resolved', kind: P.kind, who: t, to: P.src, ok, moved, land: P.land });
    if (!ok) log(st, 'L\'action de ' + sp.name + ' n\'a plus d\'effet.');
  }

  /* Applique l'action a du joueur i. Renvoie null si tout va bien, sinon un message d'erreur.
     Pendant son tour, sans demande en cours :
       {t:'bank', card}                 mettre une carte au trésor (écus, action, impôt)
       {t:'prop', card, land}           poser un fief (land : terre choisie pour un frontalier)
       {t:'move', card, land}           déplacer un fief frontalier posé (gratuit)
       {t:'play', card, ...}            jouer une action :
            draw                         —
            house / hotel                land (domaine complet)
            debt                         target
            gift                         —
            steal                        target, prop (fief visé)
            swap                         target, prop (fief visé), mine (mon fief)
            seize                        target, land
            impôt (k:'rent')             land, target (Gabelle seulement), dbl:[Édits joués avec]
       {t:'end', discard:[cartes]}      finir son tour (défausse jusqu'à 7 cartes)
     Quand une demande vise le joueur (ou quand on lui oppose un Veto) :
       {t:'no', card}  {t:'accept'}  {t:'pay', cards:[cartes posées ou au trésor]} */
  function apply(st, i, a, rng) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La partie est finie.';
    const r = st.pend ? respond(st, i, a) : turnAction(st, i, a, rng);
    if (r) return r;
    st.ver++;
    return null;
  }

  function respond(st, i, a) {
    const P = st.pend;
    if (responder(st) !== i) return 'Attendez la réponse des autres joueurs.';
    const p = st.players[i];
    if (a.t === 'no') {
      const id = a.card != null ? a.card : p.hand.find(c => CARDS[c].a === 'no');
      const h = p.hand.indexOf(id);
      if (h < 0 || CARDS[id].a !== 'no') return 'Vous n\'avez pas de Veto royal.';
      p.hand.splice(h, 1); st.discard.push(id);
      P.chain++;
      emit(st, { t: 'no', who: i, card: id, against: P.chain % 2 ? P.src : P.targets[0] });
      log(st, p.name + ' oppose son Veto royal !');
      advance(st);
      return null;
    }
    if (a.t === 'accept') {
      if (P.chain % 2 === 1) { cancelTarget(st); emit(st, { t: 'cancel', who: P.src, target: P.done[P.done.length - 1].t }); advance(st); return null; }
      if (P.kind === 'pay') return 'Choisissez de quoi payer.';
      resolve(st); advance(st); return null;
    }
    if (a.t === 'pay') {
      if (P.kind !== 'pay' || P.chain % 2 === 1) return 'Rien à payer pour l\'instant.';
      const all = payables(p);
      const ids = Array.isArray(a.cards) ? a.cards.filter((c, k, arr) => all.includes(c) && arr.indexOf(c) === k) : [];
      if (ids.length !== (Array.isArray(a.cards) ? a.cards.length : 0)) return 'Ces cartes ne sont pas à vous.';
      if (worth(ids) < P.amount && ids.length < all.length) return 'Il manque ' + (P.amount - worth(ids)) + ' ' + NAMES.unit + '.';
      pay(st, ids); advance(st); return null;
    }
    return 'Répondez d\'abord à la demande en cours.';
  }

  function turnAction(st, i, a, rng) {
    const p = st.players[i];
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t === 'end') {
      const extra = p.hand.length - HAND_MAX;
      const dis = Array.isArray(a.discard) ? a.discard : [];
      if (extra > 0) {
        if (dis.length !== extra || new Set(dis).size !== extra || dis.some(id => !p.hand.includes(id)))
          return 'Défaussez ' + extra + ' carte' + (extra > 1 ? 's' : '') + ' (7 en main au plus).';
        dis.forEach(id => { p.hand.splice(p.hand.indexOf(id), 1); st.discard.push(id); });
      }
      emit(st, { t: 'end', who: i, discarded: extra > 0 ? dis.slice() : [] });
      if (extra > 0) log(st, p.name + ' défausse ' + extra + ' carte' + (extra > 1 ? 's' : '') + '.');
      nextTurn(st, rng);
      return null;
    }
    if (a.t === 'move') {
      const k = propIndex(p, a.card);
      if (k < 0 || !isWild(a.card)) return 'Seul un fief frontalier posé peut changer de terre.';
      if (!canGo(a.card, a.land) || p.props[k].land === a.land) return 'Ce fief ne peut pas aller là.';
      const from = p.props[k].land;
      p.props[k].land = a.land;
      fixBuildings(p);
      emit(st, { t: 'move', who: i, card: a.card, from, land: a.land });
      checkWin(st);
      return null;
    }
    const h = p.hand.indexOf(a.card);
    if (h < 0) return 'Cette carte n\'est pas dans votre main.';
    const c = CARDS[a.card];
    if (st.plays >= PLAYS) return 'Vous avez déjà joué 3 cartes ce tour-ci.';
    if (a.t === 'bank') {
      if (c.k === 'prop' || c.k === 'wild') return 'Un fief se pose dans votre royaume, pas au trésor.';
      p.hand.splice(h, 1); p.bank.push(a.card); st.plays++;
      emit(st, { t: 'bank', who: i, card: a.card });
      return null;
    }
    if (a.t === 'prop') {
      if (c.k !== 'prop' && c.k !== 'wild') return 'Ce n\'est pas un fief.';
      const land = c.k === 'prop' ? c.c[0] : a.land;
      if (!canGo(a.card, land)) return 'Choisissez une terre pour ce fief.';
      p.hand.splice(h, 1); p.props.push({ id: a.card, land }); st.plays++;
      emit(st, { t: 'prop', who: i, card: a.card, land, done: complete(p, land) && countIn(p, land) === LAND[land].size });
      if (st.last.done) log(st, p.name + ' achève le domaine des ' + landName(land) + '.');
      checkWin(st);
      return null;
    }
    if (a.t === 'play') return playCard(st, i, a, h, rng);
    return 'Action inconnue.';
  }

  const targetOk = (st, i, t) => Number.isInteger(t) && t >= 0 && t < st.players.length && t !== i;

  function playCard(st, i, a, h, rng) {
    const p = st.players[i], id = a.card, c = CARDS[id];
    const spend = () => { p.hand.splice(p.hand.indexOf(id), 1); st.discard.push(id); st.plays++; };
    const demand = (kind, targets, extra) => {
      st.pend = Object.assign({ kind, src: i, played: id, act: c.k === 'rent' ? 'rent' : c.a, targets, chain: 0, done: [] }, extra);
      emit(st, Object.assign({ t: 'play', who: i, played: id, kind, targets: targets.slice() }, extra));
    };
    if (c.k === 'rent') {
      const land = a.land;
      if (!LAND[land] || (c.c[0] !== '*' && !c.c.includes(land))) return 'Choisissez une terre de cet impôt.';
      if (!countIn(p, land)) return 'Vous n\'avez aucun fief des ' + landName(land) + '.';
      const dbl = Array.isArray(a.dbl) ? a.dbl : [];
      if (new Set(dbl).size !== dbl.length || dbl.some(d => d === id || !p.hand.includes(d) || CARDS[d].a !== 'double')) return 'Édit introuvable.';
      if (st.plays + 1 + dbl.length > PLAYS) return 'Pas assez de cartes jouables ce tour-ci pour ces Édits.';
      let targets;
      if (c.c[0] === '*') { if (!targetOk(st, i, a.target)) return 'Choisissez le joueur à imposer.'; targets = [a.target]; }
      else targets = st.players.map((q, k) => k).filter(k => k !== i);
      const amount = rentOf(p, land) * Math.pow(2, dbl.length);
      spend();
      dbl.forEach(d => { p.hand.splice(p.hand.indexOf(d), 1); st.discard.push(d); st.plays++; });
      targets = order(st, i, targets);
      demand('pay', targets, { amount, land, dbl: dbl.length });
      log(st, p.name + ' lève l\'' + (c.c[0] === '*' ? NAMES.rentAny : NAMES.rent).toLowerCase() + ' sur les ' + landName(land) + ' : ' + amount + ' ' + NAMES.unit
        + (targets.length === 1 ? ' pour ' + st.players[targets[0]].name : ' par joueur') + (dbl.length ? ' (Édit ×' + Math.pow(2, dbl.length) + ')' : '') + '.');
      advance(st);
      return null;
    }
    if (c.k !== 'action') return 'Cette carte ne se joue pas ainsi.';
    switch (c.a) {
      case 'draw': {
        spend();
        const n = draw(st, p, 2, rng);
        emit(st, { t: 'play', who: i, played: id, kind: 'draw' }); emit(st, { t: 'draw', who: i, n });
        log(st, p.name + ' fait une Récolte (+' + n + ' cartes).');
        return null;
      }
      case 'house': case 'hotel': {
        const land = a.land, L = LAND[land];
        if (!L || !complete(p, land)) return 'Il faut un domaine complet.';
        if (!L.build) return 'On ne bâtit pas sur les ' + landName(land) + '.';
        const b = p.build[land] || { house: null, hotel: null };
        if (c.a === 'house' && b.house != null) return 'Ce domaine a déjà son Rempart.';
        if (c.a === 'hotel' && b.house == null) return 'Il faut d\'abord un Rempart.';
        if (c.a === 'hotel' && b.hotel != null) return 'Ce domaine a déjà son Donjon.';
        p.hand.splice(p.hand.indexOf(id), 1); st.plays++;
        b[c.a] = id; p.build[land] = b;
        emit(st, { t: 'build', who: i, card: id, land, what: c.a });
        log(st, p.name + ' élève un' + (c.a === 'house' ? ' Rempart' : ' Donjon') + ' sur les ' + landName(land) + '.');
        return null;
      }
      case 'debt': {
        if (!targetOk(st, i, a.target)) return 'Choisissez le joueur à rançonner.';
        spend(); demand('pay', [a.target], { amount: 5 });
        log(st, p.name + ' exige une Rançon de 5 ' + NAMES.unit + ' de ' + st.players[a.target].name + '.');
        advance(st); return null;
      }
      case 'gift': {
        spend(); demand('pay', order(st, i, st.players.map((q, k) => k).filter(k => k !== i)), { amount: 2 });
        log(st, p.name + ' célèbre son Couronnement : chacun lui doit 2 ' + NAMES.unit + '.');
        advance(st); return null;
      }
      case 'steal': {
        if (!targetOk(st, i, a.target)) return 'Choisissez un joueur.';
        const tp = st.players[a.target], k = propIndex(tp, a.prop);
        if (k < 0) return 'Choisissez un fief de ce joueur.';
        if (complete(tp, tp.props[k].land)) return 'Un fief d\'un domaine complet ne peut pas être volé.';
        spend(); demand('steal', [a.target], { card: a.prop, land: tp.props[k].land });
        log(st, p.name + ' trame une Intrigue contre ' + tp.name + '.');
        advance(st); return null;
      }
      case 'swap': {
        if (!targetOk(st, i, a.target)) return 'Choisissez un joueur.';
        const tp = st.players[a.target], k = propIndex(tp, a.prop), m = propIndex(p, a.mine);
        if (k < 0 || m < 0) return 'Choisissez un fief chez lui et un chez vous.';
        if (complete(tp, tp.props[k].land) || complete(p, p.props[m].land)) return 'Un fief d\'un domaine complet ne s\'échange pas.';
        spend(); demand('swap', [a.target], { card: a.prop, mine: a.mine, land: tp.props[k].land, myLand: p.props[m].land });
        log(st, p.name + ' propose un Mariage forcé à ' + tp.name + '.');
        advance(st); return null;
      }
      case 'seize': {
        if (!targetOk(st, i, a.target)) return 'Choisissez un joueur.';
        if (!LAND[a.land] || !complete(st.players[a.target], a.land)) return 'Choisissez un domaine complet de ce joueur.';
        spend(); demand('seize', [a.target], { land: a.land });
        log(st, p.name + ' met le Siège devant les ' + landName(a.land) + ' de ' + st.players[a.target].name + ' !');
        advance(st); return null;
      }
      case 'no': return 'Le Veto royal se joue en réponse à une action (ou au trésor).';
      case 'double': return 'L\'Édit se joue avec un Impôt (ou au trésor).';
    }
    return 'Action inconnue.';
  }
  // Les joueurs visés répondent dans l'ordre du tour, en partant du suivant.
  const order = (st, i, ts) => ts.slice().sort((a, b) => ((a - i + st.players.length) % st.players.length) - ((b - i + st.players.length) % st.players.length));

  /* ===== Vue d'un joueur : sa main, et seulement le nombre de cartes des autres ===== */
  function view(st, me) {
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, plays: st.plays, winner: st.winner,
      deck: st.deck.length, discardTop: st.discard.length ? st.discard[st.discard.length - 1] : null, discardN: st.discard.length,
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, handN: p.hand.length,
        hand: k === me ? p.hand.slice() : null, bank: p.bank.slice(),
        props: p.props.map(x => ({ id: x.id, land: x.land })), build: JSON.parse(JSON.stringify(p.build)) })),
      pend: st.pend ? JSON.parse(JSON.stringify(st.pend)) : null,
      last: st.last, ev: (st.ev || []).slice(), log: st.log.slice(-8)
    };
  }

  /* ===== Bots =====
     Trois niveaux (opts.level 0, 1, 2) : le plus faible joue au hasard parmi les coups utiles
     et garde mal ses Vetos ; le plus fort vise le joueur le plus proche de la victoire. */
  function progress(p, land) { return Math.min(countIn(p, land), LAND[land].size) / LAND[land].size; }
  // Intérêt d'un fief de cette terre pour p (plus il approche un domaine, plus il vaut).
  function want(p, land) {
    const L = LAND[land], n = countIn(p, land);
    if (n >= L.size) return 0.2;
    const left = L.size - n;
    return (left === 1 ? 10 : left === 2 ? 4 : 2) + L.rent[L.size - 1] * 0.3 + setsOf(p) * (left === 1 ? 4 : 0);
  }
  function threat(st, k) {
    const p = st.players[k];
    let s = setsOf(p) * 10;
    LAND_IDS.forEach(l => { if (!complete(p, l)) s += progress(p, l) * 4; });
    return s + bankTotal(p) * 0.2;
  }
  function pickTarget(st, i, ks, level, R) {
    if (!ks.length) return null;
    if (level === 0) return ks[Math.floor(R() * ks.length)];
    return ks.slice().sort((a, b) => threat(st, b) - threat(st, a))[0];
  }
  // Meilleure terre pour un frontalier.
  function bestLand(p, id) {
    const c = CARDS[id];
    const opts = c.c[0] === '*' ? LAND_IDS : c.c;
    let best = null, bv = -1;
    opts.forEach(l => {
      if (c.c[0] === '*' && !countIn(p, l)) return; // une Terre libre ne commence pas seule un domaine
      const v = want(p, l);
      if (v > bv) { bv = v; best = l; }
    });
    return best;
  }
  // Paiement : écus au plus juste, puis bâtiments, puis fiefs les moins utiles.
  function botPay(p, amount) {
    const bank = p.bank.slice();
    const total = worth(bank);
    let chosen = [];
    if (total >= amount) {
      // Sous-ensemble du trésor qui couvre la somme avec le moins de surplus.
      const best = new Map([[0, []]]);
      bank.forEach(id => {
        const v = CARDS[id].v;
        Array.from(best.entries()).forEach(([s, arr]) => { const ns = s + v; if (!best.has(ns) || best.get(ns).length > arr.length + 1) best.set(ns, arr.concat(id)); });
      });
      const sums = Array.from(best.keys()).filter(s => s >= amount).sort((a, b) => a - b);
      return best.get(sums[0]);
    }
    chosen = bank.slice();
    let due = amount - total;
    const builds = [];
    LAND_IDS.forEach(l => { const b = p.build[l]; if (b) { if (b.hotel != null) builds.push(b.hotel); if (b.house != null) builds.push(b.house); } });
    for (const id of builds) { if (due <= 0) break; chosen.push(id); due -= CARDS[id].v; }
    const props = p.props.filter(x => CARDS[x.id].v > 0).slice().sort((a, b) => (want(p, a.land) * (complete(p, a.land) ? 3 : 1) - CARDS[a.id].v * 0.5)
      - (want(p, b.land) * (complete(p, b.land) ? 3 : 1) - CARDS[b.id].v * 0.5));
    for (const x of props) { if (due <= 0) break; chosen.push(x.id); due -= CARDS[x.id].v; }
    if (due > 0) return payables(p);
    return chosen;
  }

  function botRespond(st, i, opts, R) {
    const P = st.pend, p = st.players[i], level = opts.level == null ? 1 : opts.level;
    const no = p.hand.find(id => CARDS[id].a === 'no');
    const careless = level === 0 && R() < 0.5;
    if (P.chain % 2 === 1) {
      // On nous oppose un Veto : on surenchérit si l'enjeu en vaut la peine.
      const tp = st.players[P.targets[0]];
      const big = P.kind === 'seize' || (P.kind === 'pay' && Math.min(P.amount, worth(payables(tp))) >= 5)
        || ((P.kind === 'steal' || P.kind === 'swap') && want(p, P.land) >= 10);
      return no && big && !careless ? { t: 'no', card: no } : { t: 'accept' };
    }
    if (no && !careless) {
      let use = false;
      if (P.kind === 'seize') use = true;
      else if (P.kind === 'steal' || P.kind === 'swap') use = countIn(p, P.land) >= LAND[P.land].size - 1 || level === 2;
      else if (P.kind === 'pay') {
        const give = botPay(p, P.amount);
        const losesProps = give.some(id => propIndex(p, id) >= 0);
        use = losesProps || P.amount >= (level === 2 ? 4 : 6);
      }
      if (use) return { t: 'no', card: no };
    }
    if (P.kind === 'pay') return { t: 'pay', cards: botPay(p, P.amount) };
    return { t: 'accept' };
  }

  function botTurn(st, i, opts, R) {
    const p = st.players[i], level = opts.level == null ? 1 : opts.level;
    const others = st.players.map((q, k) => k).filter(k => k !== i);
    const hand = p.hand.map(id => CARDS[id]);
    const left = PLAYS - st.plays;
    const skip = () => level === 0 && R() < 0.3;
    const end = () => {
      const extra = p.hand.length - HAND_MAX;
      if (extra <= 0) return { t: 'end' };
      // On jette d'abord ce qui sert le moins : petites actions, puis petits écus. Jamais un Veto ni un fief si possible.
      const score = id => { const c = CARDS[id]; return c.a === 'no' ? 100 : c.k === 'prop' || c.k === 'wild' ? 50 + c.v : c.a === 'seize' ? 60 : c.v + (c.k === 'action' ? 2 : 0); };
      return { t: 'end', discard: p.hand.slice().sort((a, b) => score(a) - score(b)).slice(0, extra) };
    };

    // Déplacements gratuits d'un frontalier qui achèvent un domaine.
    for (const x of p.props) {
      if (!isWild(x.id) || complete(p, x.land)) continue;
      const c = CARDS[x.id];
      const opts2 = c.c[0] === '*' ? LAND_IDS : c.c;
      const to = opts2.find(l => l !== x.land && !complete(p, l) && countIn(p, l) + 1 >= LAND[l].size && countIn(p, l) > 0);
      if (to) return { t: 'move', card: x.id, land: to };
    }
    if (left <= 0) return end();

    const find = a => p.hand.find(id => CARDS[id].a === a);
    // 1. Récolte d'abord : plus de choix ensuite.
    const dr = find('draw');
    if (dr != null && left >= 2 && !skip()) return { t: 'play', card: dr };
    // 2. Siège sur un domaine complet.
    const sz = find('seize');
    if (sz != null && !skip()) {
      let best = null;
      others.forEach(k => completeLands(st.players[k]).forEach(l => {
        const v = LAND[l].rent[LAND[l].size - 1] + (complete(p, l) ? -5 : 10) + setsOf(st.players[k]) * 3;
        if (!best || v > best.v) best = { k, l, v };
      }));
      if (best && best.v > 0) return { t: 'play', card: sz, target: best.k, land: best.l };
    }
    // 3. Poser ses fiefs (ceux qui achèvent un domaine en premier).
    const props = p.hand.filter(id => CARDS[id].k === 'prop' || CARDS[id].k === 'wild').map(id => {
      const land = CARDS[id].k === 'prop' ? CARDS[id].c[0] : bestLand(p, id);
      return { id, land, v: land ? want(p, land) : -1 };
    }).filter(o => o.land).sort((a, b) => b.v - a.v);
    if (props.length) return { t: 'prop', card: props[0].id, land: props[0].land };
    // 4. Intrigue : un fief qui nous rapproche d'un domaine.
    const sl = find('steal');
    if (sl != null && !skip()) {
      let best = null;
      others.forEach(k => st.players[k].props.forEach(x => {
        if (complete(st.players[k], x.land)) return;
        const v = want(p, x.land) + (level === 2 ? threat(st, k) * 0.05 : 0);
        if (!best || v > best.v) best = { k, id: x.id, v };
      }));
      if (best && best.v >= (level === 0 ? 0 : 4)) return { t: 'play', card: sl, target: best.k, prop: best.id };
    }
    // 5. Mariage : donner un fief isolé contre un fief utile.
    const sw = find('swap');
    if (sw != null && level > 0) {
      const mine = p.props.filter(x => !complete(p, x.land)).sort((a, b) => want(p, b.land) - want(p, a.land)).reverse()[0];
      if (mine) {
        let best = null;
        others.forEach(k => st.players[k].props.forEach(x => {
          if (complete(st.players[k], x.land) || x.land === mine.land) return;
          const v = want(p, x.land) - want(p, mine.land);
          if (!best || v > best.v) best = { k, id: x.id, v };
        }));
        if (best && best.v >= 5) return { t: 'play', card: sw, target: best.k, prop: best.id, mine: mine.id };
      }
    }
    // 6. Impôts.
    const rents = p.hand.filter(id => CARDS[id].k === 'rent');
    if (rents.length && !skip()) {
      let best = null;
      rents.forEach(id => {
        const c = CARDS[id];
        (c.c[0] === '*' ? LAND_IDS : c.c).forEach(l => {
          const r = rentOf(p, l);
          if (!r) return;
          const victims = c.c[0] === '*' ? [pickTarget(st, i, others.filter(k => payables(st.players[k]).length), level, R)].filter(k => k != null) : others;
          const gain = victims.reduce((s, k) => s + Math.min(r, worth(payables(st.players[k]))), 0);
          if (!best || gain > best.gain) best = { id, l, gain, target: c.c[0] === '*' ? victims[0] : undefined, r };
        });
      });
      if (best && best.gain >= 2) {
        const dbls = p.hand.filter(id => CARDS[id].a === 'double').slice(0, left - 1);
        const use = best.r >= 3 && level > 0 ? dbls : [];
        const a = { t: 'play', card: best.id, land: best.l, dbl: use };
        if (best.target != null) a.target = best.target;
        if (CARDS[best.id].c[0] !== '*' || best.target != null) return a;
      }
    }
    // 7. Rançon et Couronnement.
    const db = find('debt');
    if (db != null && !skip()) {
      const ks = others.filter(k => worth(payables(st.players[k])) >= 3);
      const t = pickTarget(st, i, ks, level, R);
      if (t != null) return { t: 'play', card: db, target: t };
    }
    const gf = find('gift');
    if (gf != null && others.some(k => worth(payables(st.players[k])) >= 1) && !skip()) return { t: 'play', card: gf };
    // 8. Bâtir.
    const hs = find('house'), ht = find('hotel');
    for (const l of completeLands(p)) {
      if (!LAND[l].build) continue;
      const b = p.build[l] || {};
      if (hs != null && b.house == null) return { t: 'play', card: hs, land: l };
      if (ht != null && b.house != null && b.hotel == null) return { t: 'play', card: ht, land: l };
    }
    if (dr != null) return { t: 'play', card: dr };
    // 9. Trésor : écus toujours, actions inutiles si le trésor est maigre.
    const money = p.hand.filter(id => CARDS[id].k === 'money').sort((a, b) => CARDS[b].v - CARDS[a].v);
    if (money.length) return { t: 'bank', card: money[0] };
    const spare = p.hand.filter(id => {
      const c = CARDS[id];
      if (c.k === 'prop' || c.k === 'wild' || c.a === 'no') return false;
      // Un impôt sans terre à imposer, ou quand le trésor est presque vide, part en écus.
      if (c.k === 'rent') return !(c.c[0] === '*' ? LAND_IDS : c.c).some(l => countIn(p, l)) || bankTotal(p) < 3;
      if (c.a === 'double') return true;
      if (c.a === 'house' || c.a === 'hotel') return !completeLands(p).some(l => LAND[l].build);
      return bankTotal(p) < 6 && c.v <= 3;
    }).sort((a, b) => CARDS[b].v - CARDS[a].v);
    if (spare.length && (bankTotal(p) < 8 || p.hand.length > HAND_MAX)) return { t: 'bank', card: spare[0] };
    return end();
  }

  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    if (st.phase !== 'play') return null;
    if (st.pend) return responder(st) === i ? botRespond(st, i, opts, R) : null;
    if (st.turn !== i) return null;
    return botTurn(st, i, opts, R);
  }
  // Joueur qui doit agir maintenant (réponse en cours ou joueur du tour).
  const actor = st => st.phase !== 'play' ? -1 : st.pend ? responder(st) : st.turn;

  const api = { MAXP, HAND_MAX, PLAYS, WIN_SETS, HOUSE, HOTEL, LANDS, LAND, LAND_IDS, NAMES, CARDS, DECK_SIZE,
    card, canGo, isWild, landName, countIn, complete, completeLands, setsOf, rentOf, payables, worth, bankTotal,
    newGame, apply, view, responder, actor, botAction, botPay };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CouronnesEngine = api;
})(typeof window !== 'undefined' ? window : this);
