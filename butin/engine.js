/* Butin : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.ButinEngine) comme dans Node (require).

   Chaque joueur remplit une feuille de 13 cases en 13 tours. À son tour, il lance 5 dés
   jusqu'à 3 fois, en gardant ceux qu'il veut entre deux lancers, puis inscrit le résultat
   dans une case libre (0 si la combinaison n'y est pas). Le plus gros butin gagne.

   Cases (identifiants) :
     u1..u6   : somme des dés de cette valeur. Prime de 35 si la somme des six cases atteint 63.
     trio     : au moins 3 dés identiques, somme des 5 dés.
     mutin    : au moins 4 dés identiques, somme des 5 dés.
     abordage : 3 identiques + 2 identiques (autre valeur), 25.
     petite   : suite de 4, 30.
     grande   : suite de 5, 40.
     kraken   : 5 dés identiques, 50.
     fortune  : n'importe quoi, somme des 5 dés.
   Un nouveau Kraken alors que la case Kraken vaut déjà 50 rapporte 100 de plus. Si la case
   de cette valeur en haut de la feuille est déjà remplie, il sert de joker : Abordage,
   Petite et Grande traversée comptent alors leur valeur pleine. */
(function (root) {
  'use strict';

  const UPPER = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'];
  const LOWER = ['trio', 'mutin', 'abordage', 'petite', 'grande', 'kraken', 'fortune'];
  const CATS = UPPER.concat(LOWER);
  const BONUS_AT = 63, BONUS = 35, KRAKEN_BONUS = 100;
  const NDICE = 5, MAXROLLS = 3, MAXP = 6;

  function rngDefault() { return Math.random(); }
  const d6 = rng => 1 + Math.floor((rng || rngDefault)() * 6);

  const counts = dice => { const c = [0, 0, 0, 0, 0, 0, 0]; dice.forEach(d => { c[d]++; }); return c; };
  const sum = dice => dice.reduce((s, d) => s + d, 0);
  const isKraken = c => c.some(n => n === 5);
  function hasRun(c, len) {
    let run = 0;
    for (let f = 1; f <= 6; f++) { run = c[f] ? run + 1 : 0; if (run >= len) return true; }
    return false;
  }

  // Points que vaudraient les dés dans la case cat, pour la feuille card (sans le bonus Kraken).
  function scoreFor(cat, dice, card) {
    const c = counts(dice), s = sum(dice);
    const k = isKraken(c);
    const face = k ? dice[0] : 0;
    // Joker : Kraken déjà inscrit (même à 0) et case du haut de cette valeur remplie.
    const joker = k && card && card.kraken !== null && card['u' + face] !== null;
    switch (cat) {
      case 'u1': case 'u2': case 'u3': case 'u4': case 'u5': case 'u6': {
        const f = +cat[1]; return c[f] * f;
      }
      case 'trio': return c.some(n => n >= 3) ? s : 0;
      case 'mutin': return c.some(n => n >= 4) ? s : 0;
      case 'abordage': return joker || (c.includes(3) && c.includes(2)) ? 25 : 0;
      case 'petite': return joker || hasRun(c, 4) ? 30 : 0;
      case 'grande': return joker || hasRun(c, 5) ? 40 : 0;
      case 'kraken': return k ? 50 : 0;
      case 'fortune': return s;
    }
    return 0;
  }
  // Bonus Kraken si l'on inscrit ces dés (quelle que soit la case).
  const krakenBonusFor = (dice, card) => isKraken(counts(dice)) && card.kraken === 50 ? KRAKEN_BONUS : 0;

  function upperSum(card) { return UPPER.reduce((s, k) => s + (card[k] || 0), 0); }
  function totals(p) {
    const up = upperSum(p.card);
    const bonus = up >= BONUS_AT ? BONUS : 0;
    const low = LOWER.reduce((s, k) => s + (p.card[k] || 0), 0);
    return { up, bonus, low, kb: p.kb, total: up + bonus + low + p.kb };
  }
  const filled = p => CATS.filter(k => p.card[k] !== null).length;
  const emptyCard = () => { const c = {}; CATS.forEach(k => { c[k] = null; }); return c; };

  function log(st, s) { st.log.push(s); if (st.log.length > 30) st.log.splice(0, st.log.length - 30); }

  function newGame(players, opts, rng) {
    opts = opts || {};
    const st = {
      ver: 0, phase: 'play', round: 1,
      players: players.slice(0, MAXP).map(p => ({ name: String(p.name || 'Pirate').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false, card: emptyCard(), kb: 0 })),
      turn: 0, dice: [1, 1, 1, 1, 1], held: [false, false, false, false, false], rolls: 0,
      last: { t: 'start' }, ranking: null, log: []
    };
    // On tire au sort qui commence.
    st.turn = Math.floor((rng || rngDefault)() * st.players.length);
    log(st, st.players[st.turn].name + ' ouvre la partie.');
    return st;
  }

  function ranking(st) {
    return st.players.map((p, k) => k).sort((a, b) => totals(st.players[b]).total - totals(st.players[a]).total || a - b);
  }

  const CAT_NAMES = { u1: 'Rats de cale', u2: 'Mousses', u3: 'Matelots', u4: 'Canonniers', u5: 'Officiers', u6: 'Capitaines',
    trio: 'Trio', mutin: 'Mutinerie', abordage: 'Abordage', petite: 'Petite traversée', grande: 'Grande traversée', kraken: 'Kraken', fortune: 'Fortune de mer' };

  /* Applique l'action a du joueur i. Renvoie null si tout va bien, sinon un message d'erreur.
     Actions : {t:'roll', keep:[5 booléens]} (dés gardés, ignoré au premier lancer), {t:'score', cat}. */
  function apply(st, i, a, rng) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La partie est finie.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t === 'roll') {
      if (st.rolls >= MAXROLLS) return 'Plus de lancer : inscrivez votre butin.';
      const keep = st.rolls === 0 ? [false, false, false, false, false]
        : Array.from({ length: NDICE }, (_, k) => !!(Array.isArray(a.keep) && a.keep[k]));
      if (keep.every(Boolean)) return 'Relâchez au moins un dé pour relancer.';
      const before = st.dice.slice();
      for (let k = 0; k < NDICE; k++) if (!keep[k]) st.dice[k] = d6(rng);
      st.held = keep; st.rolls++;
      st.last = { who: i, t: 'roll', keep, dice: st.dice.slice(), before, n: st.rolls, kraken: isKraken(counts(st.dice)) };
      st.ver++; return null;
    }
    if (a.t === 'score') {
      if (st.rolls < 1) return 'Lancez d\'abord les dés.';
      if (!CATS.includes(a.cat)) return 'Case inconnue.';
      if (p.card[a.cat] !== null) return 'Cette case est déjà remplie.';
      const pts = scoreFor(a.cat, st.dice, p.card);
      const kb = krakenBonusFor(st.dice, p.card);
      const upBefore = upperSum(p.card);
      p.card[a.cat] = pts; p.kb += kb;
      const bonusNow = upBefore < BONUS_AT && upperSum(p.card) >= BONUS_AT;
      st.last = { who: i, t: 'score', cat: a.cat, pts, kb, bonus: bonusNow, dice: st.dice.slice() };
      log(st, p.name + ' inscrit ' + pts + ' en ' + CAT_NAMES[a.cat] + (kb ? ' (+' + kb + ' : nouveau Kraken !)' : '') + '.');
      if (bonusNow) log(st, p.name + ' décroche la prime de l\'équipage (+' + BONUS + ') !');
      // Joueur suivant
      st.rolls = 0; st.held = [false, false, false, false, false];
      if (st.players.every(q => filled(q) === CATS.length)) {
        st.phase = 'over'; st.ranking = ranking(st);
        log(st, st.players[st.ranking[0]].name + ' rafle le plus gros butin !');
      } else {
        let n = (i + 1) % st.players.length;
        st.turn = n;
        st.round = Math.min(13, 1 + Math.min.apply(null, st.players.map(filled)));
      }
      st.ver++; return null;
    }
    return 'Action inconnue.';
  }

  // Tout est public dans Butin : la vue est une copie de l'état.
  function view(st, me) {
    return {
      ver: st.ver, phase: st.phase, round: st.round, me, turn: st.turn,
      dice: st.dice.slice(), held: st.held.slice(), rolls: st.rolls,
      players: st.players.map(p => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, card: Object.assign({}, p.card), kb: p.kb })),
      last: st.last, ranking: st.ranking, log: st.log.slice(-6)
    };
  }

  /* ===== Bots =====
     Le bot calcule l'espérance exacte sur les lancers restants. Les dés sont vus comme un
     multiensemble (252 possibilités pour 5 dés) ; la valeur finale d'un jet est la meilleure
     « utilité » d'une case libre : points obtenus moins les points qu'on espère d'habitude
     dans cette case, pour ne pas gâcher le Kraken ou la Fortune trop tôt. */
  const PAR = { u1: 2, u2: 5, u3: 8, u4: 11, u5: 14, u6: 17, trio: 17, mutin: 9, abordage: 17, petite: 22, grande: 18, kraken: 14, fortune: 22 };

  // Tables précalculées : les 252 jets de 5 dés (triés) et, pour chaque groupe de dés
  // gardés (462 multiensembles de 0 à 5 dés), les jets possibles après relance avec leur probabilité.
  const keyOf = dice => dice.slice().sort().reduce((k, d) => k * 7 + d, 0);
  const ROLLS = [], RIDX = new Map();   // jets de 5 dés
  const KEPT = [], KIDX = new Map();    // groupes gardés : { dice, trans:[[idx, p]] }
  (function build() {
    const multisets = (n, min, acc, out) => {
      if (acc.length === n) { out.push(acc.slice()); return; }
      for (let f = min; f <= 6; f++) { acc.push(f); multisets(n, f, acc, out); acc.pop(); }
    };
    const five = []; multisets(NDICE, 1, [], five);
    five.forEach(d => { RIDX.set(keyOf(d), ROLLS.length); ROLLS.push({ dice: d, keeps: [] }); });
    // Résultats d'une relance de k dés : multiensembles et probabilités.
    const OUT = [];
    for (let k = 0; k <= NDICE; k++) {
      const m = new Map(), total = Math.pow(6, k);
      const rec = arr => {
        if (arr.length === k) { const s = arr.slice().sort(); const key = s.join(''); const e = m.get(key); if (e) e.n++; else m.set(key, { dice: s, n: 1 }); return; }
        for (let f = 1; f <= 6; f++) { arr.push(f); rec(arr); arr.pop(); }
      };
      rec([]);
      OUT[k] = Array.from(m.values(), o => ({ dice: o.dice, p: o.n / total }));
    }
    for (let n = 0; n <= NDICE; n++) {
      const sets = []; multisets(n, 1, [], sets);
      sets.forEach(d => {
        const trans = OUT[NDICE - n].map(o => [RIDX.get(keyOf(d.concat(o.dice))), o.p]);
        KIDX.set(n + ':' + keyOf(d), KEPT.length); KEPT.push({ dice: d, trans });
      });
    }
    // Pour chaque jet, les groupes de dés qu'on peut garder (sans « tout garder »).
    ROLLS.forEach(r => {
      const seen = new Set();
      for (let m = 0; m < (1 << NDICE) - 1; m++) {
        const kept = []; for (let j = 0; j < NDICE; j++) if (m & (1 << j)) kept.push(r.dice[j]);
        const id = KIDX.get(kept.length + ':' + keyOf(kept));
        if (!seen.has(id)) { seen.add(id); r.keeps.push(id); }
      }
    });
  })();

  /* Évaluation pour une feuille : f[0][i] = valeur du jet i si l'on s'arrête,
     f[r][i] = valeur du jet i quand il reste r relances (meilleur choix de dés gardés). */
  function makeEval(p, opts) {
    opts = opts || {};
    const free = CATS.filter(k => p.card[k] === null);
    const up = upperSum(p.card);
    const upLeft = UPPER.filter(k => p.card[k] === null);
    // La prime est-elle encore jouable ?
    const need = BONUS_AT - up, expect = upLeft.reduce((s, k) => s + 3 * +k[1], 0);
    const bonusAlive = up < BONUS_AT && need <= expect + 8;
    const noise = opts.noise || 0;
    const jitter = {}; free.forEach(k => { jitter[k] = noise ? (Math.random() - 0.5) * noise : 0; });
    function best(dice) {
      let b = -1e9, cat = free[0];
      free.forEach(k => {
        const s = scoreFor(k, dice, p.card);
        let u = s - PAR[k] + jitter[k];
        if (k[0] === 'u' && bonusAlive) {
          u += (s - 3 * +k[1]) * 0.9;
          if (up + s >= BONUS_AT) u += 20;
        }
        if (k === 'fortune' && free.length > 1) u -= 3;
        if (u > b) { b = u; cat = k; }
      });
      return { u: b + krakenBonusFor(dice, p.card), cat };
    }
    const f = [ROLLS.map(r => best(r.dice).u)];
    const keepVal = (r, id) => { let e = 0; KEPT[id].trans.forEach(([i, pr]) => { e += pr * f[r - 1][i]; }); return e; };
    for (let r = 1; r < MAXROLLS - 1; r++) {
      f[r] = ROLLS.map((ro, i) => { let b = f[0][i]; ro.keeps.forEach(id => { const e = keepVal(r, id); if (e > b) b = e; }); return b; });
    }
    return { best, keepVal };
  }

  // opts.noise : imprécision (bots plus faibles).
  function botAction(st, i, opts) {
    if (st.phase !== 'play' || st.turn !== i) return null;
    const p = st.players[i];
    if (st.rolls === 0) return { t: 'roll', keep: [false, false, false, false, false] };
    const ev = makeEval(p, opts);
    const left = MAXROLLS - st.rolls;
    const now = ev.best(st.dice);
    if (left > 0) {
      // Meilleur groupe de dés à garder, comparé à « s'arrêter ici ».
      const ro = ROLLS[RIDX.get(keyOf(st.dice))];
      let bestId = -1, bestE = now.u + 0.01;
      ro.keeps.forEach(id => { const e = ev.keepVal(left, id); if (e > bestE) { bestE = e; bestId = id; } });
      if (bestId >= 0) {
        // Traduire le groupe gardé en positions de dés.
        const want = KEPT[bestId].dice.slice();
        const keep = st.dice.map(d => { const j = want.indexOf(d); if (j >= 0) { want.splice(j, 1); return true; } return false; });
        return { t: 'roll', keep };
      }
    }
    return { t: 'score', cat: now.cat };
  }

  const api = { UPPER, LOWER, CATS, CAT_NAMES, BONUS_AT, BONUS, KRAKEN_BONUS, NDICE, MAXROLLS, MAXP, PAR,
    counts, sum, scoreFor, krakenBonusFor, upperSum, totals, filled, newGame, apply, view, botAction, ranking, makeEval };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ButinEngine = api;
})(typeof window !== 'undefined' ? window : this);
