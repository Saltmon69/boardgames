/* Vapeur : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.VapeurEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu.

   1850, la vapeur gagne la région. Chaque joueur dirige une compagnie ferroviaire.
   Le plateau : des tuiles hexagonales (forêt, mine de fer, pâturage, champs, houillère, lande),
   chacune avec un numéro de 2 à 12 (sauf la lande). On construit des gares sur les coins,
   des rails sur les côtés, et l'on change une gare en usine.

   Un tour :
   - lancer les deux dés : chaque tuile qui porte ce numéro produit une ressource pour chaque gare
     (deux pour une usine) posée sur ses coins ; le Saboteur bloque sa tuile ;
   - sur un 7 : qui a plus de 7 cartes en défausse la moitié, puis le joueur déplace le Saboteur
     et vole une carte à un joueur installé autour ;
   - ensuite, dans l'ordre qu'il veut : construire, acheter une carte de progrès, en jouer une
     (une par tour, pas celle achetée ce tour-ci), échanger avec la banque (4 contre 1, ou mieux
     grâce aux ports) ou proposer un échange aux autres joueurs ;
   - le premier à 10 points pendant son tour gagne.
   Points : gare 1, usine 2, Grande ligne (plus longue ligne de rails, 5 au moins) 2,
   Agence de détectives (le plus de Détectives joués, 3 au moins) 2, carte Brevet 1.

   Mise en place : chacun pose une gare et un rail, puis dans l'ordre inverse une deuxième gare
   et un rail ; la deuxième gare rapporte une ressource de chaque tuile voisine.

   Le plateau est décrit par une liste d'hexagones (coordonnées axiales q, r) : la géométrie
   (coins, côtés, voisins) en est déduite et mise en cache. Une extension (plateau plus grand,
   mer, etc.) n'aura qu'à fournir une autre disposition dans LAYOUTS.

   Extension « Outre-mer » (option sea) : le plateau habituel devient l'île principale, entourée
   d'un bras de mer puis d'îles lointaines. Les navires (bois + laine) se posent sur les côtés
   bordés de mer et prolongent le réseau jusqu'aux îles ; rails et navires ne se relient que par
   une gare ou une usine. La première gare posée sur une île lointaine rapporte un Comptoir
   (1 point). Le Corsaire, sur la mer, bloque les navires des côtés de sa case : sur un 7 ou un
   Détective, on déplace au choix le Saboteur (sur terre) ou le Corsaire (sur mer).

   Extension « Cités et Luddites » (option cities) :
   - une usine sur une forêt, un pâturage ou une houillère produit 1 ressource et 1 marchandise
     (papier, étoffe, acier) au lieu de 2 ressources ;
   - avec des marchandises, on monte trois améliorations (niveau n : n marchandises, au plus 5,
     avec au moins une usine) : Bourse (étoffe), Chambre (acier), Académie (papier). Au niveau 3,
     chacune donne un avantage ; la première à atteindre le niveau 4 d'une amélioration prend sa
     Métropole (2 points), reprise par celle qui atteint 5 avant elle ;
   - un troisième dé : sur 1, 2 ou 3, les Luddites avancent d'une case ; à la 7e, ils attaquent.
     Force : le nombre d'usines en jeu. Défense : les gardes armés. Gagné, le meilleur défenseur
     reçoit 1 point (à égalité, chacun une ressource) ; perdu, les plus faibles défenseurs qui
     ont une usine la voient redevenir une gare. Ensuite, tous les gardes sont désarmés. */
