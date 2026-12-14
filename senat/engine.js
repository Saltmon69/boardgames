/* Sénat : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.SenatEngine) comme dans Node (require). Aucune dépendance : il pourra tourner
   tel quel sur un serveur de jeu.

   Rome, les ides approchent. Six factions se disputent la faveur du Sénat ; chaque joueur
   est un patron qui accueille des clients dans sa maison (son « domaine »).

   Un tour :
   - on pioche 3 cartes ;
   - on les joue toutes, une par destination : une au Sénat (dans la faveur ou la disgrâce
     de sa faction), une dans son propre domaine, une dans le domaine d'un rival.
   Fin : quand la pioche est vide et que toutes les cartes sont jouées.
   Au Sénat, une faction est honorée si sa faveur pèse plus que sa disgrâce, déchue dans le
   cas contraire, neutre à égalité. Dans un domaine, chaque carte d'une faction honorée
   rapporte sa valeur, chaque carte d'une faction déchue la coûte.
   Chaque joueur a deux missions secrètes qui rapportent des points de plus si elles sont remplies.

   Cartes : { id, f:'f0'..'f5', t:'senator'|'patrician'|'sicarius'|'spy'|'guard', v:valeur }
   - Sénateur : valeur 1.
   - Patricien : valeur 2 (au Sénat comme dans un domaine).
   - Sicaire : en arrivant, élimine une carte de l'endroit où il est posé (au Sénat : n'importe
     quelle carte du Sénat ; dans un domaine : une carte de ce domaine). Facultatif.
   - Espion : posé face cachée dans un domaine (seul celui qui l'a posé le connaît), révélé à la fin.
     Au Sénat, il est posé face visible.
   - Prétorien : ne peut pas être éliminé par un sicaire.
   Le texte affiché est dans NAMES : les règles ne manipulent que des identifiants. */
