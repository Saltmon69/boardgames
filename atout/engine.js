/* Atout : moteur de Belote pur (aucun accès à la page), utilisable dans le navigateur
   (window.AtoutEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   Belote classique à 4, en deux équipes : les places 0 et 2 contre les places 1 et 3.
   - 32 cartes (du 7 à l'as dans chaque couleur). Le donneur distribue 5 cartes à chacun et
     retourne la carte suivante.
   - Enchères, en partant de la gauche du donneur. 1er tour : prendre la couleur de la carte
     retournée comme atout, ou passer. 2e tour (si tout le monde a passé) : nommer une autre
     couleur, ou passer. Si tout le monde passe encore : la donne est refaite par le joueur suivant.
   - Le preneur ramasse la carte retournée et 2 cartes, les autres en reçoivent 3 (8 chacun).
   - Jeu de la carte : le joueur à gauche du donneur entame. Il faut fournir la couleur demandée ;
     à l'atout, il faut monter (jouer plus fort que le plus fort atout du pli) si on le peut.
     Sans la couleur demandée : si son partenaire est maître du pli, on joue ce qu'on veut ;
     sinon on doit couper, et surcouper si un adversaire a déjà coupé ; si on ne peut pas
     surcouper, on doit quand même jouer atout (sous-couper). Sans atout, on se défausse.
   - Ordre et valeur à l'atout : valet 20, 9 14, as 11, 10 10, roi 4, dame 3, 8 et 7 0.
     Hors atout : as 11, 10 10, roi 4, dame 3, valet 2, 9, 8 et 7 0. Dernier pli : 10 de plus
     (dix de der). 162 points en tout.
   - Belote et rebelote : le roi et la dame d'atout dans la même main valent 20 points à
     l'équipe qui les a, annoncés automatiquement quand on les joue.
   - Contrat : l'équipe du preneur doit faire plus de points que la défense (belote comprise).
     Sinon elle est « dedans » : la défense marque 162 (plus sa belote), le preneur ne garde que
     sa belote. Égalité (litige) : la défense marque ses points, ceux du preneur sont mis de côté
     et vont à l'équipe qui gagne la donne suivante. Capot (les 8 plis) : 252 au lieu de 162.
   - Annonces (option, activée par défaut) : tierce (3 cartes qui se suivent dans une couleur,
     dans l'ordre 7 8 9 10 V D R A) 20, cinquante (4) 50, cent (5 ou plus) 100 ; carré de valets
     200, de 9 150, d'as, de 10, de rois ou de dames 100. Elles se déclarent au premier pli (ici
     automatiquement, en jouant sa première carte). Seule l'équipe qui a la meilleure annonce
     marque toutes les siennes : la plus forte en points, un carré avant une suite de même valeur,
     puis la plus haute carte, puis une suite à l'atout, puis le premier à avoir parlé. Elles
     comptent dans le contrat ; si le preneur est dedans, la défense les marque en plus de 162 ;
     l'équipe qui fait capot prend aussi celles de l'autre équipe.
   - La partie se joue jusqu'à l'objectif (1000 points par défaut).

   Cartes : identifiants 0..31. Couleur = id >> 3 (0 pique, 1 cœur, 2 carreau, 3 trèfle),
   hauteur = id & 7 (0 : 7, 1 : 8, 2 : 9, 3 : 10, 4 : valet, 5 : dame, 6 : roi, 7 : as). */