(function (root) {
  'use strict';

  const MAXP = 6, MINP = 2, WIN = 10;
  const WINS = [8, 10, 12];             // points pour gagner : partie courte, normale, longue
  const RES = ['w', 'f', 'l', 'b', 'c'];      // bois, fer, laine, blé, charbon
  const RES_NAMES = { w: 'bois', f: 'fer', l: 'laine', b: 'blé', c: 'charbon' };
  const TERRAIN = { forest: 'w', iron: 'f', pasture: 'l', fields: 'b', coal: 'c', moor: null, sea: null };
  const TERRAIN_NAMES = { forest: 'Forêt', iron: 'Mine de fer', pasture: 'Pâturage', fields: 'Champs', coal: 'Houillère', moor: 'Lande', sea: 'Mer' };
  const COST = { road: { w: 1, f: 1 }, ship: { w: 1, l: 1 }, settle: { w: 1, f: 1, l: 1, b: 1 }, city: { b: 2, c: 3 }, dev: { l: 1, b: 1, c: 1 } };
  const PIECES = { road: 15, ship: 15, settle: 5, city: 4 };
  const ISLE_VP = 1;                     // Comptoir : première gare sur une île lointaine
  const DEV_NAMES = { knight: 'Détective', vp: 'Brevet', road: 'Concession', plenty: 'Subvention', mono: 'Cartel' };
  const BUILD_NAMES = { road: 'rail', ship: 'navire', settle: 'gare', city: 'usine' };
  // Extension Cités et Luddites : marchandises, améliorations, gardes.
  const COM = ['p', 't', 'a'];
  const COM_NAMES = { p: 'papier', t: 'étoffe', a: 'acier' };
  const COM_OF = { forest: 'p', pasture: 't', coal: 'a' };
  const TRACK_NAMES = { t: 'Bourse', a: 'Chambre', p: 'Académie' };
  const LUD_MAX = 7, GUARD_MAX = 6, IMP_MAX = 5;
  COST.guard = { l: 1, f: 1 };     // engager un garde
  COST.arm = { b: 1 };             // l'armer avant l'attaque
  const emptyCom = () => ({ p: 0, t: 0, a: 0 });
  const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

  const LAYOUTS = {
    // Jeu de base, 2 à 4 joueurs : 19 tuiles en hexagone (rayon 2), 9 ports.
    base: {
      radius: 2,
      terrains: { forest: 4, iron: 3, pasture: 4, fields: 4, coal: 3, moor: 1 },
      numbers: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
      ports: ['any', 'any', 'any', 'any', 'w', 'f', 'l', 'b', 'c'],
      dev: { knight: 14, vp: 5, road: 2, plenty: 2, mono: 2 },
      bank: 19
    },
    // Extension 5-6 joueurs : 30 tuiles en rangées de 3 à 6, 11 ports, banque et cartes plus fournies,
    // et une phase de construction pour les autres joueurs après chaque tour.
    big: {
      rows: [3, 4, 5, 6, 5, 4, 3],
      terrains: { forest: 6, iron: 5, pasture: 6, fields: 6, coal: 5, moor: 2 },
      numbers: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12],
      ports: ['any', 'any', 'any', 'any', 'any', 'w', 'f', 'l', 'l', 'b', 'c'],
      dev: { knight: 20, vp: 5, road: 3, plenty: 3, mono: 3 },
      bank: 24,
      special: true
    }
  };
  // Extension Outre-mer : l'île principale (plateau habituel), un bras de mer, puis une couronne
  // où sont posées des îles lointaines (isl : nombre d'îles, size : tuiles par île).
  LAYOUTS.sea = Object.assign({}, LAYOUTS.base, {
    sea: true,
    isl: { n: 4, size: 3, terrains: { forest: 2, iron: 3, pasture: 2, fields: 2, coal: 3 },
      numbers: [3, 4, 4, 5, 6, 8, 9, 9, 10, 10, 11, 12] }
  });
  LAYOUTS.seabig = Object.assign({}, LAYOUTS.big, {
    sea: true,
    isl: { n: 5, size: 3, terrains: { forest: 3, iron: 3, pasture: 3, fields: 3, coal: 3 },
      numbers: [2, 3, 4, 4, 5, 5, 6, 8, 9, 9, 10, 10, 11, 11, 12] }
  });
  // Disposition par défaut selon le nombre de joueurs (et l'option mer).
  const layoutFor = (n, sea) => n >= 5 ? (sea ? 'seabig' : 'big') : (sea ? 'sea' : 'base');
  const isLand = h => !!h && h.t !== 'sea';
  const isHome = h => isLand(h) && !h.isl;

  function rngDefault() { return Math.random(); }
  function shuffle(a, rng) {
    rng = rng || rngDefault;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  const emptyRes = () => ({ w: 0, f: 0, l: 0, b: 0, c: 0 });
  const total = r => RES.reduce((n, k) => n + (r[k] || 0), 0);
  const has = (r, cost) => RES.every(k => (r[k] || 0) >= (cost[k] || 0));
  const isRes = k => RES.includes(k);
  // Un paquet de ressources reçu d'un joueur : entiers positifs, ressources connues seulement.
  function cleanRes(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
    const r = emptyRes();
    for (const k in o) {
      if (!isRes(k)) return null;
      const n = o[k];
      if (!Number.isInteger(n) || n < 0 || n > 99) return null;
      r[k] = n;
    }
    return r;
  }
  const resText = r => RES.filter(k => r[k]).map(k => r[k] + ' ' + RES_NAMES[k]).join(', ') || 'rien';

  /* ===== Géométrie : hexagones « pointe en haut », coordonnées axiales ===== */
  const SQ3 = Math.sqrt(3);
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const center = (q, r) => [SQ3 * (q + r / 2), 1.5 * r];
  function hexCoords(L) {
    const out = [];
    if (L.rows) {
      // Rangées centrées : la rangée r de longueur n commence en q = c - r/2 - (n-1)/2 (c = 0 ou 1/2).
      const mid = Math.floor(L.rows.length / 2);
      const c0 = -(-mid) / 2 - (L.rows[0] - 1) / 2, c = Math.abs(c0 % 1) ? 0.5 : 0;
      L.rows.forEach((n, k) => { const r = k - mid, q0 = Math.round(c - r / 2 - (n - 1) / 2); for (let q = q0; q < q0 + n; q++) out.push([q, r]); });
      return out;
    }
    const radius = L.radius;
    for (let r = -radius; r <= radius; r++) for (let q = Math.max(-radius, -r - radius); q <= Math.min(radius, -r + radius); q++) out.push([q, r]);
    return out;
  }
  const GEO = new Map();
  // Coins (V) et côtés (Ed) du plateau, voisinages. Mis en cache par disposition.
  const GEOW = typeof WeakMap !== 'undefined' ? new WeakMap() : null;   // raccourci : même tableau, même géométrie
  function geo(hexes) {
    let g = GEOW && GEOW.get(hexes);
    if (g) return g;
    const key = hexes.map(h => h.q + ',' + h.r).join(';');
    g = GEO.get(key);
    if (g) { if (GEOW) GEOW.set(hexes, g); return g; }
    const V = [], Ed = [], vmap = {}, emap = {}, he = hexes.map(() => []);
    const vid = (x, y) => {
      const k = Math.round(x * 1000) + ',' + Math.round(y * 1000);
      if (vmap[k] === undefined) { vmap[k] = V.length; V.push({ x, y, hexes: [], adj: [], edges: [] }); }
      return vmap[k];
    };
    const hv = hexes.map((h, hi) => {
      const [cx, cy] = center(h.q, h.r), vs = [];
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 180 * (60 * k - 90);
        const v = vid(cx + Math.cos(a), cy + Math.sin(a));
        V[v].hexes.push(hi); vs.push(v);
      }
      return vs;
    });
    hv.forEach((vs, hi) => {
      for (let k = 0; k < 6; k++) {
        const a = Math.min(vs[k], vs[(k + 1) % 6]), b = Math.max(vs[k], vs[(k + 1) % 6]), ek = a + '-' + b;
        let e = emap[ek];
        if (e === undefined) {
          e = emap[ek] = Ed.length;
          Ed.push({ a, b, hexes: [] });
          V[a].adj.push(b); V[b].adj.push(a); V[a].edges.push(e); V[b].edges.push(e);
        }
        Ed[e].hexes.push(hi);
        he[hi].push(e);
      }
    });
    const hn = hexes.map(h => DIRS.map(([dq, dr]) => hexes.findIndex(o => o.q === h.q + dq && o.r === h.r + dr)).filter(k => k >= 0));
    g = { V, Ed, hv, hn, he, emap };
    GEO.set(key, g);
    if (GEOW) GEOW.set(hexes, g);
    return g;
  }
  const edgeOf = (g, a, b) => { const e = g.emap[Math.min(a, b) + '-' + Math.max(a, b)]; return e === undefined ? -1 : e; };
  const other = (ed, v) => ed.a === v ? ed.b : ed.a;

  /* ===== Plateau ===== */
  // Couronne de cases autour d'un ensemble (clés « q,r »), triée par angle autour du centre.
  function ringAround(set) {
    const out = [], seen = new Set();
    set.forEach(k => {
      const [q, r] = k.split(',').map(Number);
      DIRS.forEach(([dq, dr]) => { const n = (q + dq) + ',' + (r + dr); if (!set.has(n) && !seen.has(n)) { seen.add(n); out.push([q + dq, r + dr]); } });
    });
    const ang = ([q, r]) => { const [x, y] = center(q, r); return Math.atan2(y, x); };
    return out.sort((a, b) => ang(a) - ang(b));
  }
  function makeBoard(L, R) {
    const coords = hexCoords(L);
    // Outre-mer : bras de mer autour de l'île principale, puis une couronne d'îles lointaines.
    let ring1 = [], isles = [], ring2 = [];
    if (L.sea) {
      const main = new Set(coords.map(c => c.join(',')));
      ring1 = ringAround(main);
      const in1 = new Set([...main, ...ring1.map(c => c.join(','))]);
      ring2 = ringAround(in1);
      const n = L.isl.n, seg = Math.floor(ring2.length / n), size = Math.min(L.isl.size, seg - 1);
      const off = Math.floor(R() * ring2.length);
      for (let k = 0; k < n; k++) for (let j = 0; j < size; j++) isles.push((off + k * seg + j) % ring2.length);
    }
    const terr = [];
    for (const t in L.terrains) for (let k = 0; k < L.terrains[t]; k++) terr.push(t);
    const iterr = [];
    if (L.sea) for (const t in L.isl.terrains) for (let k = 0; k < L.isl.terrains[t]; k++) iterr.push(t);
    let hexes = null;
    for (let tries = 0; tries < 300; tries++) {
      const ts = shuffle(terr.slice(), R), nums = shuffle(L.numbers.slice(), R);
      let ni = 0;
      hexes = coords.map(([q, r], i) => ({ q, r, t: ts[i], n: ts[i] === 'moor' ? null : nums[ni++] }));
      if (L.sea) {
        const its = shuffle(iterr.slice(), R), inums = shuffle(L.isl.numbers.slice(), R);
        ring1.forEach(([q, r]) => hexes.push({ q, r, t: 'sea', n: null }));
        ring2.forEach(([q, r], k) => {
          const j = isles.indexOf(k);
          hexes.push(j >= 0 ? { q, r, t: its[j], n: inums[j] } : { q, r, t: 'sea', n: null });
        });
      }
      // Les 6 et les 8 (les plus fréquents) ne se touchent jamais.
      const hot = h => h.n === 6 || h.n === 8;
      const g = geo(hexes);
      if (!hexes.some((h, i) => hot(h) && g.hn[i].some(j => hot(hexes[j])))) break;
    }
    const g = geo(hexes);
    // Îles : l'île principale vaut 0, les îles lointaines 1, 2, … (tuiles de terre qui se touchent).
    if (L.sea) {
      hexes.forEach(h => { if (h.t === 'sea') h.isl = -1; });
      coords.forEach((c, i) => { hexes[i].isl = 0; });
      let id = 0;
      hexes.forEach((h, i) => {
        if (h.isl !== undefined) return;
        id++;
        const stack = [i]; h.isl = id;
        while (stack.length) { const k = stack.pop(); g.hn[k].forEach(j => { if (hexes[j].isl === undefined) { hexes[j].isl = id; stack.push(j); } }); }
      });
    }
    // Ports : sur les côtes de l'île principale, régulièrement espacés (jamais deux sur le même coin).
    const coast = g.Ed.map((e, k) => k).filter(k => { const ls = g.Ed[k].hexes.filter(h => isLand(hexes[h])); return ls.length === 1 && isHome(hexes[ls[0]]); });
    const ang = k => { const e = g.Ed[k]; return Math.atan2((g.V[e.a].y + g.V[e.b].y) / 2, (g.V[e.a].x + g.V[e.b].x) / 2); };
    coast.sort((a, b) => ang(a) - ang(b));
    const kinds = shuffle(L.ports.slice(), R);
    const off = Math.floor(R() * coast.length);
    const ports = kinds.map((k, i) => ({ e: coast[(off + Math.round(i * coast.length / kinds.length)) % coast.length], k }));
    // Le Corsaire commence sur une case de mer de la couronne extérieure.
    let pirate = -1;
    if (L.sea) {
      const seas = hexes.map((h, i) => i).filter(i => i >= coords.length + ring1.length && hexes[i].t === 'sea');
      pirate = seas.length ? seas[Math.floor(R() * seas.length)] : -1;
    }
    return { hexes, ports, pirate };
  }

  /* ===== Événements et journal ===== */
  function emit(st, e) {
    st.seq = (st.seq || 0) + 1; e.n = st.seq;
    st.last = e;
    (st.ev || (st.ev = [])).push(e);
    if (st.ev.length > 30) st.ev.splice(0, st.ev.length - 30);
  }
  function log(st, s) { st.log.push(s); if (st.log.length > 50) st.log.splice(0, st.log.length - 50); }

  /* ===== Partie ===== */
  function newGame(players, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const ps = players.slice(0, MAXP);
    const layout = LAYOUTS[opts.layout] ? opts.layout : layoutFor(ps.length, opts.sea === true);
    const L = LAYOUTS[layout];
    const { hexes, ports, pirate } = makeBoard(L, R);
    const dev = [];
    for (const k in L.dev) for (let n = 0; n < L.dev[k]; n++) dev.push(k);
    const n = ps.length, first = Math.floor(R() * n);
    const order = [];
    for (let k = 0; k < n; k++) order.push((first + k) % n);
    for (let k = n - 1; k >= 0; k--) order.push((first + k) % n);
    const bank = {}; RES.forEach(r => { bank[r] = L.bank; });
    const st = {
      ver: 0, phase: 'setup', layout, win: WINS.includes(opts.win) ? opts.win : WIN,
      players: ps.map(p => ({ name: String(p.name || 'Compagnie').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        res: emptyRes(), dev: [], knights: 0, left: Object.assign({}, PIECES),
        com: emptyCom(), imp: emptyCom(), gd: 0, ga: 0, hero: 0 })),
      cities: opts.cities === true, lud: opts.cities === true ? { pos: 0, max: LUD_MAX, hits: 0 } : null,
      metro: { p: -1, t: -1, a: -1 }, evd: 0,
      hexes, ports, robber: hexes.findIndex(h => h.t === 'moor'),
      builds: {}, roads: {}, ships: {}, pirate, isles: {}, bank, deck: shuffle(dev, R),
      order, si: 0, first, turn: order[0], step: 'settle', lastV: -1,
      sbq: [], sbp: -1, turnNo: 0, dice: null, disc: {}, after: 'main', free: 0, devPlayed: false, acts: 0,
      offer: null, oid: 0, longest: -1, army: -1, lens: ps.map(() => 0),
      winner: null, last: { t: 'start' }, ev: [], seq: 0, log: []
    };
    if (st.robber < 0) st.robber = 0;
    log(st, 'Mise en place : ' + st.players[st.turn].name + ' pose la première gare.');
    emit(st, { t: 'start', who: st.turn });
    return st;
  }

  /* ===== Règles de pose ===== */
  const bAt = (st, v) => st.builds[v];
  const ownAt = (st, v, p) => { const b = bAt(st, v); return !!b && b[0] === p; };
  const ships = st => st.ships || {};
  // Côtés : un rail touche la terre, un navire touche la mer (les côtes acceptent les deux).
  const landEdge = (st, e) => geo(st.hexes).Ed[e].hexes.some(h => isLand(st.hexes[h]));
  const seaEdge = (st, e) => geo(st.hexes).Ed[e].hexes.some(h => st.hexes[h].t === 'sea');
  const pirateEdge = (st, e) => st.pirate >= 0 && geo(st.hexes).Ed[e].hexes.includes(st.pirate);
  const freeEdge = (st, e) => st.roads[e] === undefined && ships(st)[e] === undefined;
  const landV = (st, v) => geo(st.hexes).V[v].hexes.some(h => isLand(st.hexes[h]));
  function freeSpot(st, v) {
    const g = geo(st.hexes);
    if (!g.V[v] || bAt(st, v) || !landV(st, v)) return false;
    return g.V[v].adj.every(u => !bAt(st, u));        // règle de distance : aucun coin voisin occupé
  }
  const touchesRoad = (st, v, p) => geo(st.hexes).V[v].edges.some(e => st.roads[e] === p || ships(st)[e] === p);
  function canSettle(st, p, v) {
    if (!freeSpot(st, v)) return false;
    // Mise en place : sur l'île principale seulement.
    if (st.phase === 'setup') return geo(st.hexes).V[v].hexes.some(h => isHome(st.hexes[h]));
    return touchesRoad(st, v, p);
  }
  function canRoad(st, p, e) {
    const g = geo(st.hexes), ed = g.Ed[e];
    if (!ed || !freeEdge(st, e) || !landEdge(st, e)) return false;
    if (st.phase === 'setup') return ed.a === st.lastV || ed.b === st.lastV;
    return [ed.a, ed.b].some(v => {
      const b = bAt(st, v);
      if (b) return b[0] === p;
      return g.V[v].edges.some(k => k !== e && st.roads[k] === p);
    });
  }
  // Un navire part d'une gare ou d'une usine, ou prolonge une ligne de navires.
  function canShip(st, p, e) {
    const g = geo(st.hexes), ed = g.Ed[e];
    if (!ed || !freeEdge(st, e) || !seaEdge(st, e) || pirateEdge(st, e)) return false;
    if (st.phase === 'setup') return ed.a === st.lastV || ed.b === st.lastV;
    return [ed.a, ed.b].some(v => {
      const b = bAt(st, v);
      if (b) return b[0] === p;
      return g.V[v].edges.some(k => k !== e && ships(st)[k] === p);
    });
  }
  const canCity = (st, p, v) => { const b = bAt(st, v); return !!b && b[0] === p && b[1] === 1; };
  function spots(st, p, kind) {
    const g = geo(st.hexes);
    if (kind === 'road') return g.Ed.map((e, k) => k).filter(k => canRoad(st, p, k));
    if (kind === 'ship') return st.pirate === undefined ? [] : g.Ed.map((e, k) => k).filter(k => canShip(st, p, k));
    if (kind === 'settle') return g.V.map((v, k) => k).filter(k => canSettle(st, p, k));
    if (kind === 'city') return Object.keys(st.builds).map(Number).filter(k => canCity(st, p, k));
    return [];
  }
  const canEdge = (st, p, k, e) => k === 'ship' ? canShip(st, p, e) : canRoad(st, p, e);
  // Île lointaine d'un coin (0 : île principale ou mer).
  const isleOf = (st, v) => { for (const h of geo(st.hexes).V[v].hexes) { const x = st.hexes[h]; if (isLand(x) && x.isl > 0) return x.isl; } return 0; };

  /* ===== Ports, points, titres ===== */
  // Meilleur taux d'échange avec la banque pour une ressource (4, 3 ou 2).
  function ratio(st, p, r) {
    const g = geo(st.hexes);
    let best = 4;
    st.ports.forEach(pt => {
      const e = g.Ed[pt.e];
      if (![e.a, e.b].some(v => { const b = bAt(st, v); return b && b[0] === p; })) return;
      if (pt.k === 'any') best = Math.min(best, 3);
      else if (pt.k === r) best = 2;
    });
    // Bourse niveau 3 : 3 contre 1 pour toutes les ressources.
    if (st.cities && st.players[p].imp && st.players[p].imp.t >= 3) best = Math.min(best, 3);
    return best;
  }
  function publicVP(st, p) {
    let n = 0;
    for (const v in st.builds) if (st.builds[v][0] === p) n += st.builds[v][1];
    if (st.longest === p) n += 2;
    if (st.army === p) n += 2;
    for (const k in st.isles || {}) if (st.isles[k] === p) n += ISLE_VP;
    if (st.cities) { COM.forEach(k => { if (st.metro[k] === p) n += 2; }); n += st.players[p].hero || 0; }
    return n;
  }
  const vpCards = (st, p) => st.players[p].dev.filter(d => d.k === 'vp').length;
  const vp = (st, p) => publicVP(st, p) + vpCards(st, p);

  // Plus longue ligne d'un joueur, rails et navires (un coin occupé par un autre coupe la ligne ;
  // on passe d'un rail à un navire seulement par une de ses gares ou usines).
  function roadLen(st, p) {
    const g = geo(st.hexes), sh = ships(st);
    let best = 0;
    const used = {};
    const blocked = v => { const b = bAt(st, v); return !!b && b[0] !== p; };
    const kindOf = e => st.roads[e] === p ? 'r' : sh[e] === p ? 's' : null;
    function dfs(v, len, kind) {
      if (len > best) best = len;
      if (len > 0 && blocked(v)) return;
      for (const e of g.V[v].edges) {
        const k = kindOf(e);
        if (!k || used[e]) continue;
        if (kind && k !== kind && !ownAt(st, v, p)) continue;
        used[e] = 1; dfs(other(g.Ed[e], v), len + 1, k); used[e] = 0;
      }
    }
    const mine = Object.keys(st.roads).filter(k => st.roads[k] === p).concat(Object.keys(sh).filter(k => sh[k] === p));
    for (const k of mine) { const e = g.Ed[+k]; dfs(e.a, 0, null); dfs(e.b, 0, null); }
    return best;
  }
  function updateLongest(st) {
    st.lens = st.players.map((q, k) => roadLen(st, k));
    const max = Math.max(...st.lens), prev = st.longest;
    // Le détenteur garde le titre s'il est encore à égalité en tête ; sinon il passe au seul
    // joueur en tête (5 rails au moins), ou à personne en cas d'égalité.
    if (prev >= 0 && st.lens[prev] >= 5 && st.lens[prev] === max) return;
    const top = st.lens.map((n, k) => k).filter(k => st.lens[k] === max);
    st.longest = max >= 5 && top.length === 1 ? top[0] : -1;
    if (st.longest !== prev) {
      emit(st, { t: 'title', k: 'road', who: st.longest, from: prev });
      log(st, st.longest >= 0 ? st.players[st.longest].name + ' prend la Grande ligne (' + max + ' tronçons).' : 'Plus personne n\'a la Grande ligne.');
    }
  }
  function updateArmy(st, p) {
    const k = st.players[p].knights;
    if (k < 3 || st.army === p) return;
    if (st.army >= 0 && st.players[st.army].knights >= k) return;
    const prev = st.army;
    st.army = p;
    emit(st, { t: 'title', k: 'army', who: p, from: prev });
    log(st, st.players[p].name + ' prend l\'Agence de détectives (' + k + ' Détectives).');
  }
  function checkWin(st, p) {
    if (st.phase !== 'play' || p !== st.turn || vp(st, p) < st.win) return;
    st.phase = 'over'; st.winner = p; st.offer = null;
    emit(st, { t: 'over', winner: p });
    log(st, st.players[p].name + ' atteint ' + vp(st, p) + ' points et domine le réseau ferré !');
  }

  /* ===== Production ===== */
  function produce(st, sum) {
    const g = geo(st.hexes);
    const flows = [];
    st.hexes.forEach((h, hi) => {
      if (h.n !== sum || hi === st.robber || !TERRAIN[h.t]) return;
      g.hv[hi].forEach(v => {
        const b = bAt(st, v);
        if (!b) return;
        // Cités et Luddites : une usine sur forêt, pâturage ou houillère donne 1 ressource + 1 marchandise.
        const c = st.cities && b[1] === 2 ? COM_OF[h.t] || null : null;
        flows.push({ h: hi, v, p: b[0], r: TERRAIN[h.t], n: c ? 1 : b[1], com: c });
      });
    });
    // Banque à court : si plusieurs joueurs attendent une ressource qui manque, personne ne la reçoit ;
    // un seul joueur reçoit ce qui reste.
    const out = [];
    RES.forEach(r => {
      const fs = flows.filter(f => f.r === r);
      const need = fs.reduce((n, f) => n + f.n, 0);
      if (!need) return;
      if (need <= st.bank[r]) { out.push(...fs); return; }
      const who = new Set(fs.map(f => f.p));
      if (who.size > 1) { log(st, 'La banque manque de ' + RES_NAMES[r] + ' : personne n\'en reçoit.'); return; }
      let left = st.bank[r];
      fs.forEach(f => { const n = Math.min(f.n, left); left -= n; if (n) out.push(Object.assign({}, f, { n })); });
    });
    const got = st.players.map(() => emptyRes());
    out.forEach(f => { st.bank[f.r] -= f.n; st.players[f.p].res[f.r] += f.n; got[f.p][f.r] += f.n; });
    // Marchandises : pas de banque, toujours reçues.
    const coms = flows.filter(f => f.com);
    coms.forEach(f => { st.players[f.p].com[f.com]++; });
    // Académie niveau 3 : qui ne reçoit rien prend la ressource qui lui manque le plus.
    const sci = [];
    if (st.cities) st.players.forEach((q, k) => {
      if (q.imp.p < 3 || total(got[k]) || coms.some(f => f.p === k)) return;
      const r = RES.filter(x => st.bank[x] > 0).sort((a, b) => q.res[a] - q.res[b])[0];
      if (!r) return;
      st.bank[r]--; q.res[r]++; got[k][r]++; sci.push({ p: k, r });
    });
    emit(st, { t: 'prod', sum, flows: out.map(f => ({ h: f.h, v: f.v, p: f.p, r: f.r, n: f.n })),
      coms: coms.map(f => ({ h: f.h, p: f.p, c: f.com })), sci });
    got.forEach((r, k) => {
      const c = emptyCom(); coms.forEach(f => { if (f.p === k) c[f.com]++; });
      const ct = COM.filter(x => c[x]).map(x => c[x] + ' ' + COM_NAMES[x]).join(', ');
      if (total(r) || ct) log(st, st.players[k].name + ' reçoit ' + [total(r) ? resText(r) : '', ct].filter(Boolean).join(', ') + (sci.some(x => x.p === k) ? ' (Académie)' : '') + '.');
    });
  }

  function nextTurn(st) {
    st.offer = null;
    st.turn = (st.turn + 1) % st.players.length;
    st.step = 'roll'; st.devPlayed = false; st.turnNo++; st.acts = 0; st.dice = null; st.sbq = []; st.sbp = -1;
    emit(st, { t: 'turn', who: st.turn });
    checkWin(st, st.turn);   // points gagnés pendant une phase de construction : on gagne au début de son tour
  }
  // Phase de construction (5-6 joueurs) : après le tour d'un joueur, chacun des autres, dans l'ordre,
  // peut construire ou acheter une carte de progrès (ni échange, ni carte jouée).
  function startSpecial(st) {
    const n = st.players.length;
    st.offer = null;
    st.sbq = [];
    for (let k = 1; k < n; k++) st.sbq.push((st.turn + k) % n);
    st.step = 'special'; st.sbp = st.sbq[0];
    emit(st, { t: 'special', who: st.sbp });
  }
  function nextSpecial(st) {
    st.sbq.shift();
    if (!st.sbq.length) { nextTurn(st); return; }
    st.sbp = st.sbq[0];
    emit(st, { t: 'special', who: st.sbp });
  }
  function pay(st, p, cost) { RES.forEach(r => { const n = cost[r] || 0; st.players[p].res[r] -= n; st.bank[r] += n; }); }

  function placeSettle(st, p, v) {
    st.builds[v] = [p, 1];
    st.players[p].left.settle--;
  }
  // Comptoir : la première gare posée sur une île lointaine rapporte un point.
  function claimIsle(st, p, v) {
    const id = isleOf(st, v);
    if (!id || !st.isles || st.isles[id] !== undefined) return;
    st.isles[id] = p;
    emit(st, { t: 'isle', who: p, at: v, isl: id });
    log(st, st.players[p].name + ' ouvre un comptoir sur une île lointaine (+' + ISLE_VP + ' point).');
  }

  /* ===== Cités et Luddites ===== */
  const hasCity = (st, p) => Object.keys(st.builds).some(v => st.builds[v][0] === p && st.builds[v][1] === 2);
  const cityPips = (st, v) => geo(st.hexes).V[v].hexes.reduce((n, h) => n + (PIPS[st.hexes[h].n] || 0), 0);
  // Métropole : la première au niveau 4 la prend ; on la reprend en atteignant 5 avant son détenteur.
  function updateMetro(st, p, k) {
    const h = st.metro[k], lvl = st.players[p].imp[k];
    if (lvl < 4 || h === p) return;
    if (h >= 0 && !(lvl === IMP_MAX && st.players[h].imp[k] < IMP_MAX)) return;
    st.metro[k] = p;
    emit(st, { t: 'metro', who: p, k, from: h });
    log(st, st.players[p].name + ' obtient la Métropole de la ' + TRACK_NAMES[k] + (h >= 0 ? ' (reprise à ' + st.players[h].name + ')' : '') + '.');
  }
  // Ressource la plus rare dans la main d'un joueur, s'il en reste à la banque.
  function giveLeast(st, k) {
    const q = st.players[k], r = RES.filter(x => st.bank[x] > 0).sort((a, b) => q.res[a] - q.res[b])[0];
    if (r) { st.bank[r]--; q.res[r]++; }
    return r || null;
  }
  // Attaque des Luddites : force = usines en jeu, défense = gardes armés (×2 avec la Chambre niveau 3).
  function attack(st) {
    const L = st.lud;
    const str = Object.keys(st.builds).filter(v => st.builds[v][1] === 2).length;
    const def = st.players.map(q => q.ga * (q.imp.a >= 3 ? 2 : 1));
    const sum = def.reduce((a, b) => a + b, 0);
    L.pos = 0; L.hits++;
    const ev = { t: 'attack', str, def: sum, defs: def.slice() };
    if (sum >= str) {
      ev.won = true;
      const max = Math.max(...def), top = def.map((d, k) => k).filter(k => max > 0 && def[k] === max);
      if (top.length === 1) {
        st.players[top[0]].hero++; ev.hero = top[0];
        log(st, 'Les Luddites sont repoussés (' + sum + ' contre ' + str + '). ' + st.players[top[0]].name + ', meilleur défenseur, reçoit 1 point.');
      } else {
        ev.tie = top; ev.got = top.map(k => giveLeast(st, k));
        log(st, 'Les Luddites sont repoussés (' + sum + ' contre ' + str + ').' + (top.length ? ' Les meilleurs défenseurs reçoivent chacun une ressource.' : ''));
      }
    } else {
      ev.won = false;
      const cand = st.players.map((q, k) => k).filter(k => hasCity(st, k));
      const min = Math.min(...cand.map(k => def[k]));
      ev.lost = [];
      cand.filter(k => def[k] === min).forEach(k => {
        const q = st.players[k];
        if (q.left.settle <= 0) return;      // plus de gare en réserve : l'usine tient
        const v = Object.keys(st.builds).map(Number).filter(x => st.builds[x][0] === k && st.builds[x][1] === 2).sort((a, b) => cityPips(st, a) - cityPips(st, b))[0];
        st.builds[v] = [k, 1]; q.left.city++; q.left.settle--;
        ev.lost.push({ p: k, v });
      });
      log(st, 'Les Luddites l\'emportent (' + sum + ' contre ' + str + ')' + (ev.lost.length ? ' : ' + ev.lost.map(x => st.players[x.p].name).join(', ') + ' perd une usine.' : '.'));
    }
    st.players.forEach(q => { q.ga = 0; });
    emit(st, ev);
  }

  // Reste-t-il un côté où poser un rail ou un navire gratuit ?
  const freeEdges = (st, p) => (st.players[p].left.road > 0 && spots(st, p, 'road').length > 0) || (st.players[p].left.ship > 0 && spots(st, p, 'ship').length > 0);

  /* ===== Actions =====
     Mise en place : {t:'settle', v} puis {t:'road', e}.
     Tour : {t:'roll'} · {t:'build', k:'road'|'settle'|'city', at} · {t:'buy'} · {t:'dev', k, res}
       · {t:'bank', give, get} · {t:'offer', give:{…}, want:{…}} · {t:'deal', id, with} · {t:'cancel'}
       · {t:'end'} · après un 7 : {t:'discard', res:{…}} (chaque joueur concerné) puis {t:'robber', h, from}
       · Concession : {t:'build', k:'road', at} gratuits, ou {t:'done'}.
     Les autres joueurs répondent à une offre : {t:'reply', id, ok}. */
  function apply(st, i, a) {
    if (!a || typeof a.t !== 'string') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase === 'over') return 'La partie est finie.';
    const g = geo(st.hexes);

    // ----- Actions possibles hors de son tour -----
    if (a.t === 'discard') {
      const need = st.disc[i];
      if (st.step !== 'discard' || !need) return 'Vous n\'avez rien à défausser.';
      const r = cleanRes(a.res);
      if (!r || total(r) !== need) return 'Défaussez exactement ' + need + ' cartes.';
      if (!has(p.res, r)) return 'Vous n\'avez pas ces cartes.';
      pay(st, i, r);
      delete st.disc[i];
      emit(st, { t: 'discard', who: i, k: need });
      log(st, p.name + ' défausse ' + need + ' cartes.');
      if (!Object.keys(st.disc).length) st.step = 'robber';
      st.ver++;
      return null;
    }
    if (a.t === 'reply') {
      const o = st.offer;
      if (!o || o.id !== a.id) return 'Cette offre n\'est plus d\'actualité.';
      if (o.from === i) return 'C\'est votre offre.';
      if (a.ok && !has(p.res, o.want)) return 'Vous n\'avez pas de quoi accepter.';
      o.resp[i] = !!a.ok;
      emit(st, { t: 'reply', who: i, ok: !!a.ok });
      st.ver++;
      return null;
    }

    if (st.step === 'special') {
      if (i !== st.sbp) return 'C\'est à ' + st.players[st.sbp].name + ' de construire.';
      if (a.t === 'pass') { nextSpecial(st); st.ver++; return null; }
      if (a.t !== 'build' && a.t !== 'buy') return 'Pendant la phase de construction, on peut seulement construire ou acheter une carte.';
    } else if (st.turn !== i) return 'Ce n\'est pas votre tour.';

    // ----- Mise en place -----
    if (st.phase === 'setup') {
      if (a.t === 'settle') {
        if (st.step !== 'settle') return 'Posez d\'abord votre rail.';
        if (!Number.isInteger(a.v) || !canSettle(st, i, a.v)) return 'Une gare se pose sur un coin libre, à deux côtés au moins de toute autre gare.';
        placeSettle(st, i, a.v);
        st.lastV = a.v; st.step = 'road';
        const second = st.si >= st.players.length;
        const got = emptyRes();
        if (second) g.V[a.v].hexes.forEach(h => { const r = TERRAIN[st.hexes[h].t]; if (r && st.bank[r] > 0) { st.bank[r]--; p.res[r]++; got[r]++; } });
        emit(st, { t: 'build', who: i, k: 'settle', at: a.v, got: second ? got : null });
        log(st, p.name + ' pose une gare' + (second && total(got) ? ' et reçoit ' + resText(got) : '') + '.');
        st.ver++;
        return null;
      }
      if (a.t === 'road' || a.t === 'ship') {
        if (st.step !== 'road') return 'Posez d\'abord une gare.';
        const ship = a.t === 'ship';
        if (!Number.isInteger(a.e) || !canEdge(st, i, a.t, a.e)) return ship ? 'Le navire part de la gare que vous venez de poser, sur un côté bordé de mer.' : 'Le rail part de la gare que vous venez de poser.';
        if (ship) st.ships[a.e] = i; else st.roads[a.e] = i;
        p.left[a.t]--;
        emit(st, { t: 'build', who: i, k: a.t, at: a.e });
        st.si++;
        if (st.si >= st.order.length) {
          st.phase = 'play'; st.turn = st.first; st.step = 'roll'; st.turnNo = 1; st.lastV = -1; st.acts = 0;
          updateLongest(st);
          log(st, 'Le réseau est en place. À ' + st.players[st.turn].name + ' de lancer les dés.');
          emit(st, { t: 'turn', who: st.turn });
        } else {
          st.turn = st.order[st.si]; st.step = 'settle';
          log(st, 'À ' + st.players[st.turn].name + ' de poser une gare.');
        }
        st.ver++;
        return null;
      }
      return 'Pendant la mise en place, on pose une gare puis un rail (ou un navire).';
    }

    st.acts++;
    // ----- Lancer -----
    if (a.t === 'roll') {
      if (st.step !== 'roll') return 'Les dés sont déjà lancés.';
      const R = rngDefault;
      const d = [1 + Math.floor(R() * 6), 1 + Math.floor(R() * 6)], sum = d[0] + d[1];
      st.dice = d;
      // Cités et Luddites : le dé des événements (1, 2 ou 3 : les Luddites avancent).
      const ev = st.cities ? 1 + Math.floor(R() * 6) : 0;
      st.evd = ev;
      emit(st, { t: 'roll', who: i, d, ev });
      log(st, p.name + ' lance ' + d[0] + ' + ' + d[1] + ' = ' + sum + '.');
      if (ev && ev <= 3) {
        st.lud.pos++;
        emit(st, { t: 'lud', pos: st.lud.pos, max: st.lud.max });
        log(st, st.lud.pos >= st.lud.max ? 'Les Luddites marchent sur les usines !' : 'Les Luddites avancent (' + st.lud.pos + ' / ' + st.lud.max + ').');
        if (st.lud.pos >= st.lud.max) attack(st);
      }
      if (sum === 7) {
        st.disc = {};
        st.players.forEach((q, k) => { const n = total(q.res); if (n > 7) st.disc[k] = Math.floor(n / 2); });
        st.after = 'main';
        st.step = Object.keys(st.disc).length ? 'discard' : 'robber';
        log(st, 'Sept ! Le Saboteur entre en scène.');
      } else {
        produce(st, sum);
        st.step = 'main';
      }
      checkWin(st, i);
      st.ver++;
      return null;
    }

    // ----- Saboteur -----
    if (a.t === 'robber') {
      if (st.step !== 'robber') return 'Ce n\'est pas le moment de déplacer le Saboteur.';
      if (!Number.isInteger(a.h) || !st.hexes[a.h]) return 'Tuile inconnue.';
      const sea = st.hexes[a.h].t === 'sea';
      if (sea && !(st.pirate >= 0)) return 'Le Saboteur reste sur la terre ferme.';
      if (!sea && a.h === st.robber) return 'Le Saboteur doit changer de tuile.';
      if (sea && a.h === st.pirate) return 'Le Corsaire doit changer de case.';
      const vics = victims(st, i, a.h);
      let from = -1;
      if (vics.length) {
        from = vics.length === 1 && !Number.isInteger(a.from) ? vics[0] : a.from;
        if (!vics.includes(from)) return 'Choisissez à qui voler une carte.';
      }
      if (sea) { st.pirate = a.h; emit(st, { t: 'pirate', who: i, h: a.h }); }
      else { st.robber = a.h; emit(st, { t: 'robber', who: i, h: a.h }); }
      let r = null;
      if (from >= 0) {
        const q = st.players[from], bag = [];
        RES.forEach(k => { for (let n = 0; n < q.res[k]; n++) bag.push(k); });
        r = bag[Math.floor(rngDefault() * bag.length)];
        q.res[r]--; p.res[r]++;
        emit(st, { t: 'steal', who: i, from, r, priv: [i, from] });
        log(st, p.name + (sea ? ' lance le Corsaire' : ' place le Saboteur') + ' et vole une carte à ' + q.name + '.');
      } else log(st, sea ? p.name + ' déplace le Corsaire.' : p.name + ' place le Saboteur sur ' + TERRAIN_NAMES[st.hexes[a.h].t].toLowerCase() + '.');
      st.step = st.after || 'main';
      st.ver++;
      return null;
    }

    // ----- Cartes de progrès (avant ou après le lancer) -----
    if (a.t === 'dev') {
      if (st.step !== 'roll' && st.step !== 'main') return 'Ce n\'est pas le moment.';
      if (!DEV_NAMES[a.k] || a.k === 'vp') return 'Carte inconnue.';
      if (st.devPlayed) return 'Une seule carte de progrès par tour.';
      const idx = p.dev.findIndex(d => d.k === a.k && d.t < st.turnNo);
      if (idx < 0) return p.dev.some(d => d.k === a.k) ? 'Une carte achetée ce tour-ci se joue au tour suivant.' : 'Vous n\'avez pas cette carte.';
      let extra = {};
      if (a.k === 'plenty') {
        if (!Array.isArray(a.res) || a.res.length !== 2 || !a.res.every(isRes)) return 'Choisissez deux ressources.';
        const want = emptyRes(); a.res.forEach(r => want[r]++);
        if (!has(st.bank, want)) return 'La banque n\'en a pas assez.';
        RES.forEach(r => { st.bank[r] -= want[r]; p.res[r] += want[r]; });
        extra = { res: a.res.slice() };
      } else if (a.k === 'mono') {
        if (!isRes(a.res)) return 'Choisissez une ressource.';
        let n = 0;
        st.players.forEach((q, k) => { if (k !== i) { n += q.res[a.res]; q.res[a.res] = 0; } });
        p.res[a.res] += n;
        extra = { res: a.res, got: n };
      }
      p.dev.splice(idx, 1);
      st.devPlayed = true;
      if (a.k === 'knight') {
        p.knights++;
        st.after = st.step; st.step = 'robber';
        updateArmy(st, i);
      } else if (a.k === 'road') {
        st.free = Math.min(2, p.left.road + (p.left.ship || 0));
        st.after = st.step;
        if (st.free > 0 && freeEdges(st, i)) st.step = 'roads'; else st.free = 0;
      }
      emit(st, Object.assign({ t: 'dev', who: i, k: a.k }, extra));
      log(st, p.name + ' joue ' + DEV_NAMES[a.k] + (a.k === 'plenty' ? ' : ' + a.res.map(r => RES_NAMES[r]).join(' et ') : a.k === 'mono' ? ' sur le ' + RES_NAMES[a.res] + ' (' + extra.got + ' cartes)' : '') + '.');
      checkWin(st, i);
      st.ver++;
      return null;
    }

    // ----- Rails gratuits (Concession) -----
    if (st.step === 'roads') {
      if (a.t === 'done') { st.free = 0; st.step = st.after || 'main'; st.ver++; return null; }
      if (a.t !== 'build' || (a.k !== 'road' && a.k !== 'ship')) return 'Posez vos rails gratuits (ou arrêtez).';
      if (!p.left[a.k]) return 'Vous n\'avez plus de ' + BUILD_NAMES[a.k] + ' en réserve.';
      if (!Number.isInteger(a.at) || !canEdge(st, i, a.k, a.at)) return a.k === 'ship' ? 'Un navire prolonge votre réseau, sur un côté bordé de mer.' : 'Un rail prolonge votre réseau, sur un côté libre.';
      if (a.k === 'ship') st.ships[a.at] = i; else st.roads[a.at] = i;
      p.left[a.k]--; st.free--;
      emit(st, { t: 'build', who: i, k: a.k, at: a.at, free: true });
      log(st, p.name + (a.k === 'ship' ? ' arme un navire gratuit.' : ' pose un rail gratuit.'));
      updateLongest(st);
      if (st.free <= 0 || !freeEdges(st, i)) { st.free = 0; st.step = st.after || 'main'; }
      checkWin(st, i);
      st.ver++;
      return null;
    }

    if (st.step === 'discard') return 'On attend les défausses.';
    if (st.step === 'robber') return 'Déplacez d\'abord le Saboteur.';
    if (st.step === 'roll') return 'Lancez d\'abord les dés.';

    // ----- Construire -----
    if (a.t === 'build') {
      const k = a.k;
      if (!BUILD_NAMES[k]) return 'Construction inconnue.';
      if (!p.left[k]) return 'Vous n\'avez plus de ' + BUILD_NAMES[k] + ' en réserve.';
      if (!has(p.res, COST[k])) return 'Pas assez de ressources.';
      if (!Number.isInteger(a.at)) return 'Emplacement inconnu.';
      if (k === 'road') {
        if (!canRoad(st, i, a.at)) return 'Un rail prolonge votre réseau, sur un côté libre.';
        st.roads[a.at] = i;
      } else if (k === 'ship') {
        if (!canShip(st, i, a.at)) return 'Un navire part d\'une de vos gares ou prolonge vos navires, sur un côté bordé de mer (pas autour du Corsaire).';
        st.ships[a.at] = i;
      } else if (k === 'settle') {
        if (!canSettle(st, i, a.at)) return 'Une gare se pose au bout de vos rails ou de vos navires, à deux côtés au moins de toute autre gare.';
        st.builds[a.at] = [i, 1];
      } else {
        if (!canCity(st, i, a.at)) return 'Une usine remplace une de vos gares.';
        st.builds[a.at] = [i, 2]; p.left.settle++;
      }
      pay(st, i, COST[k]); p.left[k]--;
      emit(st, { t: 'build', who: i, k, at: a.at });
      log(st, p.name + ' construit ' + (k === 'city' ? 'une usine' : k === 'settle' ? 'une gare' : k === 'ship' ? 'un navire' : 'un rail') + '.');
      if (k === 'settle') claimIsle(st, i, a.at);
      if (k !== 'city') updateLongest(st);
      checkWin(st, i);
      st.ver++;
      return null;
    }
    if (a.t === 'imp' || a.t === 'guard' || a.t === 'arm') {
      if (!st.cities) return 'Cette extension n\'est pas en jeu.';
      if (a.t === 'imp') {
        if (!COM.includes(a.k)) return 'Amélioration inconnue.';
        const lvl = p.imp[a.k] + 1;
        if (lvl > IMP_MAX) return 'Niveau maximum atteint.';
        if (!hasCity(st, i)) return 'Il faut au moins une usine.';
        if (p.com[a.k] < lvl) return 'Il faut ' + lvl + ' ' + COM_NAMES[a.k] + '.';
        p.com[a.k] -= lvl; p.imp[a.k] = lvl;
        emit(st, { t: 'imp', who: i, k: a.k, lvl });
        log(st, p.name + ' porte sa ' + TRACK_NAMES[a.k] + ' au niveau ' + lvl + '.');
        updateMetro(st, i, a.k);
      } else if (a.t === 'guard') {
        if (p.gd >= GUARD_MAX) return 'Vous avez déjà ' + GUARD_MAX + ' gardes.';
        if (!has(p.res, COST.guard)) return 'Pas assez de ressources.';
        pay(st, i, COST.guard); p.gd++;
        emit(st, { t: 'guard', who: i, gd: p.gd });
        log(st, p.name + ' engage un garde.');
      } else {
        if (p.ga >= p.gd) return p.gd ? 'Tous vos gardes sont déjà armés.' : 'Engagez d\'abord un garde.';
        if (!has(p.res, COST.arm)) return 'Pas assez de ressources.';
        pay(st, i, COST.arm); p.ga++;
        emit(st, { t: 'arm', who: i, ga: p.ga });
        log(st, p.name + ' arme un garde (' + p.ga + ' / ' + p.gd + ').');
      }
      checkWin(st, i);
      st.ver++;
      return null;
    }
    if (a.t === 'buy') {
      if (!st.deck.length) return 'Il n\'y a plus de cartes de progrès.';
      if (!has(p.res, COST.dev)) return 'Pas assez de ressources.';
      pay(st, i, COST.dev);
      const k = st.deck.pop();
      p.dev.push({ k, t: st.turnNo });
      emit(st, { t: 'buy', who: i, k, priv: [i] });
      log(st, p.name + ' achète une carte de progrès.');
      checkWin(st, i);
      st.ver++;
      return null;
    }
    if (a.t === 'bank') {
      if (!isRes(a.give) || !isRes(a.get) || a.give === a.get) return 'Échange inconnu.';
      const n = ratio(st, i, a.give);
      if (p.res[a.give] < n) return 'Il faut ' + n + ' ' + RES_NAMES[a.give] + '.';
      if (st.bank[a.get] < 1) return 'La banque n\'a plus de ' + RES_NAMES[a.get] + '.';
      p.res[a.give] -= n; st.bank[a.give] += n; p.res[a.get]++; st.bank[a.get]--;
      emit(st, { t: 'bank', who: i, give: a.give, get: a.get, k: n });
      log(st, p.name + ' échange ' + n + ' ' + RES_NAMES[a.give] + ' contre 1 ' + RES_NAMES[a.get] + ' à la banque.');
      st.ver++;
      return null;
    }
    if (a.t === 'offer') {
      const give = cleanRes(a.give), want = cleanRes(a.want);
      if (!give || !want || !total(give) || !total(want)) return 'Indiquez ce que vous donnez et ce que vous voulez.';
      if (RES.some(r => give[r] && want[r])) return 'Une même ressource ne peut pas être des deux côtés.';
      if (!has(p.res, give)) return 'Vous n\'avez pas ces cartes.';
      st.offer = { id: ++st.oid, from: i, give, want, resp: {} };
      emit(st, { t: 'offer', who: i, give, want });
      log(st, p.name + ' propose ' + resText(give) + ' contre ' + resText(want) + '.');
      st.ver++;
      return null;
    }
    if (a.t === 'deal') {
      const o = st.offer, k = a.with;
      if (!o || o.id !== a.id || o.from !== i) return 'Cette offre n\'est plus d\'actualité.';
      if (!Number.isInteger(k) || o.resp[k] !== true) return 'Ce joueur n\'a pas accepté.';
      const q = st.players[k];
      if (!has(p.res, o.give)) return 'Vous n\'avez plus ces cartes.';
      if (!has(q.res, o.want)) { o.resp[k] = false; st.ver++; return q.name + ' n\'a plus ces cartes.'; }
      RES.forEach(r => { p.res[r] += o.want[r] - o.give[r]; q.res[r] += o.give[r] - o.want[r]; });
      st.offer = null;
      emit(st, { t: 'trade', a: i, b: k, give: o.give, want: o.want });
      log(st, p.name + ' et ' + q.name + ' échangent ' + resText(o.give) + ' contre ' + resText(o.want) + '.');
      st.ver++;
      return null;
    }
    if (a.t === 'cancel') { st.offer = null; st.ver++; return null; }
    if (a.t === 'end') {
      log(st, p.name + ' termine son tour.');
      if (LAYOUTS[st.layout] && LAYOUTS[st.layout].special && st.players.length > 2) startSpecial(st);
      else nextTurn(st);
      st.ver++;
      return null;
    }
    return 'Action inconnue.';
  }

  // Nombre de cartes d'un joueur (dans une vue, les cartes des autres sont cachées : on a leur nombre).
  const cardsOf = p => p.res ? total(p.res) : (p.n || 0);
  // Joueurs à qui l'on peut voler en plaçant le Saboteur sur la tuile h (ou le Corsaire sur la case
  // de mer h : les propriétaires des navires de ses côtés).
  function victims(st, i, h) {
    const g = geo(st.hexes), out = [];
    const add = k => { if (k !== undefined && k !== i && !out.includes(k) && cardsOf(st.players[k]) > 0) out.push(k); };
    if (st.hexes[h] && st.hexes[h].t === 'sea') (g.he[h] || []).forEach(e => add(ships(st)[e]));
    else (g.hv[h] || []).forEach(v => { const b = bAt(st, v); if (b) add(b[0]); });
    return out;
  }

  /* ===== Vue d'un joueur : ses cartes ; des autres, seulement le nombre (tout à la fin) ===== */
  function view(st, me) {
    const open = st.phase === 'over';
    const ev = (st.ev || []).map(e => {
      if (!e.priv || e.priv.includes(me) || open) { const c = Object.assign({}, e); delete c.priv; return c; }
      const c = Object.assign({}, e); delete c.priv; delete c.r; delete c.k; if (e.t === 'buy') c.k = null; return c;
    });
    return {
      ver: st.ver, phase: st.phase, me, turn: st.turn, step: st.step, win: st.win, layout: st.layout,
      hexes: st.hexes.map(h => Object.assign({}, h)), ports: st.ports.map(p => Object.assign({}, p)), robber: st.robber,
      builds: JSON.parse(JSON.stringify(st.builds)), roads: Object.assign({}, st.roads),
      cities: !!st.cities, lud: st.lud ? Object.assign({}, st.lud) : null, metro: Object.assign({}, st.metro || { p: -1, t: -1, a: -1 }), evd: st.evd || 0,
      ships: Object.assign({}, ships(st)), pirate: st.pirate === undefined ? -1 : st.pirate, isles: Object.assign({}, st.isles || {}), bank: Object.assign({}, st.bank), deck: st.deck.length,
      si: st.si, order: st.order.slice(), lastV: st.lastV, turnNo: st.turnNo, dice: st.dice ? st.dice.slice() : null,
      disc: Object.assign({}, st.disc), after: st.after, sbp: st.sbp, sbq: (st.sbq || []).slice(), actor: actor(st), free: st.free, devPlayed: st.devPlayed,
      offer: st.offer ? JSON.parse(JSON.stringify(st.offer)) : null,
      longest: st.longest, army: st.army, lens: st.lens.slice(), winner: st.winner,
      players: st.players.map((p, k) => {
        const mine = k === me || open;
        return { name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, n: total(p.res), res: mine ? Object.assign({}, p.res) : null,
          devN: p.dev.length, dev: mine ? p.dev.map(d => Object.assign({}, d)) : null, knights: p.knights, left: Object.assign({}, p.left),
          vp: publicVP(st, k), vpAll: mine ? vp(st, k) : null,
          com: mine && p.com ? Object.assign({}, p.com) : null, cn: p.com ? COM.reduce((n, x) => n + p.com[x], 0) : 0,
          imp: Object.assign({}, p.imp || emptyCom()), gd: p.gd || 0, ga: p.ga || 0, hero: p.hero || 0 };
      }),
      last: ev.length ? ev[ev.length - 1] : st.last, ev, log: st.log.slice(-10)
    };
  }

  /* ===== Bots =====
     Trois niveaux (opts.level 0, 1, 2). Ils ne regardent que ce qu'un joueur voit (leurs cartes,
     le plateau, le nombre de cartes des autres). Ils ne proposent pas d'échanges aux joueurs,
     mais répondent à ceux qu'on leur propose et commercent avec la banque. */
  function prodOf(st, p) {
    const g = geo(st.hexes), pr = emptyRes();
    for (const v in st.builds) {
      const b = st.builds[v];
      if (b[0] !== p) continue;
      g.V[+v].hexes.forEach(h => { const x = st.hexes[h], r = TERRAIN[x.t]; if (r && x.n) pr[r] += (PIPS[x.n] || 0) * b[1] * (h === st.robber ? 0.3 : 1); });
    }
    return pr;
  }
  // Valeur d'un coin pour y poser une gare.
  function spotValue(st, p, v, pr) {
    const g = geo(st.hexes);
    pr = pr || prodOf(st, p);
    let val = 0;
    const seen = {};
    g.V[v].hexes.forEach(h => {
      const x = st.hexes[h], r = TERRAIN[x.t];
      if (!r || !x.n) return;
      const pip = (PIPS[x.n] || 0) * (h === st.robber ? 0.4 : 1);
      val += pip * (r === 'b' || r === 'c' ? 1.1 : 1);
      if (!pr[r] && !seen[r]) val += 2.2;
      seen[r] = 1;
    });
    st.ports.forEach(pt => {
      const e = g.Ed[pt.e];
      if (e.a !== v && e.b !== v) return;
      val += pt.k === 'any' ? 1.5 : (pr[pt.k] || 0) >= 5 || seen[pt.k] ? 2.5 : 0.8;
    });
    // Île lointaine sans comptoir : un point de plus.
    if (st.phase === 'play') { const id = isleOf(st, v); if (id && st.isles && st.isles[id] === undefined) val += 4; }
    return val;
  }
  const missing = (res, cost) => RES.reduce((n, r) => n + Math.max(0, (cost[r] || 0) - (res[r] || 0)), 0);

  // Meilleur chemin vers un coin où poser une gare : jusqu'à 3 rails, ou 5 navires.
  // Renvoie le premier côté à construire, son genre (road ou ship) et la valeur du chemin.
  function roadPlan(st, p) {
    const g = geo(st.hexes), pr = prodOf(st, p), sh = ships(st), q = st.players[p];
    const foreign = v => { const b = bAt(st, v); return !!b && b[0] !== p; };
    const kinds = ['road', 'ship'].filter(k => q.left[k] > 0);
    const queue = [], seen = {};
    const add = (v, kind) => { if (!kinds.includes(kind) || seen[v + kind]) return; seen[v + kind] = 1; queue.push({ v, d: 0, first: -1, fk: null, kind }); };
    for (const k in st.roads) if (st.roads[k] === p) { const e = g.Ed[+k]; [e.a, e.b].forEach(v => { if (!foreign(v)) add(v, 'road'); }); }
    for (const k in sh) if (sh[k] === p) { const e = g.Ed[+k]; [e.a, e.b].forEach(v => { if (!foreign(v)) add(v, 'ship'); }); }
    for (const v in st.builds) if (st.builds[v][0] === p) { add(+v, 'road'); if (st.pirate >= 0) add(+v, 'ship'); }
    let best = null, bk = null, bv = -Infinity;
    while (queue.length) {
      const cur = queue.shift(), ship = cur.kind === 'ship';
      if (cur.d >= (ship ? 5 : 3)) continue;
      for (const e of g.V[cur.v].edges) {
        if (!freeEdge(st, e)) continue;
        if (ship ? !seaEdge(st, e) || pirateEdge(st, e) : !landEdge(st, e)) continue;
        const u = other(g.Ed[e], cur.v);
        if (seen[u + cur.kind] || foreign(u)) continue;
        seen[u + cur.kind] = 1;
        const first = cur.first < 0 ? e : cur.first, fk = cur.first < 0 ? cur.kind : cur.fk;
        if (freeSpot(st, u)) { const val = spotValue(st, p, u, pr) - (cur.d + 1) * (ship ? 1.6 : 2.2); if (val > bv) { bv = val; best = first; bk = fk; } }
        queue.push({ v: u, d: cur.d + 1, first, fk, kind: cur.kind });
      }
    }
    if (best === null) {
      // Pas de coin libre en vue : un rail qui allonge la ligne (pour la Grande ligne).
      const rs = q.left.road ? spots(st, p, 'road') : [];
      if (!rs.length) return null;
      let bl = -1;
      rs.forEach(e => { st.roads[e] = p; const n = roadLen(st, p); delete st.roads[e]; if (n > bl) { bl = n; best = e; } });
      return { e: best, kind: 'road', val: -5 };
    }
    return { e: best, kind: bk, val: bv };
  }
  function bestSpot(st, p, list, R, noise) {
    let best = -1, bv = -Infinity;
    const pr = prodOf(st, p);
    list.forEach(v => { const val = spotValue(st, p, v, pr) + R() * (noise || 0.01); if (val > bv) { bv = val; best = v; } });
    return best;
  }
  // Ce que le bot cherche à construire, dans l'ordre.
  function goals(st, p) {
    const q = st.players[p], out = [];
    if (q.left.city && spots(st, p, 'city').length) out.push('city');
    if (q.left.settle && spots(st, p, 'settle').length) out.push('settle');
    else if ((q.left.road || q.left.ship) && q.left.settle) out.push('road');
    if (st.deck.length) out.push('dev');
    return out;
  }
  // Un échange avec la banque qui rapproche de l'objectif, ou null.
  function bankStep(st, p, cost) {
    const q = st.players[p];
    const short = RES.filter(r => (q.res[r] || 0) < (cost[r] || 0) && st.bank[r] > 0);
    if (!short.length) return null;
    const need = missing(q.res, cost);
    let can = 0, giveR = null;
    RES.forEach(r => {
      const spare = q.res[r] - (cost[r] || 0), n = ratio(st, p, r);
      if (spare >= n) { can += Math.floor(spare / n); if (!giveR || spare - n > q.res[giveR] - (cost[giveR] || 0) - ratio(st, p, giveR)) giveR = r; }
    });
    if (can < need || !giveR) return null;
    return { t: 'bank', give: giveR, get: short[0] };
  }
  function discardPick(st, p, n) {
    const q = st.players[p], res = Object.assign({}, q.res), out = emptyRes();
    const gl = goals(st, p), keep = gl.length ? COST[gl[0]] : {};
    for (let k = 0; k < n; k++) {
      let r = RES.filter(x => res[x] > 0).sort((a, b) => (res[b] - (keep[b] || 0)) - (res[a] - (keep[a] || 0)))[0];
      res[r]--; out[r]++;
    }
    return out;
  }
  function robberPick(st, p) {
    const g = geo(st.hexes);
    let best = -1, bv = -Infinity, from = -1;
    st.hexes.forEach((h, hi) => {
      if (hi === st.robber || !isLand(h)) return;
      let val = 0, mine = false;
      g.hv[hi].forEach(v => {
        const b = bAt(st, v);
        if (!b) return;
        if (b[0] === p) mine = true;
        else val += (PIPS[h.n] || 0) * b[1] * (1 + publicVP(st, b[0]) / 4) + (total(st.players[b[0]].res) ? 1 : 0);
      });
      if (mine) val -= 20;
      if (val > bv) { bv = val; best = hi; }
    });
    const vs = victims(st, p, best);
    if (vs.length) from = vs.sort((a, b) => publicVP(st, b) - publicVP(st, a) || total(st.players[b].res) - total(st.players[a].res))[0];
    return { t: 'robber', h: best, from };
  }
  const playable = (st, p, k) => !st.devPlayed && st.players[p].dev.some(d => d.k === k && d.t < st.turnNo);
  const robberOnMe = (st, p) => geo(st.hexes).hv[st.robber].some(v => { const b = bAt(st, v); return b && b[0] === p; });

  // Réponse d'un bot à une offre.
  function replyFor(st, p, R, level) {
    const o = st.offer, q = st.players[p];
    if (!has(q.res, o.want)) return { t: 'reply', id: o.id, ok: false };
    if (publicVP(st, o.from) >= st.win - 2 && level >= 1) return { t: 'reply', id: o.id, ok: false };
    if (level === 0) return { t: 'reply', id: o.id, ok: R() < 0.35 };
    const gl = goals(st, p);
    const cost = gl.length ? COST[gl[0]] : COST.dev;
    const after = emptyRes();
    RES.forEach(r => { after[r] = q.res[r] - o.want[r] + o.give[r]; });
    const before = missing(q.res, cost), now = missing(after, cost);
    const gain = total(o.give) - total(o.want);
    const ok = now < before ? gain >= -1 : now === before && gain >= 1;
    return { t: 'reply', id: o.id, ok };
  }

  function botAction(st, i, opts, rng) {
    opts = opts || {};
    const R = rng || rngDefault;
    const level = opts.level == null ? 1 : opts.level;
    if (st.phase === 'over') return null;
    const q = st.players[i];
    if (st.step === 'discard' && st.disc[i]) return { t: 'discard', res: discardPick(st, i, st.disc[i]) };
    if (st.offer && st.offer.from !== i && st.offer.resp[i] === undefined && st.turn !== i) return replyFor(st, i, R, level);
    if (st.step === 'special') {
      if (st.sbp !== i) return null;
      // Construire ce qui est déjà payable, sans échanger.
      for (const k of goals(st, i)) {
        const pl = k === 'road' ? roadPlan(st, i) : null;
        if (k === 'road' ? !pl || pl.e < 0 || pl.val <= -5 || !has(q.res, COST[pl.kind]) : !has(q.res, COST[k])) continue;
        if (level === 0 && R() < 0.4) break;
        if (k === 'dev') return { t: 'buy' };
        if (k === 'road') return { t: 'build', k: pl.kind, at: pl.e };
        return { t: 'build', k, at: bestSpot(st, i, spots(st, i, k), R) };
      }
      return { t: 'pass' };
    }
    if (st.turn !== i) return null;
    if (st.phase === 'setup') {
      if (st.step === 'settle') return { t: 'settle', v: bestSpot(st, i, spots(st, i, 'settle'), R, level === 0 ? 6 : level === 1 ? 1.5 : 0.01) };
      // Rail vers le meilleur coin libre à deux pas.
      const g = geo(st.hexes);
      let best = -1, bv = -Infinity;
      spots(st, i, 'road').forEach(e => {
        const u = other(g.Ed[e], st.lastV);
        let val = R() * 0.5;
        g.V[u].adj.forEach(w => { if (w !== st.lastV && freeSpot(st, w)) val = Math.max(val, spotValue(st, i, w) + R() * 0.5); });
        if (val > bv) { bv = val; best = e; }
      });
      return { t: 'road', e: best };
    }
    if (st.step === 'discard') return null;
    if (st.step === 'robber') return robberPick(st, i);
    if (st.step === 'roads') { const pl = roadPlan(st, i); return pl && pl.e >= 0 ? { t: 'build', k: pl.kind, at: pl.e } : { t: 'done' }; }
    if (st.step === 'roll') {
      if (level >= 1 && playable(st, i, 'knight') && (robberOnMe(st, i) || (level >= 2 && q.knights >= 2 && st.army !== i))) return { t: 'dev', k: 'knight' };
      return { t: 'roll' };
    }
    // ----- Tour principal -----
    if (st.acts > 40) return { t: 'end' };
    if (st.offer && st.offer.from === i) return { t: 'cancel' };
    const gl = goals(st, i);
    // Cartes de progrès
    if (!st.devPlayed && level >= 1) {
      if (playable(st, i, 'knight') && (robberOnMe(st, i) || q.knights + 1 >= 3 && st.army !== i)) return { t: 'dev', k: 'knight' };
      if (playable(st, i, 'road') && q.left.road && gl.includes('road')) return { t: 'dev', k: 'road' };
      if (playable(st, i, 'plenty') && gl.length) {
        const cost = COST[gl[0]], need = [];
        RES.forEach(r => { for (let n = q.res[r]; n < (cost[r] || 0); n++) need.push(r); });
        if (need.length && need.length <= 2) {
          while (need.length < 2) need.push(RES.slice().sort((a, b) => q.res[a] - q.res[b])[0]);
          const want = emptyRes(); need.forEach(r => want[r]++);
          if (has(st.bank, want)) return { t: 'dev', k: 'plenty', res: need };
        }
      }
      if (playable(st, i, 'mono')) {
        const others = st.players.reduce((n, p, k) => n + (k === i ? 0 : total(p.res)), 0);
        if (others >= 7) { const pr = prodOf(st, i); return { t: 'dev', k: 'mono', res: RES.slice().sort((a, b) => pr[a] - pr[b])[0] }; }
      }
    }
    if (level === 0 && R() < 0.25) return { t: 'end' };
    // Cités et Luddites : améliorations dès que possible, gardes quand l'attaque approche.
    if (st.cities) {
      const c = cityBot(st, i, level, R);
      if (c) return c;
    }
    let plan;
    const planOf = () => plan === undefined ? (plan = roadPlan(st, i)) : plan;
    for (const k of gl) {
      let cost = COST[k];
      if (k === 'road') {
        const pl = planOf();
        if (!pl || pl.e < 0) continue;
        cost = COST[pl.kind];
        if (has(q.res, cost)) { if (pl.val > -5 || total(q.res) > 7) return { t: 'build', k: pl.kind, at: pl.e }; continue; }
        if (pl.val <= -5) continue;
      } else if (has(q.res, cost)) {
        if (k === 'dev') return { t: 'buy' };
        return { t: 'build', k, at: bestSpot(st, i, spots(st, i, k), R) };
      }
      if (level >= 1) { const b = bankStep(st, i, cost); if (b) return b; }
      // Ne pas gaspiller sur un objectif secondaire si le premier est proche.
      if (k !== 'dev' && missing(q.res, cost) <= 1 && level >= 2) break;
    }
    // Trop de cartes (risque de 7) : convertir quelque chose.
    if (total(q.res) > 7 && st.deck.length && has(q.res, COST.dev)) return { t: 'buy' };
    return { t: 'end' };
  }

  function cityBot(st, i, level, R) {
    const q = st.players[i];
    if (hasCity(st, i)) {
      const ks = COM.slice().sort((a, b) => q.com[b] - q.com[a] || q.imp[b] - q.imp[a]);
      for (const k of ks) if (q.imp[k] < IMP_MAX && q.com[k] > q.imp[k] && (level > 0 || R() < 0.6)) return { t: 'imp', k };
    }
    const L = st.lud, near = L.pos >= L.max - (level >= 2 ? 3 : 2);
    if (!near || level === 0 && R() < 0.5) return null;
    const mine = Object.keys(st.builds).filter(v => st.builds[v][0] === i && st.builds[v][1] === 2).length;
    if (!mine && level < 2) return null;
    if (q.ga < q.gd && has(q.res, COST.arm)) return { t: 'arm' };
    if (q.gd < Math.min(GUARD_MAX, mine + 1) && has(q.res, COST.guard) && total(q.res) >= 3) return { t: 'guard' };
    return null;
  }

  // Qui doit agir maintenant parmi les bots (ou -1) : défausses, réponses aux offres, joueur du tour.
  function botDue(st) {
    if (st.phase === 'over') return -1;
    if (st.step === 'discard') {
      for (const k in st.disc) if (st.players[+k].bot) return +k;
      return -1;
    }
    if (st.step === 'special') return st.sbp >= 0 && st.players[st.sbp].bot ? st.sbp : -1;
    if (st.offer) {
      const k = st.players.findIndex((p, j) => p.bot && j !== st.offer.from && st.offer.resp[j] === undefined);
      if (k >= 0) return k;
      if (!st.players[st.offer.from].bot) return -1;
    }
    return st.players[st.turn].bot ? st.turn : -1;
  }
  // Coup de secours (ne jamais bloquer une partie).
  function fallback(st, i) {
    if (st.step === 'discard' && st.disc[i]) return { t: 'discard', res: discardPick(st, i, st.disc[i]) };
    if (st.offer && st.offer.from !== i && st.turn !== i) return { t: 'reply', id: st.offer.id, ok: false };
    if (st.step === 'special') return st.sbp === i ? { t: 'pass' } : null;
    if (st.turn !== i) return null;
    if (st.phase === 'setup') return st.step === 'settle' ? { t: 'settle', v: spots(st, i, 'settle')[0] } : { t: 'road', e: spots(st, i, 'road')[0] };
    if (st.step === 'roll') return { t: 'roll' };
    if (st.step === 'robber') { const h = st.hexes.findIndex((x, k) => isLand(x) && k !== st.robber); return { t: 'robber', h, from: victims(st, i, h)[0] }; }
    if (st.step === 'roads') return { t: 'done' };
    return { t: 'end' };
  }
  // Joueur dont on attend le coup (pour l'affichage) : celui du tour.
  function actor(st) { return st.phase === 'over' ? -1 : st.step === 'special' ? st.sbp : st.turn; }

  const api = { COM, COM_NAMES, COM_OF, TRACK_NAMES, LUD_MAX, GUARD_MAX, IMP_MAX, hasCity, MAXP, MINP, WIN, WINS, layoutFor, RES, RES_NAMES, TERRAIN, TERRAIN_NAMES, COST, PIECES, DEV_NAMES, BUILD_NAMES, PIPS, LAYOUTS,
    ISLE_VP, isLand,
    geo, center, edgeOf, total, has, emptyRes, resText, freeSpot, canSettle, canRoad, canShip, canCity, spots, isleOf, ratio, publicVP, vp, roadLen,
    victims, newGame, apply, view, botAction, botDue, fallback, actor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VapeurEngine = api;
})(typeof window !== 'undefined' ? window : this);