(function (root) {
  'use strict';

  const MAXP = 5, HAND = 3, MISSIONS = 2;
  const FACTIONS = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5'];
  const TYPES = ['senator', 'patrician', 'sicarius', 'spy', 'guard'];
  const VALUE = { senator: 1, patrician: 2, sicarius: 1, spy: 1, guard: 1 };
  const PER_FACTION = { senator: 7, patrician: 2, sicarius: 2, spy: 1, guard: 2 };   // 14 cartes par faction
  // Taille du paquet selon le nombre de joueurs : chacun joue le même nombre de tours.
  const DECK_FOR = { 1: 60, 2: 60, 3: 72, 4: 84, 5: 75 };
  const DEST = ['senate', 'mine', 'rival'];

  const NAMES = {
    factions: { f0: 'Aigles', f1: 'Lauriers', f2: 'Tridents', f3: 'Épis', f4: 'Colonnes', f5: 'Amphores' },
    types: { senator: 'Sénateur', patrician: 'Patricien', sicarius: 'Sicaire', spy: 'Espion', guard: 'Prétorien' },
    sides: { up: 'faveur', dn: 'disgrâce' },
    dest: { senate: 'Sénat', mine: 'votre domaine', rival: 'un rival' }
  };
  const fname = f => NAMES.factions[f] || f;

  /* ===== Le paquet : 84 cartes ===== */
  const CARDS = [];
  FACTIONS.forEach(f => TYPES.forEach(t => { for (let i = 0; i < PER_FACTION[t]; i++) CARDS.push({ id: CARDS.length, f, t, v: VALUE[t] }); }));
  const card = id => CARDS[id];

  /* ===== Missions secrètes ===== */
  const MISSION_LIST = [];
  FACTIONS.forEach(f => MISSION_LIST.push({ id: 'up' + f.slice(1), k: 'up', f, pts: 3 }));
  FACTIONS.forEach(f => MISSION_LIST.push({ id: 'dn' + f.slice(1), k: 'dn', f, pts: 3 }));
  [['pat', 3], ['div', 3], ['crowd', 3], ['clean', 4], ['kill', 3], ['guard', 3]].forEach(([k, pts]) => MISSION_LIST.push({ id: k, k, pts }));
  const MISSION = {}; MISSION_LIST.forEach(m => { MISSION[m.id] = m; });
  function missionText(id) {
    const m = MISSION[id];
    if (!m) return '';
    switch (m.k) {
      case 'up': return 'Les ' + fname(m.f) + ' finissent honorés au Sénat.';
      case 'dn': return 'Les ' + fname(m.f) + ' finissent déchus au Sénat.';
      case 'pat': return 'Au moins 2 patriciens dans votre domaine.';
      case 'div': return 'Au moins 5 factions différentes dans votre domaine.';
      case 'crowd': return 'Le domaine le plus peuplé (égalité comprise).';
      case 'clean': return 'Au plus 1 carte de faction déchue dans votre domaine.';
      case 'kill': return 'Vos sicaires éliminent au moins 2 cartes.';
      case 'guard': return 'Au moins 2 prétoriens dans votre domaine.';
    }
    return '';
  }

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ===== Lecture de l'état ===== */
  // Poids d'une faction au Sénat : faveur moins disgrâce (patriciens comptés 2).
  function balance(senate, f) {
    let d = 0;
    senate.forEach(x => { const c = CARDS[x.id]; if (c && c.f === f) d += x.side === 'up' ? c.v : -c.v; });
    return d;
  }
  const status = (senate, f) => Math.sign(balance(senate, f));
  // Points du domaine : seulement les cartes connues (id non nul) ; à la fin, tout est révélé.
  function domPoints(senate, dom) {
    const s = {}; FACTIONS.forEach(f => { s[f] = status(senate, f); });
    return dom.reduce((n, x) => { const c = x.id != null ? CARDS[x.id] : null; return n + (c ? c.v * s[c.f] : 0); }, 0);
  }
  function missionOk(st, k, id) {
    const m = MISSION[id], p = st.players[k], sen = st.senate;
    const cs = p.dom.map(x => CARDS[x.id]);
    switch (m.k) {
      case 'up': return status(sen, m.f) > 0;
      case 'dn': return status(sen, m.f) < 0;
      case 'pat': return cs.filter(c => c.t === 'patrician').length >= 2;
      case 'div': return new Set(cs.map(c => c.f)).size >= 5;
      case 'crowd': return st.players.every(q => q.dom.length <= p.dom.length);
      case 'clean': return cs.filter(c => status(sen, c.f) < 0).length <= 1;
      case 'kill': return p.kills >= 2;
      case 'guard': return cs.filter(c => c.t === 'guard').length >= 2;
    }
    return false;
  }
  function scoreOf(st, k) {
    const p = st.players[k];
    const dom = domPoints(st.senate, p.dom);
    const miss = p.miss.map(id => ({ id, ok: missionOk(st, k, id), pts: MISSION[id].pts }));
    return { dom, miss, total: dom + miss.reduce((n, m) => n + (m.ok ? m.pts : 0), 0) };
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
    const deck = shuffle(CARDS.map(c => c.id), R).slice(0, DECK_FOR[ps.length] || CARDS.length);
    const st = {
      ver: 0, phase: 'play', turn: 0, turns: 0, tk: 0,
      players: ps.map(p => ({ name: String(p.name || 'Patron').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        hand: [], dom: [], miss: [], kills: 0 })),
      senate: [], deck, out: [], removed: CARDS.length - deck.length,
      used: {}, winner: null, scores: null,
      last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    // Missions : deux chacun, jamais « honorés » et « déchus » pour la même faction.
    const pool = shuffle(MISSION_LIST.map(m => m.id), R);
    st.players.forEach(p => {
      while (p.miss.length < MISSIONS && pool.length) {
        const j = pool.findIndex(id => { const m = MISSION[id]; return !p.miss.some(o => MISSION[o].f && MISSION[o].f === m.f); });
        p.miss.push(pool.splice(j < 0 ? 0 : j, 1)[0]);
      }
    });
    st.turn = Math.floor(R() * st.players.length);
    log(st, st.players[st.turn].name + ' ouvre la séance.');
    startTurn(st);
    return st;
  }

  function startTurn(st) {
    const p = st.players[st.turn];
    st.used = {}; st.turns++;
    let n = 0;
    while (n < HAND && st.deck.length) { p.hand.push(st.deck.pop()); n++; }
    emit(st, { t: 'turn', who: st.turn, cnt: n });   // « n » est réservé au numéro d'événement
  }

  function endTurn(st) {
    if (!st.deck.length && st.players.every(p => !p.hand.length)) return finish(st);
    st.turn = (st.turn + 1) % st.players.length;
    startTurn(st);
  }

  function finish(st) {
    st.phase = 'over';
    st.scores = st.players.map((p, k) => scoreOf(st, k));
    const order = st.players.map((p, k) => k).sort((a, b) => (st.scores[b].total - st.scores[a].total) || (st.scores[b].dom - st.scores[a].dom) || a - b);
    st.winner = order[0];
    emit(st, { t: 'over', winner: st.winner });
    log(st, st.players[st.winner].name + ' triomphe au Sénat avec ' + st.scores[st.winner].total + ' points !');
  }

  /* ===== Actions =====
     {t:'play', card, to:'senate'|'mine'|'rival', side:'up'|'dn' (Sénat), target:k (rival), kill:jeton (sicaire, facultatif)} */
  const zoneOf = (st, i, a) => a.to === 'senate' ? st.senate : a.to === 'mine' ? st.players[i].dom : st.players[a.target].dom;
  function apply(st, i, a) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La séance est levée.';
    if (st.turn !== i) return 'Ce n\'est pas votre tour.';
    if (a.t !== 'play') return 'Action inconnue.';
    const h = p.hand.indexOf(a.card);
    if (!Number.isInteger(a.card) || h < 0) return 'Cette carte n\'est pas dans votre main.';
    if (!DEST.includes(a.to)) return 'Destination inconnue.';
    if (st.used[a.to]) return 'Vous avez déjà joué une carte ' + (a.to === 'senate' ? 'au Sénat' : a.to === 'mine' ? 'dans votre domaine' : 'chez un rival') + ' ce tour.';
    if (a.to === 'senate' && a.side !== 'up' && a.side !== 'dn') return 'Choisissez la faveur ou la disgrâce.';
    if (a.to === 'rival' && !(Number.isInteger(a.target) && a.target >= 0 && a.target < st.players.length && a.target !== i)) return 'Choisissez un rival.';
    const c = CARDS[a.card];
    const zone = zoneOf(st, i, a);
    let victim = -1;
    if (a.kill != null) {
      if (c.t !== 'sicarius') return 'Seul un sicaire peut éliminer une carte.';
      victim = zone.findIndex(x => x.tok === a.kill);
      if (victim < 0) return 'Cette carte n\'est pas là.';
      if (CARDS[zone[victim].id].t === 'guard') return 'Un prétorien ne peut pas être éliminé.';
    }
    // On joue.
    p.hand.splice(h, 1);
    st.used[a.to] = true;
    const tok = 'c' + (++st.tk);
    const where = a.to === 'senate' ? 'senate' : a.to === 'mine' ? i : a.target;
    const hid = c.t === 'spy' && a.to !== 'senate';
    if (a.to === 'senate') st.senate.push({ id: a.card, tok, side: a.side });
    else zone.push({ id: a.card, tok, hid, by: i });
    emit(st, { t: 'play', who: i, card: a.card, tok, to: a.to, where, side: a.side || null, hid });
    const fn = fname(c.f), tn = NAMES.types[c.t].toLowerCase();
    if (a.to === 'senate') log(st, p.name + ' place un ' + tn + ' des ' + fn + ' dans la ' + NAMES.sides[a.side] + ' du Sénat.');
    else if (hid) log(st, p.name + ' glisse un espion masqué ' + (a.to === 'mine' ? 'dans son domaine.' : 'chez ' + st.players[a.target].name + '.'));
    else log(st, p.name + ' place un ' + tn + ' des ' + fn + ' ' + (a.to === 'mine' ? 'dans son domaine.' : 'chez ' + st.players[a.target].name + '.'));
    if (victim >= 0) {
      const x = zone.splice(victim, 1)[0];
      st.out.push(x.id);
      p.kills++;
      const vc = CARDS[x.id];
      emit(st, { t: 'kill', who: i, tok: x.tok, id: x.id, where, side: x.side || null, by: x.by != null ? x.by : null });
      log(st, 'Le sicaire frappe : ' + NAMES.types[vc.t].toLowerCase() + ' des ' + fname(vc.f) + (where === 'senate' ? ' au Sénat' : ' chez ' + st.players[where].name) + ' éliminé.');
    }
    if (!p.hand.length) endTurn(st);
    st.ver++;
    return null;
  }

  /* ===== Vue d'un joueur : sa main, ses missions, ses espions ; les autres espions restent masqués ===== */
  function view(st, me) {
    const over = st.phase === 'over';
    const known = x => over || !x.hid || x.by === me;
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, winner: st.winner, used: Object.assign({}, st.used),
      deck: st.deck.length, out: st.out.slice(-12), outN: st.out.length, removed: st.removed,
      senate: st.senate.map(x => ({ id: x.id, tok: x.tok, side: x.side })),
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, handN: p.hand.length,
        hand: k === me ? p.hand.slice() : null, kills: p.kills,
        miss: k === me || over ? p.miss.slice() : null,
        dom: p.dom.map(x => known(x) ? { id: x.id, tok: x.tok, hid: x.hid, mine: x.hid && x.by === me } : { id: null, tok: x.tok, hid: true }) })),
      scores: st.scores ? JSON.parse(JSON.stringify(st.scores)) : null,
      last: st.last, ev: (st.ev || []).map(e => e.t === 'play' && e.hid && !over && e.who !== me ? Object.assign({}, e, { card: null }) : e),
      log: st.log.slice(-8)
    };
  }

  /* ===== Bots =====
     Ils ne voient que leur propre vue (pas les espions ni les missions des autres).
     Ils cherchent la meilleure façon de répartir leurs cartes entre les destinations, en estimant
     l'état final du Sénat de façon « douce » (une faction juste en tête n'est pas encore acquise).
     Trois niveaux (opts.level 0, 1, 2) : le plus faible joue souvent au hasard ; le plus fort
     vise le rival le mieux placé et tient compte plus finement de ses missions. */
  function botModel(v) {
    const sen = v.senate.map(x => ({ tok: x.tok, c: CARDS[x.id], side: x.side }));
    const doms = v.players.map(p => p.dom.map(x => ({ tok: x.tok, c: x.id != null ? CARDS[x.id] : null })));
    return { sen, doms, kills: v.players[v.me].kills };
  }
  const cloneM = M => ({ sen: M.sen.slice(), doms: M.doms.map(d => d.slice()), kills: M.kills });
  function evalM(M, v, level) {
    const left = v.deck + (v.players[v.me].hand ? v.players[v.me].hand.length : 0);
    const total = (DECK_FOR[v.players.length] || 84);
    const sharp = 0.5 + 1.6 * (1 - Math.min(1, left / total));
    const d = {}; FACTIONS.forEach(f => { d[f] = 0; });
    M.sen.forEach(x => { d[x.c.f] += x.side === 'up' ? x.c.v : -x.c.v; });
    const s = {}; FACTIONS.forEach(f => { s[f] = Math.tanh(d[f] * sharp); });
    const pts = M.doms.map(dom => dom.reduce((n, x) => n + (x.c ? x.c.v * s[x.c.f] : 0), 0));
    // Missions du bot (les siennes seulement).
    const me = v.me, mine = M.doms[me], miss = v.players[me].miss || [];
    let bonus = 0;
    const cs = mine.filter(x => x.c).map(x => x.c);
    miss.forEach(id => {
      const m = MISSION[id]; let p = 0;
      switch (m.k) {
        case 'up': p = (1 + s[m.f]) / 2; break;
        case 'dn': p = (1 - s[m.f]) / 2; break;
        case 'pat': p = Math.min(1, cs.filter(c => c.t === 'patrician').length / 2); break;
        case 'guard': p = Math.min(1, cs.filter(c => c.t === 'guard').length / 2); break;
        case 'div': p = Math.min(1, new Set(cs.map(c => c.f)).size / 5); break;
        case 'kill': p = Math.min(1, M.kills / 2); break;
        case 'crowd': { const mx = Math.max(...M.doms.map((dd, k) => k === me ? 0 : dd.length)); p = mine.length >= mx ? 1 : 0.6 * mine.length / Math.max(1, mx); break; }
        case 'clean': { const bad = cs.reduce((n, c) => n + (1 - s[c.f]) / 2 * (s[c.f] < 0 ? 1 : 0.3), 0); p = Math.max(0, 1 - Math.max(0, bad - 1) / 3); break; }
      }
      p = Math.max(0, Math.min(1, p));
      bonus += m.pts * (level >= 2 ? p : p * 0.7);
    });
    const others = pts.filter((x, k) => k !== me);
    const rival = !others.length ? 0 : level >= 2 ? Math.max(...others) * 0.6 + others.reduce((a, b) => a + b, 0) / others.length * 0.4 : others.reduce((a, b) => a + b, 0) / others.length;
    return pts[me] + bonus - rival;
  }
  // Coups possibles pour une carte, avec le meilleur meurtre éventuel déjà choisi.
  function optionsFor(M, v, id, dests, level) {
    const c = CARDS[id], me = v.me, out = [];
    const put = (a, zoneKey) => {
      const base = cloneM(M);
      const entry = { tok: '_n' + id, c, side: a.side };
      if (zoneKey === 'senate') base.sen.push(entry); else base.doms[zoneKey].push({ tok: entry.tok, c });
      let best = { a, M: base };
      if (c.t === 'sicarius') {
        const zone = zoneKey === 'senate' ? base.sen : base.doms[zoneKey];
        let bv = evalM(base, v, level);
        zone.forEach((x, j) => {
          if (x.tok === entry.tok || (x.c && x.c.t === 'guard')) return;
          // Une carte masquée posée par un rival : on ne sait pas, mais elle peut cacher un piège.
          const M2 = cloneM(base);
          (zoneKey === 'senate' ? M2.sen : M2.doms[zoneKey]).splice(j, 1);
          M2.kills++;
          const val = evalM(M2, v, level) + (x.c ? 0 : 0.2);
          if (val > bv + 0.05) { bv = val; best = { a: Object.assign({}, a, { kill: x.tok }), M: M2 }; }
        });
      }
      out.push(best);
    };
    if (dests.includes('senate')) { put({ t: 'play', card: id, to: 'senate', side: 'up' }, 'senate'); put({ t: 'play', card: id, to: 'senate', side: 'dn' }, 'senate'); }
    if (dests.includes('mine')) put({ t: 'play', card: id, to: 'mine' }, me);
    if (dests.includes('rival')) v.players.forEach((p, k) => { if (k !== me) put({ t: 'play', card: id, to: 'rival', target: k }, k); });
    return out;
  }
  function plan(M, v, hand, dests, level, depth) {
    if (!hand.length || !dests.length) return { val: evalM(M, v, level), first: null };
    let best = null;
    // On essaie chaque carte en premier (l'ordre compte pour les sicaires), mais seulement au premier niveau.
    const firsts = depth === 0 ? hand : [hand[0]];
    firsts.forEach(id => {
      const rest = hand.filter(x => x !== id);
      optionsFor(M, v, id, dests, level).forEach(o => {
        const r = plan(o.M, v, rest, dests.filter(d => d !== o.a.to), level, depth + 1);
        if (!best || r.val > best.val) best = { val: r.val, first: o.a };
      });
    });
    return best || { val: evalM(M, v, level), first: null };
  }
  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    if (st.phase !== 'play' || st.turn !== i) return null;
    const v = view(st, i), p = v.players[i];
    if (!p.hand.length) return null;
    const level = opts.level == null ? 1 : opts.level;
    const dests = DEST.filter(d => !v.used[d] && (d !== 'rival' || v.players.length > 1));
    // Niveau 0 : souvent un coup au hasard.
    if (level === 0 && R() < 0.55) {
      const id = p.hand[Math.floor(R() * p.hand.length)];
      const to = dests[Math.floor(R() * dests.length)];
      const a = { t: 'play', card: id, to };
      if (to === 'senate') a.side = R() < 0.5 ? 'up' : 'dn';
      if (to === 'rival') { const ks = v.players.map((x, k) => k).filter(k => k !== i); a.target = ks[Math.floor(R() * ks.length)]; }
      return a;
    }
    const r = plan(botModel(v), v, p.hand.slice(), dests, level, 0);
    return r.first;
  }
  // Joueur qui doit agir maintenant.
  const actor = st => st.phase !== 'play' ? -1 : st.turn;

  const api = { MAXP, HAND, MISSIONS, FACTIONS, TYPES, VALUE, PER_FACTION, DECK_FOR, NAMES, CARDS, MISSION, MISSION_LIST,
    card, fname, missionText, balance, status, domPoints, scoreOf, newGame, apply, view, botAction, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SenatEngine = api;
})(typeof window !== 'undefined' ? window : this);
