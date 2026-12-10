/* Néocité : moteur du jeu (pur, sans affichage).
   État JSON, actions JSON. Chargeable dans le navigateur (window.NeociteEngine) et dans Node (require).
   Rien n'est caché aux joueurs, sauf l'ordre des cartes Glitch : view() retire la pioche. */
(function (root, factory) {
  const E = factory();
  if (typeof module === 'object' && module.exports) module.exports = E;
  else root.NeociteEngine = E;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ===== Le plateau : 32 cases, 8 par côté =====
     Types : start, prop (secteur), rail (monorail), glitch (carte), tax, jail (Isolement), free (Marché noir), trace (direction l'Isolement). */
  const GROUPS = [
    { name: 'Bas-fonds',       color: '#b46cff', build: 50 },
    { name: 'Docks',           color: '#3fd2ff', build: 60 },
    { name: 'Marché nocturne', color: '#ff4fa3', build: 90 },
    { name: 'Clubs',           color: '#ff8a3d', build: 110 },
    { name: 'Labos',           color: '#ffe14d', build: 140 },
    { name: 'Médias',          color: '#3dffa2', build: 160 },
    { name: 'Sommet corpo',    color: '#4d7cff', build: 200 }
  ];
  const C = (type, name, extra) => Object.assign({ type, name }, extra || {});
  const P = (g, name, price) => C('prop', name, { g, price });
  const BOARD = [
    C('start', 'Uplink'),
    P(0, 'Ruelle des Câbles', 60),
    C('glitch', 'Glitch'),
    P(0, 'Puces & Pièces', 70),
    C('tax', 'Taxe corpo', { amount: 100 }),
    C('rail', 'Monorail Nord', { price: 200 }),
    P(1, 'Quai 9', 100),
    P(1, 'Conteneurs', 100),
    C('jail', 'Isolement'),
    P(1, 'Entrepôt froid', 120),
    P(2, 'Bazar Ramen', 140),
    C('glitch', 'Glitch'),
    P(2, 'Allée des Holos', 140),
    C('rail', 'Monorail Est', { price: 200 }),
    P(2, 'Salle d\'arcade', 160),
    P(3, 'Club Synthwave', 180),
    C('free', 'Marché noir'),
    P(3, 'Bar à implants', 180),
    C('glitch', 'Glitch'),
    P(3, 'Dôme karaoké', 200),
    P(4, 'Clinique Chrome', 220),
    C('rail', 'Monorail Sud', { price: 200 }),
    P(4, 'Labo Neurone', 220),
    P(4, 'Fonderie de puces', 240),
    C('trace', 'Traçage'),
    P(5, 'Studio Holo', 260),
    P(5, 'Forêt d\'antennes', 260),
    C('tax', 'Amende de la milice', { amount: 150 }),
    P(5, 'Data-center', 280),
    C('rail', 'Monorail Ouest', { price: 200 }),
    P(6, 'Siège Aurora', 330),
    P(6, 'Spire Zénith', 380)
  ];
  const N = BOARD.length;           // 32
  const JAIL = 8, SALARY = 200, START_CASH = 1500, JAIL_FINE = 50, MAX_LVL = 5;
  const RAIL_RENT = [0, 25, 50, 100, 200];
  // Loyers : base, puis 1 à 4 antennes, puis la tour. Calculés depuis le prix, arrondis à 5.
  const MULT = [0.1, 0.5, 1.4, 3.6, 4.8, 6];
  const r5 = x => Math.max(5, Math.round(x / 5) * 5);
  BOARD.forEach((c, i) => {
    c.i = i;
    if (c.type === 'prop') c.rents = MULT.map(m => r5(c.price * m));
  });
  const GROUP_CELLS = GROUPS.map((g, k) => BOARD.filter(c => c.g === k).map(c => c.i));
  const RAILS = BOARD.filter(c => c.type === 'rail').map(c => c.i);
  const buyable = i => BOARD[i].type === 'prop' || BOARD[i].type === 'rail';

  /* ===== Cartes Glitch ===== */
  const CARDS = [
    { k: 'gain', n: 150, text: 'Une crypto oubliée refait surface. Recevez 150 ₵.' },
    { k: 'gain', n: 100, text: 'Prime de chasseur de bugs. Recevez 100 ₵.' },
    { k: 'gain', n: 50,  text: 'Vous revendez un vieux processeur. Recevez 50 ₵.' },
    { k: 'pay',  n: 50,  text: 'Mise à jour obligatoire de vos implants. Payez 50 ₵.' },
    { k: 'pay',  n: 100, text: 'Rançongiciel ! Payez 100 ₵ pour récupérer vos données.' },
    { k: 'goto', n: 0,   text: 'Connexion directe à l\'Uplink. Avancez jusqu\'au départ.' },
    { k: 'jail', n: 0,   text: 'Votre identité est grillée. Allez directement à l\'Isolement, sans passer par l\'Uplink.' },
    { k: 'free', n: 0,   text: 'Passe-droit : un code de sortie d\'Isolement. Gardez-le jusqu\'à ce qu\'il serve.' },
    { k: 'back', n: 3,   text: 'Bug de géolocalisation. Reculez de 3 cases.' },
    { k: 'rail', n: 0,   text: 'Montez dans le monorail le plus proche. S\'il a un propriétaire, payez-lui le double.' },
    { k: 'goto', n: 15,  text: 'Soirée au Club Synthwave. Avancez jusqu\'à cette case.' },
    { k: 'goto', n: 31,  text: 'Rendez-vous au sommet : avancez jusqu\'à la Spire Zénith.' },
    { k: 'repair', n: 25, text: 'Tempête solaire : réparez vos installations. 25 ₵ par antenne, 100 ₵ par tour.' },
    { k: 'collect', n: 25, text: 'C\'est votre anniversaire de connexion. Chaque joueur vous envoie 25 ₵.' },
    { k: 'payeach', n: 25, text: 'Vous offrez une tournée de boissons synthétiques. Payez 25 ₵ à chaque joueur.' },
    { k: 'next', n: 0,   text: 'Bon plan sur le réseau : avancez jusqu\'au prochain secteur à vendre. Vous pouvez l\'acheter.' }
  ];

  /* ===== Utilitaires ===== */
  const FREE_CARD = CARDS.findIndex(c => c.k === 'free');
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const die = () => 1 + Math.floor(Math.random() * 6);
  const money = n => n.toLocaleString('fr-FR') + ' ₵';
  const alive = G => G.players.map((p, k) => k).filter(k => !G.players[k].out);

  function newGame(players, opts) {
    opts = opts || {};
    const G = {
      v: 1, ver: 0, phase: 'play', round: 1, maxRounds: opts.maxRounds || 0,
      players: players.map(p => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, cash: START_CASH, pos: 0, jail: 0, free: 0, dbl: 0, out: false })),
      owner: BOARD.map(() => -1), lvl: BOARD.map(() => 0), mort: BOARD.map(() => false),
      turn: Math.floor(Math.random() * players.length),
      step: 'roll', dice: null, again: false, debt: null, offer: null, card: null,
      deck: shuffle(CARDS.map((c, k) => k)), ev: [], log: [], ranking: null, tried: {}
    };
    G.log.push('La partie commence. ' + G.players[G.turn].name + ' joue en premier.');
    return G;
  }

  /* ===== Calculs ===== */
  const groupOwned = (G, g, k) => GROUP_CELLS[g].every(c => G.owner[c] === k);
  const railsOwned = (G, k) => RAILS.filter(c => G.owner[c] === k).length;
  function rent(G, i) {
    const c = BOARD[i], o = G.owner[i];
    if (o < 0 || G.mort[i]) return 0;
    if (c.type === 'rail') return RAIL_RENT[railsOwned(G, o)];
    if (G.lvl[i] > 0) return c.rents[G.lvl[i]];
    return c.rents[0] * (groupOwned(G, c.g, o) ? 2 : 1);
  }
  const groupBuilt = (G, g) => GROUP_CELLS[g].some(c => G.lvl[c] > 0);
  function canBuild(G, k, i) {
    const c = BOARD[i];
    if (c.type !== 'prop' || G.owner[i] !== k) return 'Ce secteur ne vous appartient pas.';
    if (!groupOwned(G, c.g, k)) return 'Il faut posséder tout le quartier ' + GROUPS[c.g].name + '.';
    if (GROUP_CELLS[c.g].some(x => G.mort[x])) return 'Un secteur du quartier est hypothéqué.';
    if (G.lvl[i] >= MAX_LVL) return 'La tour est déjà construite.';
    if (G.lvl[i] > Math.min(...GROUP_CELLS[c.g].map(x => G.lvl[x]))) return 'Construisez d\'abord sur les autres secteurs du quartier (de façon égale).';
    if (G.players[k].cash < GROUPS[c.g].build) return 'Pas assez de crédits.';
    return null;
  }
  function canSell(G, k, i) {
    const c = BOARD[i];
    if (c.type !== 'prop' || G.owner[i] !== k) return 'Ce secteur ne vous appartient pas.';
    if (G.lvl[i] <= 0) return 'Rien à démonter ici.';
    if (G.lvl[i] < Math.max(...GROUP_CELLS[c.g].map(x => G.lvl[x]))) return 'Démontez d\'abord sur les secteurs les plus équipés du quartier.';
    return null;
  }
  function canMort(G, k, i) {
    if (!buyable(i) || G.owner[i] !== k) return 'Ce secteur ne vous appartient pas.';
    if (G.mort[i]) return 'Déjà hypothéqué.';
    if (BOARD[i].type === 'prop' && groupBuilt(G, BOARD[i].g)) return 'Démontez d\'abord les constructions du quartier.';
    return null;
  }
  const mortValue = i => BOARD[i].price / 2;
  const unmortCost = i => Math.round(BOARD[i].price * 0.55);
  function canUnmort(G, k, i) {
    if (!buyable(i) || G.owner[i] !== k) return 'Ce secteur ne vous appartient pas.';
    if (!G.mort[i]) return 'Ce secteur n\'est pas hypothéqué.';
    if (G.players[k].cash < unmortCost(i)) return 'Pas assez de crédits.';
    return null;
  }
  // Ce que le joueur pourrait réunir en démontant et hypothéquant tout.
  function liquid(G, k) {
    let s = G.players[k].cash;
    BOARD.forEach((c, i) => {
      if (G.owner[i] !== k) return;
      if (c.type === 'prop') s += G.lvl[i] * GROUPS[c.g].build / 2;
      if (!G.mort[i]) s += mortValue(i);
    });
    return s;
  }
  function worth(G, k) {
    let s = G.players[k].cash;
    BOARD.forEach((c, i) => {
      if (G.owner[i] !== k) return;
      s += G.mort[i] ? c.price / 2 : c.price;
      if (c.type === 'prop') s += G.lvl[i] * GROUPS[c.g].build;
    });
    return s;
  }

  /* ===== Déroulement ===== */
  const ev = (G, e) => { G.ev.push(e); };
  const log = (G, s) => { G.log.push(s); if (G.log.length > 40) G.log.splice(0, G.log.length - 40); };
  const nm = (G, k) => G.players[k].name;

  function moveTo(G, k, to, salary) {
    const p = G.players[k], from = p.pos;
    if (salary && to < from) { p.cash += SALARY; ev(G, { t: 'salary', who: k, n: SALARY }); log(G, nm(G, k) + ' passe par l\'Uplink : +' + money(SALARY) + '.'); }
    p.pos = to;
    ev(G, { t: 'move', who: k, from, to, warp: !salary });
  }
  function sendJail(G, k) {
    const p = G.players[k];
    ev(G, { t: 'jail', who: k, from: p.pos });
    p.pos = JAIL; p.jail = 1; p.dbl = 0; G.again = false;
    log(G, nm(G, k) + ' est envoyé à l\'Isolement.');
    G.step = 'act';
  }
  function transfer(G, from, to, n) {
    if (from >= 0) G.players[from].cash -= n;
    if (to >= 0) G.players[to].cash += n;
    ev(G, { t: 'pay', who: from, to, n });
  }
  // Paiement obligatoire. S'il manque de l'argent : étape « dette ».
  function charge(G, k, to, n, why) {
    if (n <= 0) return true;
    if (G.players[k].cash >= n) { transfer(G, k, to, n); if (why) log(G, why); return true; }
    G.debt = { n, to, why: why || '' };
    G.step = 'debt';
    log(G, nm(G, k) + ' doit ' + money(n) + (to >= 0 ? ' à ' + nm(G, to) : '') + ' et doit trouver des crédits.');
    return false;
  }

  function land(G, k, dbl) {
    const p = G.players[k], i = p.pos, c = BOARD[i];
    G.step = 'act';
    if (buyable(i)) {
      const o = G.owner[i];
      if (o < 0) {
        G.step = 'buy';
      } else if (o !== k && !G.mort[i]) {
        let r = rent(G, i);
        if (dbl) r *= 2;
        ev(G, { t: 'rent', who: k, to: o, n: r, cell: i });
        charge(G, k, o, r, nm(G, k) + ' paie ' + money(r) + ' de loyer à ' + nm(G, o) + ' (' + c.name + ').');
      }
    } else if (c.type === 'tax') {
      charge(G, k, -1, c.amount, nm(G, k) + ' paie ' + c.name.toLowerCase() + ' : ' + money(c.amount) + '.');
    } else if (c.type === 'glitch') {
      drawCard(G, k);
    } else if (c.type === 'trace') {
      sendJail(G, k);
    }
  }

  function drawCard(G, k) {
    if (!G.deck.length) G.deck = shuffle(CARDS.map((c, j) => j).filter(j => !(CARDS[j].k === 'free' && G.players.some(p => p.free > 0))));
    const id = G.deck.shift();
    const cd = CARDS[id], p = G.players[k];
    G.card = { id, who: k };
    ev(G, { t: 'card', who: k, id });
    log(G, nm(G, k) + ' tire un Glitch : « ' + cd.text + ' »');
    const back = () => { if (cd.k !== 'free') G.deck.push(id); };
    switch (cd.k) {
      case 'gain': transfer(G, -1, k, cd.n); break;
      case 'pay': charge(G, k, -1, cd.n); break;
      case 'goto': moveTo(G, k, cd.n, true); back(); return land(G, k);
      case 'jail': back(); return sendJail(G, k);
      case 'free': p.free++; return;
      case 'back': moveTo(G, k, (p.pos - cd.n + N) % N, false); back(); return land(G, k);
      case 'rail': {
        let to = p.pos; do { to = (to + 1) % N; } while (BOARD[to].type !== 'rail');
        moveTo(G, k, to, true); back();
        return land(G, k, true);
      }
      case 'next': {
        let to = p.pos, n = 0;
        do { to = (to + 1) % N; n++; } while (n < N && !(buyable(to) && G.owner[to] < 0));
        back();
        if (n >= N) return;
        moveTo(G, k, to, true);
        return land(G, k);
      }
      case 'repair': {
        let s = 0;
        BOARD.forEach((c, i) => { if (G.owner[i] === k && c.type === 'prop') s += G.lvl[i] === MAX_LVL ? 100 : G.lvl[i] * cd.n; });
        back();
        return charge(G, k, -1, s);
      }
      case 'collect':
        alive(G).forEach(j => { if (j !== k) { const n = Math.min(cd.n, G.players[j].cash); if (n > 0) transfer(G, j, k, n); } });
        break;
      case 'payeach': {
        const others = alive(G).filter(j => j !== k);
        back();
        if (p.cash >= cd.n * others.length) { others.forEach(j => transfer(G, k, j, cd.n)); return; }
        G.debt = { n: cd.n * others.length, to: -2, each: cd.n, why: '' };
        G.step = 'debt';
        return;
      }
    }
    back();
  }

  function roll(G, k) {
    const p = G.players[k];
    const d = [die(), die()];
    G.dice = d;
    G.card = null;
    const dbl = d[0] === d[1], sum = d[0] + d[1];
    ev(G, { t: 'roll', who: k, d });
    if (p.jail) {
      if (dbl) {
        p.jail = 0; p.dbl = 0; G.again = false;
        log(G, nm(G, k) + ' fait un double et sort de l\'Isolement.');
      } else if (p.jail >= 3) {
        p.jail = 0; G.again = false;
        log(G, nm(G, k) + ' sort de l\'Isolement après 3 tours et paie ' + money(JAIL_FINE) + '.');
        if (!charge(G, k, -1, JAIL_FINE)) { G.debt.move = sum; return; }
      } else {
        p.jail++;
        log(G, nm(G, k) + ' (' + d[0] + '+' + d[1] + ') reste à l\'Isolement.');
        G.step = 'act'; G.again = false;
        return;
      }
      moveTo(G, k, (p.pos + sum) % N, true);
      return land(G, k);
    }
    if (dbl) {
      p.dbl++;
      if (p.dbl >= 3) { p.dbl = 0; log(G, nm(G, k) + ' fait trois doubles de suite : surchauffe !'); return sendJail(G, k); }
      G.again = true;
    } else { p.dbl = 0; G.again = false; }
    log(G, nm(G, k) + ' lance ' + d[0] + ' + ' + d[1] + (dbl ? ' (double)' : '') + '.');
    moveTo(G, k, (p.pos + sum) % N, true);
    land(G, k);
  }

  function nextTurn(G) {
    const n = G.players.length;
    let t = G.turn;
    for (let j = 0; j < n; j++) {
      t = (t + 1) % n;
      if (t === 0) G.round++;
      if (!G.players[t].out) break;
    }
    G.turn = t; G.step = 'roll'; G.again = false; G.dice = null; G.card = null;
    G.players[t].dbl = 0;
    if (G.maxRounds && G.round > G.maxRounds) return finish(G, 'time');
  }

  function finish(G, why) {
    G.phase = 'over'; G.step = 'over';
    const ks = G.players.map((p, k) => k);
    G.ranking = ks.sort((a, b) => (G.players[a].out - G.players[b].out) || (worth(G, b) - worth(G, a)) || ((G.players[b].outAt || 0) - (G.players[a].outAt || 0)));
    G.endWhy = why;
    ev(G, { t: 'over', who: G.ranking[0] });
    log(G, nm(G, G.ranking[0]) + ' contrôle Néocité !');
  }

  function bankrupt(G, k) {
    const p = G.players[k], d = G.debt || { to: -1 };
    const to = d.to >= 0 ? d.to : -1;
    BOARD.forEach((c, i) => {
      if (G.owner[i] !== k) return;
      if (c.type === 'prop' && G.lvl[i]) { p.cash += G.lvl[i] * GROUPS[c.g].build / 2; G.lvl[i] = 0; }
      if (to >= 0) { G.owner[i] = to; }
      else { G.owner[i] = -1; G.mort[i] = false; }
    });
    if (to >= 0) {
      G.players[to].cash += Math.max(0, p.cash);
      G.players[to].free += p.free;
    } else for (let j = 0; j < p.free; j++) G.deck.push(FREE_CARD);
    ev(G, { t: 'bankrupt', who: k, to });
    p.cash = 0; p.free = 0; p.out = true; p.outAt = G.ver + 1; p.jail = 0;
    G.debt = null; G.again = false;
    if (G.offer && (G.offer.from === k || G.offer.to === k)) G.offer = null;
    log(G, nm(G, k) + ' fait faillite' + (to >= 0 ? ' au profit de ' + nm(G, to) : '') + '.');
    if (alive(G).length <= 1) return finish(G, 'last');
    if (G.turn === k) nextTurn(G);
  }

  /* ===== Échanges ===== */
  function checkOffer(G, k, o) {
    if (!o || typeof o !== 'object') return 'Offre invalide.';
    const to = o.to;
    if (!Number.isInteger(to) || to === k || !G.players[to] || G.players[to].out) return 'Choisissez un autre joueur.';
    const give = o.give || {}, get = o.get || {};
    const gc = Math.floor(+give.cash || 0), tc = Math.floor(+get.cash || 0);
    if (gc < 0 || tc < 0) return 'Montant invalide.';
    if (gc > G.players[k].cash) return 'Vous n\'avez pas assez de crédits.';
    if (tc > G.players[to].cash) return nm(G, to) + ' n\'a pas assez de crédits.';
    const gcells = Array.isArray(give.cells) ? give.cells : [], tcells = Array.isArray(get.cells) ? get.cells : [];
    for (const [cells, who] of [[gcells, k], [tcells, to]]) {
      for (const i of cells) {
        if (!Number.isInteger(i) || !buyable(i) || G.owner[i] !== who) return 'Un secteur de l\'offre a changé de main.';
        if (BOARD[i].type === 'prop' && groupBuilt(G, BOARD[i].g)) return 'On n\'échange pas un secteur d\'un quartier construit.';
      }
      if (new Set(cells).size !== cells.length) return 'Offre invalide.';
    }
    if (!gcells.length && !tcells.length && !gc && !tc) return 'L\'offre est vide.';
    if (!gcells.length && !tcells.length) return 'Une offre doit contenir au moins un secteur.';
    return { from: k, to, give: { cells: gcells, cash: gc }, get: { cells: tcells, cash: tc } };
  }
  function doTrade(G, o) {
    o.give.cells.forEach(i => { G.owner[i] = o.to; });
    o.get.cells.forEach(i => { G.owner[i] = o.from; });
    if (o.give.cash) transfer(G, o.from, o.to, o.give.cash);
    if (o.get.cash) transfer(G, o.to, o.from, o.get.cash);
    ev(G, { t: 'trade', who: o.from, to: o.to, cells: o.give.cells.concat(o.get.cells) });
    log(G, nm(G, o.to) + ' accepte l\'échange de ' + nm(G, o.from) + '.');
  }

  /* ===== Qui doit jouer maintenant ===== */
  function actor(G) {
    if (G.phase !== 'play') return -1;
    if (G.offer) return G.offer.to;
    return G.turn;
  }

  /* ===== Appliquer une action. Renvoie un message d'erreur, ou null. ===== */
  function apply(G, k, a) {
    if (!a || typeof a !== 'object') return 'Action invalide.';
    if (G.phase !== 'play') return 'La partie est terminée.';
    const p = G.players[k];
    if (!p || p.out) return 'Vous ne jouez plus.';
    const old = G.ev;
    G.ev = [];
    const err = doApply(G, k, a);
    if (err) G.ev = old; else G.ver++;
    return err;
  }
  function doApply(G, k, a) {
    const p = G.players[k], t = a.t, i = a.c;
    // Réponse à une offre d'échange
    if (G.offer) {
      if (t === 'accept' || t === 'refuse') {
        if (G.offer.to !== k) return 'Cette offre ne vous est pas adressée.';
        const o = G.offer; G.offer = null;
        if (t === 'refuse') { ev(G, { t: 'refuse', who: k, to: o.from }); log(G, nm(G, k) + ' refuse l\'échange.'); return null; }
        const chk = checkOffer(G, o.from, { to: o.to, give: o.give, get: o.get });
        if (typeof chk === 'string') { log(G, 'L\'échange n\'est plus possible.'); return null; }
        doTrade(G, chk); return null;
      }
      if (t === 'cancel' && G.offer.from === k) { G.offer = null; log(G, nm(G, k) + ' retire son offre.'); return null; }
      return 'Une offre d\'échange attend une réponse.';
    }
    if (G.turn !== k) return 'Ce n\'est pas votre tour.';
    const st = G.step;
    switch (t) {
      case 'roll':
        if (st !== 'roll') return 'Vous avez déjà lancé les dés.';
        roll(G, k); return null;
      case 'payjail':
        if (st !== 'roll' || !p.jail) return 'Vous n\'êtes pas à l\'Isolement.';
        if (p.cash < JAIL_FINE) return 'Pas assez de crédits.';
        transfer(G, k, -1, JAIL_FINE); p.jail = 0;
        log(G, nm(G, k) + ' paie ' + money(JAIL_FINE) + ' et quitte l\'Isolement.'); return null;
      case 'usefree':
        if (st !== 'roll' || !p.jail) return 'Vous n\'êtes pas à l\'Isolement.';
        if (!p.free) return 'Vous n\'avez pas de passe-droit.';
        p.free--; G.deck.push(FREE_CARD);
        p.jail = 0; ev(G, { t: 'usefree', who: k });
        log(G, nm(G, k) + ' utilise un passe-droit et quitte l\'Isolement.'); return null;
      case 'buy': {
        if (st !== 'buy') return 'Rien à acheter.';
        const c = BOARD[p.pos];
        if (p.cash < c.price) return 'Pas assez de crédits.';
        transfer(G, k, -1, c.price); G.owner[p.pos] = k;
        ev(G, { t: 'buy', who: k, cell: p.pos });
        log(G, nm(G, k) + ' achète ' + c.name + ' (' + money(c.price) + ').');
        G.step = 'act'; return null;
      }
      case 'pass':
        if (st !== 'buy') return 'Rien à refuser.';
        log(G, nm(G, k) + ' n\'achète pas ' + BOARD[p.pos].name + '.');
        G.step = 'act'; return null;
      case 'build': {
        if (st !== 'roll' && st !== 'act') return 'Pas maintenant.';
        const e = Number.isInteger(i) && BOARD[i] ? canBuild(G, k, i) : 'Case invalide.'; if (e) return e;
        const c = BOARD[i]; transfer(G, k, -1, GROUPS[c.g].build); G.lvl[i]++;
        ev(G, { t: 'build', who: k, cell: i, lvl: G.lvl[i] });
        log(G, nm(G, k) + (G.lvl[i] === MAX_LVL ? ' érige une tour sur ' : ' installe une antenne sur ') + c.name + '.'); return null;
      }
      case 'sell': {
        if (st !== 'roll' && st !== 'act' && st !== 'debt') return 'Pas maintenant.';
        const e = Number.isInteger(i) && BOARD[i] ? canSell(G, k, i) : 'Case invalide.'; if (e) return e;
        const c = BOARD[i]; G.lvl[i]--; transfer(G, -1, k, GROUPS[c.g].build / 2);
        ev(G, { t: 'sell', who: k, cell: i, lvl: G.lvl[i] });
        log(G, nm(G, k) + ' démonte une construction sur ' + c.name + '.'); return null;
      }
      case 'mort': {
        if (st !== 'roll' && st !== 'act' && st !== 'debt' && st !== 'buy') return 'Pas maintenant.';
        const e = Number.isInteger(i) && BOARD[i] ? canMort(G, k, i) : 'Case invalide.'; if (e) return e;
        G.mort[i] = true; transfer(G, -1, k, mortValue(i));
        ev(G, { t: 'mort', who: k, cell: i });
        log(G, nm(G, k) + ' hypothèque ' + BOARD[i].name + ' (+' + money(mortValue(i)) + ').'); return null;
      }
      case 'unmort': {
        if (st !== 'roll' && st !== 'act') return 'Pas maintenant.';
        const e = Number.isInteger(i) && BOARD[i] ? canUnmort(G, k, i) : 'Case invalide.'; if (e) return e;
        transfer(G, k, -1, unmortCost(i)); G.mort[i] = false;
        ev(G, { t: 'unmort', who: k, cell: i });
        log(G, nm(G, k) + ' lève l\'hypothèque de ' + BOARD[i].name + '.'); return null;
      }
      case 'offer': {
        if (st !== 'roll' && st !== 'act') return 'Pas maintenant.';
        const o = checkOffer(G, k, a); if (typeof o === 'string') return o;
        G.offer = o; ev(G, { t: 'offer', who: k, to: o.to });
        log(G, nm(G, k) + ' propose un échange à ' + nm(G, o.to) + '.'); return null;
      }
      case 'pay': {
        if (st !== 'debt' || !G.debt) return 'Aucune dette.';
        const d = G.debt;
        if (p.cash < d.n) return 'Il vous manque ' + money(d.n - p.cash) + '.';
        G.debt = null; G.step = 'act';
        if (d.to === -2) alive(G).filter(j => j !== k).forEach(j => transfer(G, k, j, d.each));
        else transfer(G, k, d.to, d.n);
        log(G, nm(G, k) + ' règle sa dette de ' + money(d.n) + '.');
        if (d.move) { moveTo(G, k, (p.pos + d.move) % N, true); land(G, k); }
        return null;
      }
      case 'bankrupt':
        if (st !== 'debt') return 'Vous n\'êtes pas endetté.';
        bankrupt(G, k); return null;
      case 'end':
        if (st === 'roll') return 'Lancez d\'abord les dés.';
        if (st === 'buy') return 'Achetez ou refusez d\'abord le secteur.';
        if (st === 'debt') return 'Réglez d\'abord votre dette.';
        if (G.again && !p.jail) { G.again = false; G.step = 'roll'; G.card = null; return null; }
        nextTurn(G); return null;
    }
    return 'Action inconnue.';
  }

  /* ===== Bots ===== */
  function cellValue(G, k, i) {
    // Valeur d'un secteur pour le joueur k : plus forte s'il complète ou approche un quartier.
    const c = BOARD[i];
    if (c.type === 'rail') return c.price * (1 + 0.25 * railsOwned(G, k));
    const cells = GROUP_CELLS[c.g], mine = cells.filter(x => x !== i && G.owner[x] === k).length;
    if (mine === cells.length - 1) return c.price * 2.6;
    return c.price * (1 + 0.3 * mine);
  }
  function reserve(G) { return G.round < 4 ? 80 : 160; }
  function botAction(G, k) {
    const p = G.players[k];
    if (G.offer) {
      const o = G.offer;
      if (o.to !== k) return null;
      let score = o.give.cash - o.get.cash;
      o.give.cells.forEach(i => { score += cellValue(G, k, i); });
      o.get.cells.forEach(i => {
        score -= cellValue(G, k, i);
        const c = BOARD[i];
        if (c.type === 'prop' && GROUP_CELLS[c.g].every(x => x === i || G.owner[x] === o.from)) score -= c.price; // ne pas brader un quartier complet
      });
      if (p.cash - o.get.cash < 50) score = -1;
      return { t: score > 0 ? 'accept' : 'refuse' };
    }
    if (G.turn !== k) return null;
    const st = G.step;
    if (st === 'debt') {
      // Démonter puis hypothéquer jusqu'à pouvoir payer.
      if (p.cash >= G.debt.n) return { t: 'pay' };
      if (liquid(G, k) < G.debt.n) return { t: 'bankrupt' };
      const sell = BOARD.map(c => c.i).filter(i => !canSell(G, k, i)).sort((a, b) => GROUPS[BOARD[a].g].build - GROUPS[BOARD[b].g].build)[0];
      if (sell !== undefined) return { t: 'sell', c: sell };
      const m = BOARD.map(c => c.i).filter(i => !canMort(G, k, i)).sort((a, b) => cellValue(G, k, a) - cellValue(G, k, b))[0];
      if (m !== undefined) return { t: 'mort', c: m };
      return { t: 'bankrupt' };
    }
    if (st === 'roll') {
      if (p.jail) {
        if (p.free) return { t: 'usefree' };
        const free = BOARD.filter(c => buyable(c.i) && G.owner[c.i] < 0).length;
        if (p.cash >= 400 && free > 6) return { t: 'payjail' };
      }
      return { t: 'roll' };
    }
    if (st === 'buy') {
      const c = BOARD[p.pos];
      const v = cellValue(G, k, p.pos);
      if (p.cash >= c.price && (p.cash - c.price >= reserve(G) || v > c.price * 2)) return { t: 'buy' };
      return { t: 'pass' };
    }
    if (st === 'act') {
      // Lever une hypothèque utile si riche.
      const um = BOARD.map(c => c.i).filter(i => !canUnmort(G, k, i) && p.cash - unmortCost(i) > 500)[0];
      if (um !== undefined) return { t: 'unmort', c: um };
      // Construire sur les quartiers complets, les plus rentables d'abord.
      const b = BOARD.map(c => c.i).filter(i => !canBuild(G, k, i) && p.cash - GROUPS[BOARD[i].g].build >= reserve(G) + 60)
        .sort((x, y) => (BOARD[y].g - BOARD[x].g))[0];
      if (b !== undefined) return { t: 'build', c: b };
      // Proposer d'acheter la pièce manquante d'un quartier.
      const ask = botWish(G, k);
      if (ask) return ask;
      return { t: 'end' };
    }
    return null;
  }
  function botWish(G, k) {
    const p = G.players[k];
    for (let g = 0; g < GROUPS.length; g++) {
      const cells = GROUP_CELLS[g], mine = cells.filter(x => G.owner[x] === k);
      if (mine.length !== cells.length - 1) continue;
      const miss = cells.find(x => G.owner[x] !== k), o = G.owner[miss];
      if (o < 0 || G.players[o].out || groupBuilt(G, g)) continue;
      const key = k + ':' + miss;
      if (G.tried[key] && G.round - G.tried[key] < 5) continue;
      const price = BOARD[miss].price;
      // Ne pas donner un quartier complet à l'autre
      const cash = Math.min(p.cash - reserve(G), Math.round(price * (1.6 + Math.random() * 0.6) / 10) * 10);
      if (cash < price) continue;
      G.tried[key] = G.round;
      return { t: 'offer', to: o, give: { cells: [], cash }, get: { cells: [miss], cash: 0 } };
    }
    return null;
  }

  /* ===== Vue envoyée aux joueurs : tout sauf l'ordre de la pioche ===== */
  function view(G, me) {
    const v = JSON.parse(JSON.stringify(G));
    v.deck = G.deck.length; delete v.tried;
    v.me = me;
    return v;
  }

  return {
    BOARD, GROUPS, GROUP_CELLS, RAILS, CARDS, N, JAIL, SALARY, START_CASH, JAIL_FINE, MAX_LVL, RAIL_RENT,
    newGame, apply, botAction, actor, view, rent, worth, liquid, money, buyable,
    canBuild, canSell, canMort, canUnmort, mortValue, unmortCost, groupOwned, alive
  };
});