(function (root) {
  'use strict';

  const N = 4, HAND = 8, TARGETS = [500, 1000, 1500];
  const BELOTE = 20, DER = 10, CAPOT = 252, ALL = 162;
  // Annonces : points et ordre des carrés (valets, 9, puis as, 10, roi, dame).
  const ANN = { tierce: 20, cinquante: 50, cent: 100 };
  const CARRE = [[4, 200], [2, 150], [7, 100], [3, 100], [6, 100], [5, 100]];
  const SUITS = ['pique', 'coeur', 'carreau', 'trefle'];
  const SYM = ['♠', '♥', '♦', '♣'];
  const RANKS = ['7', '8', '9', '10', 'V', 'D', 'R', 'A'];
  const PT_TRUMP = [0, 0, 14, 10, 20, 3, 4, 11];
  const PT_PLAIN = [0, 0, 0, 10, 2, 3, 4, 11];
  const ORD_TRUMP = [0, 1, 6, 4, 7, 2, 3, 5];   // 7 < 8 < D < R < 10 < A < 9 < V
  const ORD_PLAIN = [0, 1, 2, 6, 3, 4, 5, 7];   // 7 < 8 < 9 < V < D < R < 10 < A
  const NAMES = {
    game: 'Atout',
    suits: ['Pique', 'Cœur', 'Carreau', 'Trèfle'],
    ann: { tierce: 'Tierce', cinquante: 'Cinquante', cent: 'Cent', carre: 'Carré' },
    carre: { 4: 'de valets', 2: 'de 9', 7: 'd\'as', 3: 'de 10', 6: 'de rois', 5: 'de dames' },
    ranks: ['7', '8', '9', '10', 'Valet', 'Dame', 'Roi', 'As'],
    bots: ['Marcel', 'Josette', 'Raymond', 'Gisèle']
  };

  const suit = c => c >> 3;
  const rank = c => c & 7;
  const team = i => i % 2;
  const pts = (c, T) => suit(c) === T ? PT_TRUMP[rank(c)] : PT_PLAIN[rank(c)];
  const ord = (c, T) => suit(c) === T ? ORD_TRUMP[rank(c)] : ORD_PLAIN[rank(c)];
  const cardName = c => NAMES.ranks[rank(c)] + ' de ' + NAMES.suits[suit(c)].toLowerCase();
  const short = c => RANKS[rank(c)] + SYM[suit(c)];

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // Tri d'une main pour l'affichage : par couleur (atout en premier), puis par force.
  function sortHand(h, T) {
    const so = s => T == null ? s : s === T ? -1 : s;
    return h.slice().sort((a, b) => so(suit(a)) - so(suit(b)) || ord(b, T) - ord(a, T));
  }

  /* ===== Le pli ===== */
  // Force d'une carte dans un pli : atout > couleur demandée > le reste (-1).
  function power(c, T, led) { return suit(c) === T ? 100 + ORD_TRUMP[rank(c)] : suit(c) === led ? ORD_PLAIN[rank(c)] : -1; }
  // Place (dans le pli) de la carte maîtresse.
  function bestIdx(trick, T) {
    if (!trick.length) return -1;
    const led = suit(trick[0].card);
    let b = 0;
    trick.forEach((e, k) => { if (power(e.card, T, led) > power(trick[b].card, T, led)) b = k; });
    return b;
  }
  // Cartes que le joueur i peut jouer. Marche aussi sur une vue (main du joueur, pli en cours, atout).
  function legal(hand, trick, T, i) {
    if (!trick.length) return hand.slice();
    const led = suit(trick[0].card);
    const follow = hand.filter(c => suit(c) === led);
    const topTrump = Math.max(-1, ...trick.filter(e => suit(e.card) === T).map(e => ORD_TRUMP[rank(e.card)]));
    if (led === T) {
      if (!follow.length) return hand.slice();
      const up = follow.filter(c => ORD_TRUMP[rank(c)] > topTrump);
      return up.length ? up : follow;
    }
    if (follow.length) return follow;
    const trumps = hand.filter(c => suit(c) === T);
    const b = trick[bestIdx(trick, T)];
    if (team(b.who) === team(i)) return hand.slice();       // partenaire maître : libre
    if (!trumps.length) return hand.slice();
    const over = trumps.filter(c => ORD_TRUMP[rank(c)] > topTrump);
    return over.length ? over : trumps;                      // surcouper, sinon sous-couper
  }
  function whyNot(hand, trick, T, i, c) {
    if (!hand.includes(c)) return 'Cette carte n\'est pas dans votre main.';
    if (legal(hand, trick, T, i).includes(c)) return null;
    const led = suit(trick[0].card);
    if (hand.some(x => suit(x) === led)) return led === T ? 'À l\'atout, il faut monter si vous le pouvez.' : 'Il faut fournir à ' + NAMES.suits[led].toLowerCase() + '.';
    const top = Math.max(-1, ...trick.filter(e => suit(e.card) === T).map(e => ORD_TRUMP[rank(e.card)]));
    if (top >= 0 && hand.some(x => suit(x) === T && ORD_TRUMP[rank(x)] > top)) return 'Il faut surcouper.';
    return 'Il faut couper (atout ' + NAMES.suits[T].toLowerCase() + ').';
  }

  /* ===== Annonces ===== */
  // Annonces d'une main de 8 cartes : [{ k, pts, top, suit, cards }].
  // top : hauteur de la plus haute carte (ordre naturel 7..A, ou rang du carré dans CARRE, inversé).
  function annoncesOf(hand) {
    const out = [];
    for (let s = 0; s < 4; s++) {
      let r = 0;
      while (r < 8) {
        if (!hand.includes(s * 8 + r)) { r++; continue; }
        let e = r;
        while (e + 1 < 8 && hand.includes(s * 8 + e + 1)) e++;
        const L = e - r + 1;
        const run = (a, b, k) => out.push({ k, pts: ANN[k], top: b, suit: s, cards: [...Array(b - a + 1).keys()].map(x => s * 8 + a + x) });
        // 8 de suite : cent + tierce.
        if (L >= 5) { run(L === 8 ? e - 4 : r, e, 'cent'); if (L === 8) run(r, r + 2, 'tierce'); }
        else if (L === 4) run(r, e, 'cinquante');
        else if (L === 3) run(r, e, 'tierce');
        r = e + 1;
      }
    }
    CARRE.forEach(([rk, pts], k) => {
      const cards = [0, 1, 2, 3].map(s => s * 8 + rk);
      if (cards.every(c => hand.includes(c))) out.push({ k: 'carre', pts, top: 10 - k, rank: rk, suit: null, cards });
    });
    return out;
  }
  const annName = a => NAMES.ann[a.k] + (a.k === 'carre' ? ' ' + NAMES.carre[a.rank] : ' à ' + NAMES.suits[a.suit].toLowerCase());
  // Comparaison de deux annonces (> 0 si a est meilleure que b).
  function annCmp(a, b, T) {
    return (a.pts - b.pts) || ((a.k === 'carre') - (b.k === 'carre')) || (a.top - b.top)
      || ((a.suit === T) - (b.suit === T));
  }
  // Après le premier pli : l'équipe qui a la meilleure annonce marque toutes les siennes.
  function resolveAnn(st) {
    const first = (st.dealer + 1) % N;
    let best = null, bw = null;
    for (let d = 0; d < N; d++) {
      const k = (first + d) % N;
      for (const a of st.ann[k]) if (!best || annCmp(a, best, st.trump) > 0) { best = a; bw = k; }
    }
    if (!best) { st.annRes = { team: null, pts: 0, list: [] }; return; }
    const t = team(bw);
    const list = [];
    [t, t + 2].forEach(k => st.ann[k].forEach(a => list.push({ who: k, k: a.k, pts: a.pts, name: annName(a), cards: a.cards.slice() })));
    st.annRes = { team: t, pts: list.reduce((x, a) => x + a.pts, 0), list };
    emit(st, { t: 'ann', team: t, pts: st.annRes.pts, list });
    log(st, st.players[t].name + ' et ' + st.players[t + 2].name + ' marquent leurs annonces : ' + list.map(a => a.name).join(', ') + ' (' + st.annRes.pts + ').');
  }

  // Événements récents (numérotés) : l'interface les rejoue en animations.
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    (st.ev || (st.ev = [])).push(e);
    if (st.ev.length > 24) st.ev.splice(0, st.ev.length - 24);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 40) st.log.splice(0, st.log.length - 40); }

  /* ===== Partie =====
     players : jusqu'à 4 ({ name, bot, pid }) ; les places libres sont prises par des bots.
     opts.pair : place (1, 2 ou 3, dans l'ordre reçu) du partenaire du premier joueur. */
  function newGame(players, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    let ps = players.slice(0, N).map(p => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null }));
    const used = new Set(ps.map(p => p.name));
    for (const b of NAMES.bots) { if (ps.length >= N) break; if (!used.has(b)) ps.push({ name: b, bot: true, pid: null }); }
    while (ps.length < N) ps.push({ name: 'Bot ' + (ps.length + 1), bot: true, pid: null });
    const pair = [1, 2, 3].includes(opts.pair) ? opts.pair : 2;
    if (pair !== 2) { const rest = [1, 2, 3].filter(k => k !== pair); ps = [ps[0], ps[rest[0]], ps[pair], ps[rest[1]]]; }
    const st = {
      ver: 0, phase: 'bid', deal: 0, target: TARGETS.includes(opts.target) ? opts.target : 1000, annOn: opts.ann !== false,
      dealer: Math.floor(R() * N),
      players: ps.map(p => Object.assign(p, { sub: false, hand: [] })),
      totals: [0, 0], pot: 0, potFrom: null, deck: [], turned: null, bid: null, trump: null, taker: null,
      turn: 0, trick: [], lastTrick: null, tricks: [0, 0], cardPts: [0, 0], played: [], won: [[], []],
      beloteBy: null, belote: 0, ann: [[], [], [], []], annSaid: [false, false, false, false], annRes: null,
      res: null, winner: null, places: null, history: [],
      last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    st.dealer = (st.dealer + N - 1) % N;   // newDeal passe au donneur suivant
    newDeal(st, R);
    return st;
  }

  function newDeal(st, rng) {
    st.deal++;
    st.dealer = (st.dealer + 1) % N;
    st.deck = shuffle([...Array(32).keys()], rng);
    st.players.forEach(p => { p.hand = []; });
    // 3 cartes puis 2 à chacun, en partant de la gauche du donneur.
    for (const k of [3, 2]) for (let j = 1; j <= N; j++) { const p = st.players[(st.dealer + j) % N]; for (let x = 0; x < k; x++) p.hand.push(st.deck.pop()); }
    st.turned = st.deck.pop();
    st.bid = { round: 1, turn: (st.dealer + 1) % N, passes: 0, said: [null, null, null, null] };
    st.trump = null; st.taker = null; st.trick = []; st.lastTrick = null; st.tricks = [0, 0]; st.cardPts = [0, 0];
    st.played = []; st.won = [[], []]; st.beloteBy = null; st.belote = 0; st.res = null;
    st.ann = [[], [], [], []]; st.annSaid = [false, false, false, false]; st.annRes = null;
    st.phase = 'bid';
    emit(st, { t: 'deal', dealer: st.dealer, turned: st.turned, deal: st.deal });
    log(st, 'Donne ' + st.deal + ' : ' + st.players[st.dealer].name + ' distribue et retourne le ' + cardName(st.turned) + '.');
  }

  // Le preneur est connu : fin de la distribution, puis le jeu de la carte commence.
  function take(st, i, T) {
    st.taker = i; st.trump = T; st.bid = null;
    const tk = st.players[i];
    tk.hand.push(st.turned);
    for (let x = 0; x < 2; x++) tk.hand.push(st.deck.pop());
    for (let j = 1; j <= N; j++) { const k = (st.dealer + j) % N; if (k === i) continue; for (let x = 0; x < 3; x++) st.players[k].hand.push(st.deck.pop()); }
    const K = T * 8 + 6, Q = T * 8 + 5;
    st.beloteBy = st.players.findIndex(p => p.hand.includes(K) && p.hand.includes(Q));
    if (st.beloteBy < 0) st.beloteBy = null;
    if (st.annOn) st.ann = st.players.map(p => annoncesOf(p.hand));
    st.phase = 'play';
    st.turn = (st.dealer + 1) % N;
    emit(st, { t: 'take', who: i, trump: T, turned: st.turned });
    log(st, tk.name + ' prend à ' + NAMES.suits[T].toLowerCase() + '.');
  }

  function endDeal(st) {
    const att = team(st.taker), def = 1 - att;
    const bt = st.beloteBy != null ? team(st.beloteBy) : null;
    const capot = st.tricks[0] === 8 ? 0 : st.tricks[1] === 8 ? 1 : null;
    const raw = [0, 1].map(t => capot === t ? CAPOT : capot != null ? 0 : st.cardPts[t]);
    const AR = st.annRes || { team: null, pts: 0 };
    const annPts = [0, 1].map(t => AR.team === t ? AR.pts : 0);
    // Capot : l'équipe qui fait tous les plis prend aussi les annonces de l'autre.
    if (capot != null && annPts[1 - capot]) { annPts[capot] += annPts[1 - capot]; annPts[1 - capot] = 0; }
    const withB = [0, 1].map(t => raw[t] + (bt === t ? BELOTE : 0) + annPts[t]);
    const sc = [0, 0];
    let result;
    if (withB[att] > withB[def]) { result = 'made'; sc[att] = withB[att]; sc[def] = withB[def]; }
    else if (withB[att] < withB[def]) {
      result = 'down';
      sc[def] = (capot === def ? CAPOT : ALL) + (bt === def ? BELOTE : 0) + annPts[0] + annPts[1];
      sc[att] = bt === att ? BELOTE : 0;
    } else { result = 'tie'; sc[def] = withB[def]; sc[att] = 0; }
    // Points mis de côté par un litige : à l'équipe qui gagne cette donne.
    const gain = result === 'made' ? att : def;
    let potWon = 0;
    if (st.pot && result !== 'tie') { potWon = st.pot; sc[gain] += st.pot; st.pot = 0; }
    if (result === 'tie') st.pot += withB[att];
    st.totals[0] += sc[0]; st.totals[1] += sc[1];
    st.res = { taker: st.taker, trump: st.trump, result, capot, belote: bt, ann: AR.team, annPts, cardPts: st.cardPts.slice(), raw, score: sc, potWon, pot: st.pot, tricks: st.tricks.slice(), totals: st.totals.slice() };
    st.history.push({ deal: st.deal, taker: st.taker, trump: st.trump, result, score: sc.slice() });
    if (st.history.length > 40) st.history.shift();
    const tk = st.players[st.taker].name;
    log(st, result === 'made' ? tk + ' et son partenaire réussissent leur contrat (' + withB[att] + ' à ' + withB[def] + ').'
      : result === 'down' ? tk + ' et son partenaire sont dedans (' + withB[att] + ' à ' + withB[def] + ').'
      : 'Litige à ' + withB[att] + ' partout : ' + withB[att] + ' points mis de côté.');
    const best = Math.max(...st.totals);
    if (best >= st.target && st.totals[0] !== st.totals[1]) {
      const w = st.totals[0] > st.totals[1] ? 0 : 1;
      st.winner = w;   // une place de l'équipe gagnante
      st.places = st.players.map((_, k) => team(k) === w ? 1 : 2);
      st.phase = 'over';
      emit(st, { t: 'over', team: w, result });
      log(st, st.players[w].name + ' et ' + st.players[w + 2].name + ' gagnent la partie (' + st.totals[w] + ' à ' + st.totals[1 - w] + ').');
    } else {
      st.phase = 'dealEnd';
      emit(st, { t: 'dealEnd', result });
    }
  }

  /* ===== Actions =====
     {t:'bid', take:true|false, suit}  enchère (suit : la couleur nommée au 2e tour)
     {t:'play', card}                  jouer une carte
     {t:'next'}                        donne suivante */
  function apply(st, i, a) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (a.t === 'next') {
      if (st.phase !== 'dealEnd') return 'La donne n\'est pas finie.';
      newDeal(st);
      st.ver++;
      return null;
    }
    if (a.t === 'bid') {
      if (st.phase !== 'bid') return 'Les enchères sont finies.';
      const B = st.bid;
      if (B.turn !== i) return 'Ce n\'est pas à vous de parler.';
      const ts = suit(st.turned);
      if (a.take === true) {
        let T = ts;
        if (B.round === 2) {
          if (!Number.isInteger(a.suit) || a.suit < 0 || a.suit > 3) return 'Choisissez une couleur.';
          if (a.suit === ts) return 'Au deuxième tour, il faut nommer une autre couleur que celle retournée.';
          T = a.suit;
        }
        B.said[i] = T;
        emit(st, { t: 'bid', who: i, take: true, suit: T, round: B.round });
        take(st, i, T);
        st.ver++;
        return null;
      }
      if (a.take !== false) return 'Prenez ou passez.';
      B.said[i] = 'pass';
      emit(st, { t: 'bid', who: i, take: false, round: B.round });
      log(st, p.name + ' passe.');
      B.passes++;
      B.turn = (i + 1) % N;
      if (B.passes >= N) {
        if (B.round === 1) { B.round = 2; B.passes = 0; B.said = [null, null, null, null]; log(st, 'Deuxième tour d\'enchères.'); emit(st, { t: 'round2' }); }
        else { emit(st, { t: 'redeal', dealer: st.dealer }); log(st, 'Tout le monde passe : on redonne.'); newDeal(st); }
      }
      st.ver++;
      return null;
    }
    if (a.t !== 'play') return 'Action inconnue.';
    if (st.phase !== 'play') return 'Ce n\'est pas le moment de jouer une carte.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    const c = a.card;
    if (!Number.isInteger(c)) return 'Carte inconnue.';
    const err = whyNot(p.hand, st.trick, st.trump, i, c);
    if (err) return err;
    p.hand.splice(p.hand.indexOf(c), 1);
    st.trick.push({ who: i, card: c });
    st.played.push(c);
    let bel = null;
    if (st.beloteBy === i && suit(c) === st.trump && (rank(c) === 5 || rank(c) === 6)) {
      st.belote++;
      bel = st.belote === 1 ? 'belote' : 'rebelote';
      log(st, p.name + ' : « ' + (bel === 'belote' ? 'Belote' : 'Rebelote') + ' ! »');
    }
    // Premier pli : chacun déclare ses annonces en jouant sa première carte.
    let ann = null;
    if (st.annOn && !st.annSaid[i] && st.tricks[0] + st.tricks[1] === 0) {
      st.annSaid[i] = true;
      if (st.ann[i].length) {
        ann = st.ann[i].map(a => ({ k: a.k, pts: a.pts, name: annName(a) }));
        log(st, p.name + ' annonce : ' + ann.map(a => NAMES.ann[a.k].toLowerCase()).join(', ') + '.');
      }
    }
    emit(st, { t: 'card', who: i, card: c, bel, ann: ann ? ann.map(a => ({ k: a.k, pts: a.pts })) : null });
    if (st.trick.length < N) { st.turn = (i + 1) % N; st.ver++; return null; }
    // Pli complet.
    const w = st.trick[bestIdx(st.trick, st.trump)].who;
    const last = st.players.every(x => !x.hand.length);
    const tp = st.trick.reduce((s, e) => s + pts(e.card, st.trump), 0) + (last ? DER : 0);
    st.cardPts[team(w)] += tp;
    st.tricks[team(w)]++;
    st.won[team(w)].push(...st.trick.map(e => e.card));
    st.lastTrick = { cards: st.trick.slice(), winner: w, pts: tp, der: last };
    st.trick = [];
    emit(st, { t: 'trick', winner: w, pts: tp, der: last, cards: st.lastTrick.cards });
    log(st, st.players[w].name + ' remporte le pli (' + tp + ' points' + (last ? ', dix de der' : '') + ').');
    if (st.annOn && !st.annRes) resolveAnn(st);
    if (last) endDeal(st);
    else st.turn = w;
    st.ver++;
    return null;
  }

  /* ===== Vue d'un joueur : sa main ; celles des autres restent cachées ===== */
  function view(st, me) {
    const B = st.bid;
    const bel = st.belote > 0 ? st.beloteBy : null;
    return {
      ver: st.ver, phase: st.phase, me, deal: st.deal, target: st.target, dealer: st.dealer, turn: st.turn,
      turned: st.turned, trump: st.trump, taker: st.taker,
      bid: B ? { round: B.round, turn: B.turn, said: B.said.slice() } : null,
      trick: st.trick.map(e => ({ who: e.who, card: e.card })),
      lastTrick: st.lastTrick ? JSON.parse(JSON.stringify(st.lastTrick)) : null,
      tricks: st.tricks.slice(), played: st.played.slice(), totals: st.totals.slice(), pot: st.pot,
      // Les points des plis se voient en fin de donne seulement (comme à table, on ne compte pas en jouant).
      belote: bel, beloteN: st.belote, annOn: !!st.annOn,
      // Annonces : ce que chacun a déclaré (le genre seulement) ; après le premier pli, celles qui comptent, cartes montrées.
      annDecl: st.players.map((_, k) => st.annSaid && st.annSaid[k] ? st.ann[k].map(a => ({ k: a.k, pts: a.pts })) : null),
      annRes: st.annRes ? JSON.parse(JSON.stringify(st.annRes)) : null,
      res: st.res ? JSON.parse(JSON.stringify(st.res)) : null, history: st.history.slice(-12),
      winner: st.winner, places: st.places ? st.places.slice() : null,
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub,
        handN: p.hand.length, hand: k === me ? sortHand(p.hand, st.trump) : null })),
      last: st.last, ev: (st.ev || []).slice(), log: st.log.slice(-8)
    };
  }

  /* ===== Bots =====
     Ils ne voient que leur propre vue. Trois niveaux (opts.level 0, 1, 2) :
     0 : prend sur une belle main seulement, joue souvent au hasard parmi les cartes permises ;
     1 : enchères raisonnées, prend les plis qu'il peut gagner à moindre coût, charge son partenaire ;
     2 : compte en plus les cartes tombées (atouts restants, cartes maîtresses) pour entamer et charger. */
  function handValue(hand, T, extra) {
    const h = extra != null ? hand.concat([extra]) : hand;
    let v = 0, nt = 0;
    const TV = [3, 3, 14, 8, 20, 5, 6, 10];
    for (const c of h) {
      if (suit(c) === T) { v += TV[rank(c)]; nt++; }
      else if (rank(c) === 7) v += 9;
      else if (rank(c) === 3) v += h.includes(suit(c) * 8 + 7) ? 5 : 2;
    }
    if (nt >= 3) v += (nt - 2) * 7;
    if (h.includes(T * 8 + 5) && h.includes(T * 8 + 6)) v += 6;
    return { v, nt, jack: h.includes(T * 8 + 4), nine: h.includes(T * 8 + 2) };
  }
  function botBid(v, i, lvl, R) {
    const me = v.players[i], ts = suit(v.turned);
    const th = lvl === 0 ? 50 : lvl === 1 ? 42 : 40;
    const ok = e => e.v + (lvl === 0 ? (R() - 0.5) * 16 : 0) >= th && (e.jack || e.nine || e.nt >= 4);
    if (v.bid.round === 1) {
      const e = handValue(me.hand, ts, v.turned);
      // Niveau 2 : un peu plus hardi quand le partenaire est le donneur (il ramasse souvent du jeu).
      const bonus = lvl >= 2 && team(v.dealer) === team(i) ? 3 : 0;
      return ok({ v: e.v + bonus, nt: e.nt, jack: e.jack, nine: e.nine }) ? { t: 'bid', take: true } : { t: 'bid', take: false };
    }
    let best = null, bv = -1;
    for (let s = 0; s < 4; s++) {
      if (s === ts) continue;
      const e = handValue(me.hand.concat([v.turned]), s);
      if (ok(e) && e.v > bv) { bv = e.v; best = s; }
    }
    return best != null ? { t: 'bid', take: true, suit: best } : { t: 'bid', take: false };
  }
  // Carte maîtresse dans sa couleur, d'après les cartes déjà tombées et sa main ?
  function isMaster(c, T, gone) {
    const s = suit(c), o = ord(c, T);
    for (let r = 0; r < 8; r++) { const x = s * 8 + r; if (x !== c && !gone.has(x) && ord(x, T) > o) return false; }
    return true;
  }
  function botPlay(v, i, lvl, R) {
    const me = v.players[i], T = v.trump, trick = v.trick;
    const L = legal(me.hand, trick, T, i);
    if (L.length === 1) return L[0];
    if (lvl === 0 && R() < 0.55) return L[Math.floor(R() * L.length)];
    const gone = new Set(lvl >= 2 ? v.played.concat(me.hand) : me.hand);
    const cheap = c => (suit(c) === T ? 60 + ord(c, T) * 4 : 0) + pts(c, T) * 3 + ord(c, T);
    const lowest = list => list.slice().sort((a, b) => cheap(a) - cheap(b))[0];
    const trumpsOut = lvl >= 2 ? 8 - v.played.filter(c => suit(c) === T).length - me.hand.filter(c => suit(c) === T).length : 8 - me.hand.filter(c => suit(c) === T).length;
    const ourTake = team(v.taker) === team(i);
    if (!trick.length) {
      const myT = L.filter(c => suit(c) === T);
      // Le camp du preneur fait tomber les atouts adverses avec ses atouts maîtres.
      if (ourTake && myT.length && trumpsOut > 0) {
        const m = myT.filter(c => lvl >= 2 ? isMaster(c, T, gone) : rank(c) === 4);
        if (m.length) return m.sort((a, b) => ord(b, T) - ord(a, T))[0];
        if (i === v.taker && myT.length >= 3) return lowest(myT);
      }
      const plain = L.filter(c => suit(c) !== T);
      const masters = plain.filter(c => lvl >= 2 ? isMaster(c, T, gone) : rank(c) === 7);
      if (masters.length) return masters.sort((a, b) => pts(b, T) - pts(a, T))[0];
      // Sinon une petite carte, de préférence dans une couleur courte (pour couper ensuite).
      if (plain.length) {
        const cnt = s => me.hand.filter(c => suit(c) === s).length;
        return plain.slice().sort((a, b) => (pts(a, T) >= 10) - (pts(b, T) >= 10) || cnt(suit(a)) - cnt(suit(b)) || cheap(a) - cheap(b))[0];
      }
      return lowest(L);
    }
    const led = suit(trick[0].card);
    const b = trick[bestIdx(trick, T)];
    const bp = power(b.card, T, led);
    const lastToPlay = trick.length === N - 1;
    const wins = L.filter(c => power(c, T, led) > bp);
    if (team(b.who) === team(i)) {
      // Partenaire maître : on le charge s'il est sûr de garder le pli.
      const sure = lastToPlay || (lvl >= 2 ? isMaster(b.card, T, new Set(v.played.concat(me.hand))) && (suit(b.card) === T || trumpsOut === 0 || trick.length === 2)
        : (suit(b.card) !== T && rank(b.card) === 7 && trick.length === 2) || (suit(b.card) === T && rank(b.card) === 4));
      const plain = L.filter(c => suit(c) !== T);
      if (sure && plain.length) return plain.sort((a, b2) => pts(b2, T) - pts(a, T) || ord(a, T) - ord(b2, T))[0];
      return lowest(plain.length ? plain : L);
    }
    if (wins.length) {
      const trickPts = trick.reduce((s, e) => s + pts(e.card, T), 0);
      if (lastToPlay) {
        // Dernier : gagner avec la carte qui rapporte le plus sans gâcher un gros atout.
        return wins.slice().sort((a, b2) => (suit(a) === T) - (suit(b2) === T) || (suit(a) === T ? ord(a, T) - ord(b2, T) : pts(b2, T) - pts(a, T)))[0];
      }
      // Pas dernier : une carte maîtresse si on en a une, sinon la moins chère qui passe (si le pli vaut le coup).
      const sureW = wins.filter(c => lvl >= 2 ? isMaster(c, T, gone) : (suit(c) === T ? rank(c) === 4 : rank(c) === 7));
      if (sureW.length) return sureW.sort((a, b2) => cheap(a) - cheap(b2))[0];
      const w = wins.slice().sort((a, b2) => cheap(a) - cheap(b2))[0];
      if (suit(w) !== T || trickPts >= 10 || lvl === 0) return w;
      return R() < 0.5 ? w : lowest(L);
    }
    return lowest(L);
  }
  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const lvl = opts.level == null ? 1 : opts.level;
    if (actor(st) !== i) return null;
    const v = view(st, i);
    if (st.phase === 'bid') return botBid(v, i, lvl, R);
    return { t: 'play', card: botPlay(v, i, lvl, R) };
  }
  // Coup de secours si le coup d'un bot est refusé.
  function fallback(st, i) {
    if (st.phase === 'bid' && st.bid.turn === i) return { t: 'bid', take: false };
    if (st.phase === 'play' && st.turn === i) return { t: 'play', card: legal(st.players[i].hand, st.trick, st.trump, i)[0] };
    return null;
  }
  // Joueur qui doit agir maintenant.
  const actor = st => st.phase === 'bid' ? st.bid.turn : st.phase === 'play' ? st.turn : -1;

  const api = { N, HAND, TARGETS, BELOTE, DER, CAPOT, ALL, ANN, CARRE, annoncesOf, annCmp, annName, SUITS, SYM, RANKS, PT_TRUMP, PT_PLAIN, NAMES,
    suit, rank, team, pts, ord, power, bestIdx, legal, whyNot, cardName, short, sortHand, handValue,
    newGame, apply, view, botAction, fallback, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AtoutEngine = api;
})(typeof window !== 'undefined' ? window : this);
