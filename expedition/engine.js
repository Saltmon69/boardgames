/* Expédition : moteur de jeu (aucun accès à la page).
   État JSON pur, actions JSON, plus les bots. Utilisable dans le navigateur
   (window.ExpeditionEngine) et dans Node (require) pour les tests. */
(function (root) {
  'use strict';

  /* ===== Cartes =====
     108 cartes : 4 couleurs × valeurs 1 à 12 × 2 exemplaires (96),
     8 Boussoles (jokers) et 4 Orages (passe-tour). Une carte = un entier 0..107. */
  const COLORS = ['Rouge', 'Bleu', 'Vert', 'Or'];
  const NCARDS = 108;
  function card(id) {
    if (id < 96) return { id, k: 'n', v: (id % 12) + 1, c: Math.floor(id / 12) % 4 };
    if (id < 104) return { id, k: 'w' };
    return { id, k: 's' };
  }
  const isWild = id => id >= 96 && id < 104;
  const isStorm = id => id >= 104;
  const val = id => (id < 96 ? (id % 12) + 1 : 0);
  const col = id => (id < 96 ? Math.floor(id / 12) % 4 : -1);
  function points(id) {
    if (isWild(id)) return 25;
    if (isStorm(id)) return 15;
    return val(id) >= 10 ? 10 : 5;
  }

  /* ===== Les 10 étapes =====
     set = n cartes de même valeur ; run = suite de n valeurs (mono : d'une seule couleur) ;
     color = n cartes d'une même couleur. */
  const STAGES = [
    [{ t: 'set', n: 3 }, { t: 'set', n: 3 }],
    [{ t: 'set', n: 3 }, { t: 'run', n: 4 }],
    [{ t: 'run', n: 5 }, { t: 'set', n: 2 }],
    [{ t: 'set', n: 4 }, { t: 'run', n: 4 }],
    [{ t: 'color', n: 6 }],
    [{ t: 'run', n: 7 }],
    [{ t: 'set', n: 4 }, { t: 'set', n: 4 }],
    [{ t: 'run', n: 4, mono: true }, { t: 'set', n: 3 }],
    [{ t: 'set', n: 5 }, { t: 'set', n: 2 }],
    [{ t: 'run', n: 9 }]
  ];
  const SET_NAMES = { 2: '1 paire', 3: '1 brelan', 4: '1 carré' };
  function reqName(r) {
    if (r.t === 'set') return SET_NAMES[r.n] || r.n + ' cartes identiques';
    if (r.t === 'color') return r.n + ' cartes d\'une couleur';
    return '1 suite de ' + r.n + (r.mono ? ' d\'une couleur' : '');
  }
  function stageName(i) {
    const reqs = STAGES[i - 1];
    if (!reqs) return '';
    if (reqs.length === 2 && reqs[0].t === 'set' && reqs[1].t === 'set' && reqs[0].n === reqs[1].n)
      return '2 ' + (reqs[0].n === 3 ? 'brelans' : reqs[0].n === 4 ? 'carrés' : 'groupes de ' + reqs[0].n);
    return reqs.map(reqName).join(' + ');
  }

  /* ===== Groupes ===== */
  // Construit un groupe posé à partir de cartes et d'une exigence, ou null si invalide.
  function makeGroup(req, ids, opts) {
    opts = opts || {};
    if (!Array.isArray(ids) || ids.length < req.n) return null;
    if (ids.some(isStorm)) return null;
    const nat = ids.filter(id => !isWild(id)), wild = ids.filter(isWild);
    if (!nat.length) return null; // au moins une vraie carte par groupe
    if (req.t === 'set') {
      const v = val(nat[0]);
      if (nat.some(id => val(id) !== v)) return null;
      return { t: 'set', v, ids: nat.concat(wild) };
    }
    if (req.t === 'color') {
      const c = col(nat[0]);
      if (nat.some(id => col(id) !== c)) return null;
      return { t: 'color', c, ids: nat.concat(wild) };
    }
    // suite
    const L = ids.length;
    if (L > 12) return null;
    let c = -1;
    if (req.mono) { c = col(nat[0]); if (nat.some(id => col(id) !== c)) return null; }
    const byV = {};
    for (const id of nat) { const v = val(id); if (byV[v] !== undefined) return null; byV[v] = id; }
    const vs = nat.map(val), lo = Math.min(...vs), hi = Math.max(...vs);
    if (hi - lo + 1 > L) return null;
    let s;
    if (opts.start !== undefined && opts.start !== null) {
      if (!Number.isInteger(opts.start)) return null;
      s = opts.start;
    }
    else { const top = Math.min(12, lo + L - 1); s = top - L + 1; }
    if (s < 1 || s + L - 1 > 12 || s > lo || s + L - 1 < hi) return null;
    const ordered = [], w = wild.slice();
    for (let p = s; p < s + L; p++) ordered.push(byV[p] !== undefined ? byV[p] : w.pop());
    return req.mono ? { t: 'run', s, mono: true, c, ids: ordered } : { t: 'run', s, ids: ordered };
  }

  // Débuts possibles d'une suite formée par ces cartes (où peuvent aller les Boussoles).
  // Liste croissante, vide si les cartes ne forment pas la suite.
  function runStarts(req, ids) {
    if (!req || req.t !== 'run' || !Array.isArray(ids)) return [];
    const out = [];
    for (let s = 1; s + ids.length - 1 <= 12; s++) if (makeGroup(req, ids, { start: s })) out.push(s);
    return out;
  }

  // Où une carte peut s'ajouter à un groupe posé : liste de 'hi' / 'lo' / 'any'.
  function hitSpots(g, id) {
    if (isStorm(id)) return [];
    const w = isWild(id);
    if (g.t === 'set') return (w || val(id) === g.v) ? ['any'] : [];
    if (g.t === 'color') return (w || col(id) === g.c) ? ['any'] : [];
    if (!w && g.mono && col(id) !== g.c) return [];
    const out = [], end = g.s + g.ids.length;
    if (end <= 12 && (w || val(id) === end)) out.push('hi');
    if (g.s > 1 && (w || val(id) === g.s - 1)) out.push('lo');
    return out;
  }
  function addToGroup(g, id, end) {
    if (g.t !== 'run') { if (isWild(id)) g.ids.push(id); else g.ids.splice(g.ids.filter(x => !isWild(x)).length, 0, id); return; }
    if (end === 'lo') { g.ids.unshift(id); g.s -= 1; } else g.ids.push(id);
  }

  /* ===== Recherche d'une pose (pour l'aide « Poser l'étape » et les bots) =====
     Renvoie une liste de groupes (ids) qui remplit les exigences avec les cartes données,
     ou null. extra = nombre de jokers imaginaires (sert à mesurer ce qui manque). */
  function findLay(hand, reqs, extra) {
    extra = extra || 0;
    const nat = hand.filter(id => !isWild(id) && !isStorm(id));
    const wilds = hand.filter(isWild);
    const used = new Set();
    const result = [];
    let fake = 0;
    const freeWilds = () => wilds.filter(id => !used.has(id));

    function candidates(r) {
      const free = nat.filter(id => !used.has(id));
      const fw = freeWilds().length + (extra - fake);
      const out = [];
      if (r.t === 'set' || r.t === 'color') {
        const key = r.t === 'set' ? val : col;
        const buckets = {};
        free.forEach(id => { (buckets[key(id)] = buckets[key(id)] || []).push(id); });
        Object.keys(buckets).sort((a, b) => buckets[b].length - buckets[a].length).forEach(k => {
          const b = buckets[k];
          const take = Math.min(b.length, r.n);
          if (take + fw >= r.n) out.push({ nat: b.slice(0, take), w: r.n - take });
        });
        return out;
      }
      const lim = 12 - r.n + 1;
      const opts = [];
      for (let s = 1; s <= lim; s++) {
        for (const c of (r.mono ? [0, 1, 2, 3] : [-1])) {
          const pick = [];
          let miss = 0;
          for (let v = s; v < s + r.n; v++) {
            const id = free.find(x => val(x) === v && (c < 0 || col(x) === c) && !pick.includes(x));
            if (id !== undefined) pick.push(id); else miss++;
          }
          if (pick.length && miss <= fw) opts.push({ nat: pick, w: miss, s });
        }
      }
      opts.sort((a, b) => a.w - b.w);
      return opts;
    }

    function rec(i) {
      if (i === reqs.length) return true;
      for (const cand of candidates(reqs[i])) {
        const fw = freeWilds();
        const realW = Math.min(fw.length, cand.w), fk = cand.w - realW;
        if (fk > extra - fake) continue;
        const ws = fw.slice(0, realW);
        cand.nat.forEach(id => used.add(id)); ws.forEach(id => used.add(id)); fake += fk;
        result.push({ ids: cand.nat.concat(ws), fake: fk, s: cand.s });
        if (rec(i + 1)) return true;
        result.pop(); cand.nat.forEach(id => used.delete(id)); ws.forEach(id => used.delete(id)); fake -= fk;
      }
      return false;
    }
    return rec(0) ? result : null;
  }
  /* Complète une pose commencée par le joueur : pins[k] = cartes qu'il a déjà mises
     dans le groupe k (elles y restent). Ajoute des cartes libres de la main et des
     Boussoles pour que chaque groupe soit valide. Renvoie [{ ids, s }] ou null. */
  function completeLay(hand, reqs, pins) {
    pins = reqs.map((r, k) => (pins && Array.isArray(pins[k]) ? pins[k] : []));
    const pinned = new Set([].concat(...pins));
    if (pins.some(P => P.some(id => isStorm(id) || !hand.includes(id)))) return null;
    const freeNat = hand.filter(id => !pinned.has(id) && !isWild(id) && !isStorm(id));
    const freeW = hand.filter(id => !pinned.has(id) && isWild(id));
    const used = new Set();
    const out = [];

    function candidates(r, P) {
      const pn = P.filter(id => !isWild(id)), pw = P.length - pn.length;
      const free = freeNat.filter(id => !used.has(id));
      const fw = freeW.filter(id => !used.has(id)).length;
      const res = [];
      if (r.t === 'set' || r.t === 'color') {
        const key = r.t === 'set' ? val : col;
        const n = Math.max(r.n, P.length);
        let keys;
        if (pn.length) {
          const k0 = key(pn[0]);
          if (pn.some(id => key(id) !== k0)) return [];
          keys = [k0];
        } else keys = [...new Set(free.map(key))];
        for (const k of keys) {
          const b = free.filter(id => key(id) === k);
          const take = Math.min(b.length, n - P.length);
          const w = n - P.length - take;
          if (w <= fw && (pn.length || take)) res.push({ add: b.slice(0, take), w });
        }
        return res.sort((a, b) => a.w - b.w);
      }
      const L = Math.max(r.n, P.length);
      if (L > 12) return [];
      const pv = pn.map(val);
      if (new Set(pv).size !== pv.length) return [];
      let colors = r.mono ? [0, 1, 2, 3] : [-1];
      if (r.mono && pn.length) {
        const c0 = col(pn[0]);
        if (pn.some(id => col(id) !== c0)) return [];
        colors = [c0];
      }
      for (let s = 1; s + L - 1 <= 12; s++) {
        if (pv.some(v => v < s || v > s + L - 1)) continue;
        for (const c of colors) {
          let add = [], miss = 0;
          for (let v = s; v < s + L; v++) {
            if (pv.includes(v)) continue;
            const id = free.find(x => val(x) === v && (c < 0 || col(x) === c));
            if (id !== undefined) add.push(id); else miss++;
          }
          let w = miss - pw;
          if (w < 0) { add = add.slice(0, add.length + w); w = 0; } // les Boussoles choisies prennent ces places
          if (w > fw || (!pn.length && !add.length)) continue;
          res.push({ add, w, s });
        }
      }
      return res.sort((a, b) => a.w - b.w);
    }

    function rec(i) {
      if (i === reqs.length) return true;
      for (const cand of candidates(reqs[i], pins[i])) {
        const ws = freeW.filter(id => !used.has(id)).slice(0, cand.w);
        const ids = pins[i].concat(cand.add, ws);
        if (!makeGroup(reqs[i], ids, { start: cand.s })) continue;
        cand.add.forEach(id => used.add(id)); ws.forEach(id => used.add(id));
        out.push({ ids, s: cand.s });
        if (rec(i + 1)) return true;
        out.pop(); cand.add.forEach(id => used.delete(id)); ws.forEach(id => used.delete(id));
      }
      return false;
    }
    return rec(0) ? out : null;
  }

  // Nombre de cartes qui manquent pour poser l'étape (0 = posable).
  function missing(hand, reqs) {
    const total = reqs.reduce((a, r) => a + r.n, 0);
    for (let k = 0; k <= total; k++) if (findLay(hand, reqs, k)) return k;
    return total;
  }

  /* ===== Partie ===== */
  function shuffle(a, rng) {
    rng = rng || Math.random;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // players : [{name, bot, pid}]
  function newGame(players, rng) {
    const st = {
      ver: 0, phase: 'play', round: 0, dealer: players.length - 1,
      players: players.map(p => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, stage: 1, score: 0, hand: [], laid: null, skip: false, finished: false })),
      deck: [], discard: [], turn: 0, step: 'draw', log: [], last: null, results: null, ranking: null
    };
    dealRound(st, rng);
    return st;
  }

  function dealRound(st, rng) {
    st.round += 1;
    st.dealer = (st.dealer + 1) % st.players.length;
    st.deck = shuffle([...Array(NCARDS).keys()], rng);
    st.players.forEach(p => { p.hand = st.deck.splice(0, 10); p.laid = null; p.skip = false; p.shield = false; });
    st.discard = [st.deck.pop()];
    st.turn = (st.dealer + 1) % st.players.length;
    st.step = 'draw';
    st.phase = 'play';
    st.results = null;
    st.last = null;
    log(st, 'Manche ' + st.round + ' : 10 cartes chacun.');
  }

  function log(st, msg) { st.log.push(msg); if (st.log.length > 30) st.log.splice(0, st.log.length - 30); }

  function removeFromHand(p, id) {
    const i = p.hand.indexOf(id);
    if (i < 0) return false;
    p.hand.splice(i, 1);
    return true;
  }

  function refillDeck(st, rng) {
    if (st.deck.length) return true;
    if (st.discard.length <= 1) return false;
    const top = st.discard.pop();
    st.deck = shuffle(st.discard, rng);
    st.discard = [top];
    log(st, 'La pioche est vide : la défausse est mélangée.');
    return true;
  }

  // Applique l'action du joueur i. Renvoie null si OK, sinon un message d'erreur.
  // L'état est modifié sur place : cloner avant si besoin.
  function apply(st, i, a, rng) {
    if (!a || typeof a !== 'object') return 'Action invalide.';
    if (a.t === 'next') {
      if (st.phase !== 'roundEnd') return 'La manche n\'est pas finie.';
      dealRound(st, rng); st.ver++; return null;
    }
    if (st.phase !== 'play') return 'La manche est finie.';
    if (i !== st.turn) return 'Ce n\'est pas votre tour.';
    const p = st.players[i];

    if (a.t === 'draw') {
      if (st.step !== 'draw') return 'Vous avez déjà pioché.';
      if (a.from === 'discard') {
        const top = st.discard[st.discard.length - 1];
        if (top === undefined) return 'La défausse est vide.';
        if (isStorm(top)) return 'On ne peut pas prendre un Orage.';
        p.hand.push(st.discard.pop());
        st.last = { who: i, t: 'take', card: top };
        log(st, p.name + ' prend la défausse.');
      } else {
        if (!refillDeck(st, rng)) { endRound(st, -1); st.ver++; return null; }
        const id = st.deck.pop();
        p.hand.push(id);
        st.last = { who: i, t: 'draw' };
        log(st, p.name + ' pioche.');
      }
      st.step = 'play'; st.ver++; return null;
    }
    if (st.step !== 'play') return 'Piochez d\'abord une carte.';

    if (a.t === 'lay') {
      if (p.laid) return 'Votre étape est déjà posée.';
      const reqs = STAGES[p.stage - 1];
      if (!Array.isArray(a.groups) || a.groups.length !== reqs.length) return 'Il faut ' + reqs.length + ' groupe(s).';
      const all = [].concat(...a.groups);
      if (new Set(all).size !== all.length || all.some(id => !p.hand.includes(id))) return 'Ces cartes ne sont pas dans votre main.';
      if (all.length >= p.hand.length) return 'Gardez au moins une carte à défausser.';
      const groups = [];
      for (let k = 0; k < reqs.length; k++) {
        const g = makeGroup(reqs[k], a.groups[k], { start: a.starts && a.starts[k] });
        if (!g) return 'Le groupe ' + (k + 1) + ' ne forme pas : ' + reqName(reqs[k]) + '.';
        groups.push(g);
      }
      all.forEach(id => removeFromHand(p, id));
      p.laid = groups;
      st.last = { who: i, t: 'lay' };
      log(st, p.name + ' pose l\'étape ' + p.stage + ' !');
      st.ver++; return null;
    }

    if (a.t === 'hit') {
      if (!p.laid) return 'Posez d\'abord votre étape.';
      if (!p.hand.includes(a.card)) return 'Carte absente de votre main.';
      if (p.hand.length <= 1) return 'Gardez une carte à défausser.';
      const owner = st.players[a.p];
      const g = owner && owner.laid && owner.laid[a.g];
      if (!g) return 'Groupe introuvable.';
      const spots = hitSpots(g, a.card);
      if (!spots.length) return 'Cette carte ne va pas sur ce groupe.';
      const end = spots.includes(a.end) ? a.end : spots[0];
      removeFromHand(p, a.card);
      addToGroup(g, a.card, end);
      st.last = { who: i, t: 'hit', p: a.p, g: a.g, card: a.card };
      log(st, p.name + ' complète un groupe de ' + (a.p === i ? 'son étape' : owner.name) + '.');
      st.ver++; return null;
    }

    if (a.t === 'discard') {
      if (!p.hand.includes(a.card)) return 'Carte absente de votre main.';
      let target = null;
      if (isStorm(a.card)) {
        const ok = stormTargets(st, i);
        if (ok.length) {
          if (!ok.includes(a.target)) return 'Choisissez qui subit l\'Orage.';
          target = a.target;
        }
      }
      removeFromHand(p, a.card);
      st.discard.push(a.card);
      p.shield = false;
      st.last = { who: i, t: 'discard', card: a.card, target };
      if (target !== null) { st.players[target].skip = true; log(st, p.name + ' envoie un Orage sur ' + st.players[target].name + '.'); }
      else log(st, p.name + ' défausse.');
      if (!p.hand.length) { endRound(st, i); st.ver++; return null; }
      nextTurn(st);
      st.ver++; return null;
    }
    return 'Action inconnue.';
  }

  function stormTargets(st, i) {
    // Un joueur déjà visé, ou qui vient de passer son tour et n'a pas encore rejoué, est protégé.
    return st.players.map((q, k) => k).filter(k => k !== i && !st.players[k].skip && !st.players[k].shield);
  }

  function nextTurn(st) {
    const n = st.players.length;
    let t = (st.turn + 1) % n;
    for (let guard = 0; guard < n * 2 && st.players[t].skip; guard++) {
      st.players[t].skip = false;
      st.players[t].shield = true;
      log(st, st.players[t].name + ' passe son tour (Orage).');
      t = (t + 1) % n;
    }
    st.turn = t; st.step = 'draw';
  }

  function endRound(st, winner) {
    st.phase = 'roundEnd';
    const res = st.players.map((p, k) => {
      const pts = p.hand.reduce((a, id) => a + points(id), 0);
      const done = !!p.laid;
      p.score += pts;
      const stageWas = p.stage;
      if (done) { if (p.stage === 10) p.finished = true; else p.stage += 1; }
      return { pts, done, stage: stageWas, out: k === winner };
    });
    st.results = { winner, res };
    log(st, winner >= 0 ? st.players[winner].name + ' n\'a plus de cartes : fin de la manche.' : 'Plus de cartes à piocher : fin de la manche.');
    if (st.players.some(p => p.finished)) {
      st.phase = 'over';
      st.ranking = ranking(st);
      log(st, st.players[st.ranking[0]].name + ' découvre la cité perdue et gagne la partie !');
    }
  }

  function ranking(st) {
    return st.players.map((p, k) => k).sort((a, b) => {
      const A = st.players[a], B = st.players[b];
      const sa = A.finished ? 11 : A.stage, sb = B.finished ? 11 : B.stage;
      return (sb - sa) || (A.score - B.score);
    });
  }

  // Ce qu'un joueur a le droit de voir : les mains des autres deviennent des nombres.
  function view(st, i) {
    const v = JSON.parse(JSON.stringify(st));
    v.me = i;
    v.deck = st.deck.length;
    v.players.forEach((p, k) => { if (k !== i && st.phase === 'play') p.hand = p.hand.length; });
    return v;
  }

  /* ===== Bots ===== */
  // Renvoie la prochaine action du bot i (l'état complet est passé, mais le bot n'utilise que sa main et le visible).
  function botAction(st, i) {
    const p = st.players[i];
    if (st.phase !== 'play' || st.turn !== i) return null;
    const reqs = STAGES[p.stage - 1];
    if (st.step === 'draw') {
      const top = st.discard[st.discard.length - 1];
      if (top !== undefined && !isStorm(top)) {
        if (isWild(top)) return { t: 'draw', from: 'discard' };
        if (p.laid) { if (canHitAnywhere(st, top)) return { t: 'draw', from: 'discard' }; }
        else {
          const now = missing(p.hand, reqs);
          const after = bestDiscard(st, i, p.hand.concat(top), reqs).m;
          if (after < now) return { t: 'draw', from: 'discard' };
        }
      }
      return { t: 'draw', from: 'deck' };
    }
    if (!p.laid) {
      const lay = findLay(p.hand, reqs, 0);
      if (lay && lay.reduce((a, g) => a + g.ids.length, 0) < p.hand.length)
        return { t: 'lay', groups: lay.map(g => g.ids), starts: lay.map(g => g.s) };
    } else {
      for (const id of p.hand) {
        if (p.hand.length <= 1) break;
        if (isStorm(id)) continue;
        const spot = firstHit(st, id);
        if (spot) return { t: 'hit', card: id, p: spot.p, g: spot.g, end: spot.end };
      }
    }
    const d = bestDiscard(st, i, p.hand, reqs);
    const a = { t: 'discard', card: d.card };
    if (isStorm(d.card)) {
      const ok = stormTargets(st, i);
      if (ok.length) a.target = ok.sort((x, y) => threat(st, y) - threat(st, x))[0];
    }
    return a;
  }
  function threat(st, k) { const q = st.players[k]; return q.stage * 20 + (q.laid ? 15 : 0) - (Array.isArray(q.hand) ? q.hand.length : q.hand); }
  function firstHit(st, id) {
    for (let k = 0; k < st.players.length; k++) {
      const laid = st.players[k].laid; if (!laid) continue;
      for (let g = 0; g < laid.length; g++) { const s = hitSpots(laid[g], id); if (s.length) return { p: k, g, end: s[0] }; }
    }
    return null;
  }
  const canHitAnywhere = (st, id) => !!firstHit(st, id);
  // Choisit la carte à défausser : celle qui laisse la main la plus proche de l'étape.
  function bestDiscard(st, i, hand, reqs) {
    const p = st.players[i];
    const storm = hand.find(isStorm);
    if (storm !== undefined && stormTargets(st, i).length) return { card: storm, m: p.laid ? 0 : missing(hand.filter(x => x !== storm), reqs) };
    let best = null;
    const seen = new Set();
    for (const id of hand) {
      const key = isWild(id) ? 'w' : isStorm(id) ? 's' : id % 96 % 12 + '-' + col(id);
      if (seen.has(key)) continue; seen.add(key);
      const rest = hand.slice(); rest.splice(rest.indexOf(id), 1);
      let m, useful = 0;
      if (p.laid) { m = 0; useful = (isWild(id) ? 100 : 0) + (canHitAnywhere(st, id) ? 50 : 0); }
      else { m = missing(rest, reqs); useful = isWild(id) ? 100 : 0; }
      const sc = m * 1000 + useful - points(id);
      if (!best || sc < best.sc) best = { card: id, m, sc };
    }
    return best;
  }

  const api = { COLORS, STAGES, NCARDS, card, isWild, isStorm, val, col, points, reqName, stageName,
    makeGroup, runStarts, hitSpots, findLay, completeLay, missing, newGame, dealRound, apply, view, botAction, stormTargets, ranking, shuffle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ExpeditionEngine = api;
})(typeof window !== 'undefined' ? window : this);
