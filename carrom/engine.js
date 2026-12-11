/* Néon Arcade : moteur du carrom (règles, physique, bots).
   Aucune dépendance. window.CarromEngine dans le navigateur, require() dans Node.

   Unités : millimètres et secondes. Le plateau est un carré de 740 mm, centré sur (0, 0),
   l'axe y vers le bas (comme l'écran). Côté 0 en bas, 1 à droite, 2 en haut, 3 à gauche.

   DÉTERMINISME : la simulation d'un tir n'utilise que + - * / et Math.sqrt, qui donnent
   exactement le même résultat dans tous les navigateurs (IEEE 754). Les invités rejouent donc
   le tir de l'hôte à l'identique à partir de la position de départ (last.before) et du tir.
   L'hôte reste l'arbitre : son état final fait foi. */
(function (root) {
  'use strict';

  const H = 370;            // demi-côté de la surface de jeu
  const RC = 15.9;          // rayon d'un pion
  const RS = 20.6;          // rayon du palet (striker)
  const MC = 5.5, MS = 15;  // masses (g)
  const POCKET = 347;       // centre des poches : (±347, ±347)
  const PR = 22.5;          // rayon des poches
  const BL = 252;           // distance du centre à la ligne de base
  const XMAX = 218;         // le palet se place entre -218 et +218 sur sa ligne de base
  const DECEL = 1500;       // freinage (mm/s²)
  const VMAX = 5000;        // vitesse maximale du palet (mm/s)
  const EB = 0.9;           // élasticité entre pièces
  const EW = 0.72;          // élasticité des bandes
  const DT = 1 / 600;       // pas de simulation
  const MAXT = 15;          // un tir ne dure jamais plus de 15 s simulées
  const NCOIN = 9;
  const TARGET = 25, MAXBOARDS = 8, QUEEN_PTS = 3, QUEEN_LIMIT = 22;
  const COL = ['w', 'b'];   // équipe 0 : pions clairs (cyan), équipe 1 : pions sombres (magenta)
  const POCKETS = [[-POCKET, -POCKET], [POCKET, -POCKET], [POCKET, POCKET], [-POCKET, POCKET]];

  // Repère de chaque côté : f = « vers l'avant » (vers le centre), r = la droite du joueur.
  // Composantes entières : les rotations sont exactes.
  const FWD = [[0, -1], [-1, 0], [0, 1], [1, 0]];
  function frame(side) { const f = FWD[side & 3]; return { f, r: [-f[1], f[0]] }; }
  // Position du palet sur la ligne de base du côté `side`, à l'abscisse locale x.
  function basePos(side, x) { const { f, r } = frame(side); return [r[0] * x - f[0] * BL, r[1] * x - f[1] * BL]; }
  // Vitesse locale (vx vers la droite, vy vers l'avant) → vitesse sur le plateau.
  function toBoardVel(side, vx, vy) { const { f, r } = frame(side); return [r[0] * vx + f[0] * vy, r[1] * vx + f[1] * vy]; }

  /* ===== Physique ===== */
  function Sim(pieces, striker) {
    this.b = pieces.filter(p => p.on).map(p => ({ id: p.id, k: p.k, x: p.x, y: p.y, vx: 0, vy: 0, r: RC, m: MC, on: true }));
    if (striker) this.b.push({ id: 'S', k: 's', x: striker.x, y: striker.y, vx: striker.vx, vy: striker.vy, r: RS, m: MS, on: true });
    this.t = 0; this.done = false; this.pk = []; this.foul = false; this.hits = 0;
  }
  // Avance d'un pas ; renvoie les événements (chocs, bandes, poches) pour le son et les effets.
  Sim.prototype.step = function () {
    const b = this.b, n = b.length, ev = [];
    let moving = 0;
    for (let i = 0; i < n; i++) {
      const p = b[i];
      if (!p.on || (p.vx === 0 && p.vy === 0)) continue;
      const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy), ns = sp - DECEL * DT;
      if (ns <= 0) { p.vx = 0; p.vy = 0; continue; }
      const k = ns / sp; p.vx *= k; p.vy *= k;
      p.x += p.vx * DT; p.y += p.vy * DT;
      moving++;
      // Poches (avant les bandes, pour que les pièces filent dans les coins).
      for (let q = 0; q < 4; q++) {
        const dx = p.x - POCKETS[q][0], dy = p.y - POCKETS[q][1];
        if (dx * dx + dy * dy < PR * PR) {
          p.on = false; p.vx = 0; p.vy = 0; p.x = POCKETS[q][0]; p.y = POCKETS[q][1];
          ev.push({ t: 'pocket', id: p.id, k: p.k, q, x: p.x, y: p.y, s: sp });
          if (p.k === 's') this.foul = true; else this.pk.push(p.id);
          break;
        }
      }
      if (!p.on) continue;
      const lim = H - p.r;
      if (p.x > lim) { p.x = 2 * lim - p.x; ev.push({ t: 'wall', x: H, y: p.y, s: p.vx }); p.vx = -p.vx * EW; }
      else if (p.x < -lim) { p.x = -2 * lim - p.x; ev.push({ t: 'wall', x: -H, y: p.y, s: -p.vx }); p.vx = -p.vx * EW; }
      if (p.y > lim) { p.y = 2 * lim - p.y; ev.push({ t: 'wall', x: p.x, y: H, s: p.vy }); p.vy = -p.vy * EW; }
      else if (p.y < -lim) { p.y = -2 * lim - p.y; ev.push({ t: 'wall', x: p.x, y: -H, s: -p.vy }); p.vy = -p.vy * EW; }
    }
    // Chocs entre pièces : au moins l'une des deux bouge.
    for (let i = 0; i < n; i++) {
      const a = b[i]; if (!a.on) continue;
      const am = a.vx !== 0 || a.vy !== 0;
      for (let j = i + 1; j < n; j++) {
        const c = b[j]; if (!c.on) continue;
        if (!am && c.vx === 0 && c.vy === 0) continue;
        const dx = c.x - a.x, dy = c.y - a.y, rr = a.r + c.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        let d = Math.sqrt(d2), nx, ny;
        if (d > 1e-9) { nx = dx / d; ny = dy / d; } else { nx = 1; ny = 0; d = 0; }
        const ia = 1 / a.m, ic = 1 / c.m, it = ia + ic;
        // Séparation proportionnelle à l'inverse des masses.
        const ov = rr - d;
        a.x -= nx * ov * ia / it; a.y -= ny * ov * ia / it;
        c.x += nx * ov * ic / it; c.y += ny * ov * ic / it;
        const vr = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (vr >= 0) continue; // déjà en train de s'éloigner
        const J = -(1 + EB) * vr / it;
        a.vx -= J * ia * nx; a.vy -= J * ia * ny;
        c.vx += J * ic * nx; c.vy += J * ic * ny;
        this.hits++;
        ev.push({ t: 'hit', a: a.k, c: c.k, x: a.x + nx * a.r, y: a.y + ny * a.r, s: -vr });
      }
    }
    this.t += DT;
    if (moving === 0 || this.t >= MAXT) this.done = true;
    return ev;
  };
  Sim.prototype.run = function () { while (!this.done) this.step(); return this; };

  /* ===== Partie ===== */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // Disposition de départ : la reine au centre, 6 pions autour, 12 sur le second cercle, en alternance.
  function rack() {
    const pieces = [{ id: 0, k: 'q', x: 0, y: 0, on: true }];
    let w = 1, bl = 10;
    const ring = (n, R, off) => {
      for (let i = 0; i < n; i++) {
        const a = off + i * 2 * Math.PI / n, k = i % 2 ? 'b' : 'w';
        // Positions arrondies au micromètre : nettes et identiques partout une fois transmises.
        pieces.push({ id: k === 'w' ? w++ : bl++, k, x: Math.round(Math.sin(a) * R * 1000) / 1000, y: Math.round(-Math.cos(a) * R * 1000) / 1000, on: true });
      }
    };
    ring(6, 32.2, 0);
    ring(12, 64.6, Math.PI / 12);
    return pieces.sort((a, b) => a.id - b.id);
  }

  function newGame(players, opts) {
    opts = opts || {};
    const n = players.length === 4 ? 4 : 2;
    const G = {
      ver: 0, phase: 'play', n, mode: opts.mode === 'match' ? 'match' : 'board',
      players: players.slice(0, n).map((p, i) => ({ name: String(p.name || 'Joueur').slice(0, 20), bot: !!p.bot, pid: p.pid || null, side: n === 4 ? i : i * 2, team: i % 2 })),
      scores: [0, 0], board: 0, boards: [], winner: null,
      pieces: [], queen: { st: 'on', team: null }, due: [0, 0], turn: 0, breaker: 0, first: true, shots: 0, last: null
    };
    newBoard(G);
    G.ver = 1;
    return G;
  }
  function newBoard(G) {
    G.board++;
    G.pieces = rack();
    G.queen = { st: 'on', team: null };
    G.due = [0, 0];
    G.breaker = (G.board - 1) % G.n;
    G.turn = G.breaker;
    G.first = true;
    G.phase = 'play';
  }

  const onCount = (G, k) => G.pieces.filter(p => p.k === k && p.on).length;
  const offCount = (G, k) => G.pieces.filter(p => p.k === k && !p.on).length;

  // Grille de places autour du centre, de la plus proche à la plus lointaine (entiers : déterministe).
  const SPOTS = [];
  for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) SPOTS.push([i * 5, j * 5]);
  SPOTS.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0]);
  function placeCenter(G, p) {
    for (const [x, y] of SPOTS) {
      if (G.pieces.every(o => !o.on || o === p || (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) >= (2 * RC + 0.5) * (2 * RC + 0.5))) {
        p.x = x; p.y = y; p.on = true; return;
      }
    }
    p.x = 0; p.y = 0; p.on = true; // plateau saturé au centre : n'arrive pas en pratique
  }
  // Rend un pion empoché de la couleur k (le dernier rentré) au centre.
  function returnCoin(G, k, pref) {
    let p = pref && pref.length ? G.pieces.find(o => o.id === pref[pref.length - 1] && !o.on) : null;
    if (!p) { const off = G.pieces.filter(o => o.k === k && !o.on); p = off[off.length - 1]; }
    if (!p) return false;
    placeCenter(G, p);
    return true;
  }

  // Le palet peut-il être posé là ? (sur sa ligne de base, sans toucher de pion)
  function canPlace(G, side, x) {
    if (!(typeof x === 'number' && isFinite(x)) || x < -XMAX || x > XMAX) return false;
    const [sx, sy] = basePos(side, x), m = RS + RC;
    return G.pieces.every(o => !o.on || (o.x - sx) * (o.x - sx) + (o.y - sy) * (o.y - sy) >= m * m);
  }
  // Place libre la plus proche de x sur la ligne de base.
  function nearestPlace(G, side, x) {
    x = Math.max(-XMAX, Math.min(XMAX, +x || 0));
    for (let d = 0; d <= 2 * XMAX; d += 2) {
      if (canPlace(G, side, x + d)) return x + d;
      if (canPlace(G, side, x - d)) return x - d;
    }
    return null;
  }

  function checkShot(G, i, a) {
    const pl = G.players[i];
    if (!pl) return 'Joueur inconnu.';
    if (G.phase !== 'play') return 'La partie n\'est pas en cours.';
    if (G.turn !== i) return 'Ce n\'est pas votre tour.';
    const ok = v => typeof v === 'number' && isFinite(v);
    if (!ok(a.x) || !ok(a.vx) || !ok(a.vy)) return 'Tir invalide.';
    if (!canPlace(G, pl.side, a.x)) return 'Le palet doit être sur votre ligne de base, sans toucher de pion.';
    const sp = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
    if (sp < 40) return 'Tir trop faible.';
    if (sp > VMAX * 1.0001) return 'Tir trop puissant.';
    if (a.vy <= 0) return 'Le palet doit partir vers l\'avant.';
    return null;
  }

  // Simule le tir et l'applique (le joueur i tire). Renvoie une erreur ou null.
  function shoot(G, i, a) {
    const err = checkShot(G, i, a);
    if (err) return err;
    const pl = G.players[i];
    const before = G.pieces.map(p => ({ id: p.id, k: p.k, x: p.x, y: p.y, on: p.on }));
    const [sx, sy] = basePos(pl.side, a.x), [vx, vy] = toBoardVel(pl.side, a.vx, a.vy);
    const sim = new Sim(G.pieces, { x: sx, y: sy, vx, vy }).run();
    // Positions finales
    const byId = {}; sim.b.forEach(p => { byId[p.id] = p; });
    G.pieces.forEach(p => { const s = byId[p.id]; if (s) { p.x = s.x; p.y = s.y; p.on = s.on; } });
    const res = resolve(G, i, sim.pk, sim.foul);
    G.shots++;
    G.last = { t: 'shot', who: i, side: pl.side, shot: { x: a.x, vx: a.vx, vy: a.vy }, before, pk: sim.pk, foul: sim.foul, dur: sim.t, hits: sim.hits, res, n: G.shots };
    G.first = false;
    endBoardIfDone(G, i);
    G.ver++;
    return null;
  }

  /* ===== Règles ===== */
  function resolve(G, i, pk, foul) {
    const team = G.players[i].team, own = COL[team], opp = COL[1 - team];
    const kind = id => G.pieces.find(p => p.id === id).k;
    const ownP = pk.filter(id => kind(id) === own), oppP = pk.filter(id => kind(id) === opp);
    const qP = pk.some(id => kind(id) === 'q');
    const msgs = [];
    const res = { own: ownP.length, opp: oppP.length, q: qP, foul, cov: false, qBack: false, viol: false, cont: false, due: 0 };
    const queen = G.pieces.find(p => p.k === 'q');

    // La reine
    if (qP) {
      if (foul) { placeCenter(G, queen); G.queen = { st: 'on', team: null }; res.qBack = true; msgs.push('Faute : la reine revient au centre.'); }
      else if (ownP.length) { G.queen = { st: 'cov', team }; res.cov = true; msgs.push('Reine couverte !'); }
      else { G.queen = { st: 'pend', team }; msgs.push('Reine empochée : couvrez-la au prochain tir !'); }
    } else if (G.queen.st === 'pend' && G.queen.team === team) {
      if (ownP.length && !foul) { G.queen = { st: 'cov', team }; res.cov = true; msgs.push('Reine couverte !'); }
      else { placeCenter(G, queen); G.queen = { st: 'on', team: null }; res.qBack = true; msgs.push('Reine non couverte : elle revient au centre.'); }
    }

    if (foul) {
      // Faute : les pions de sa couleur rentrés pendant ce tir reviennent, plus un pion de pénalité.
      ownP.forEach(() => returnCoin(G, own, ownP));
      if (!returnCoin(G, own)) { G.due[team]++; res.due = 1; }
      msgs.unshift('Faute : le palet est tombé dans une poche !');
    } else {
      // Pas le droit de rentrer le dernier pion d'une couleur tant que la reine n'est pas couverte.
      if (G.queen.st !== 'cov') {
        if (onCount(G, own) === 0) { returnCoin(G, own, ownP); res.viol = true; msgs.push('Il faut couvrir la reine avant votre dernier pion : il revient au centre.'); }
        if (onCount(G, opp) === 0) { returnCoin(G, opp, oppP); res.viol = true; msgs.push('Le dernier pion adverse ne peut pas tomber avant la reine : il revient au centre.'); }
      }
    }
    // Pénalités en attente : payées dès qu'un pion de la bonne couleur est rentré.
    for (let t = 0; t < 2; t++) while (G.due[t] > 0 && offCount(G, COL[t]) > 0) { returnCoin(G, COL[t]); G.due[t]--; }

    res.cont = !foul && !res.viol && (ownP.length > 0 || (qP && !res.qBack));
    if (!res.cont) {
      // Une reine en attente ne survit pas à la fin du tour.
      if (G.queen.st === 'pend') { placeCenter(G, queen); G.queen = { st: 'on', team: null }; res.qBack = true; }
      G.turn = (i + 1) % G.n;
    }
    res.msgs = msgs;
    return res;
  }

  function endBoardIfDone(G, i) {
    if (G.queen.st !== 'cov') return;
    const team = G.players[i].team;
    const empty = [onCount(G, COL[0]) === 0, onCount(G, COL[1]) === 0];
    if (!empty[0] && !empty[1]) return;
    const w = empty[team] ? team : 1 - team;
    const left = onCount(G, COL[1 - w]);
    const qb = G.queen.team === w && G.scores[w] < QUEEN_LIMIT ? QUEEN_PTS : 0;
    const pts = left + qb;
    G.scores[w] += pts;
    G.boards.push({ w, pts, left, qb });
    G.last.board = { w, pts, left, qb };
    if (G.mode === 'board' || G.scores[w] >= TARGET || G.board >= MAXBOARDS) {
      G.phase = 'over';
      G.winner = G.scores[0] === G.scores[1] ? null : (G.scores[0] > G.scores[1] ? 0 : 1);
    } else G.phase = 'boardover';
  }

  function apply(G, i, a) {
    if (!a || typeof a !== 'object') return 'Action inconnue.';
    if (a.t === 'shot') return shoot(G, i, a);
    if (a.t === 'next') {
      if (G.phase !== 'boardover') return 'Le plateau n\'est pas fini.';
      newBoard(G); G.last = { t: 'next', board: G.board }; G.ver++;
      return null;
    }
    return 'Action inconnue.';
  }

  // Ce que voit le joueur i (tout est visible au carrom).
  function view(G, i) {
    const v = clone(G);
    v.me = i;
    return v;
  }

  function teamName(G, t) {
    if (G.n === 4) return G.players.filter(p => p.team === t).map(p => p.name).join(' & ');
    return G.players[t].name;
  }

  /* ===== Bots =====
     Pour chaque pion visable et chaque poche, on cherche la « bille fantôme » (là où le palet doit
     toucher le pion pour l'envoyer dans la poche), des positions du palet qui y mènent sans obstacle,
     puis on simule réellement les meilleurs tirs, plus quelques tirs au hasard (rebonds heureux).
     Les niveaux jouent sur le nombre de tirs étudiés et l'imprécision de la main. */
  const LEVELS = [
    { k: 4, rnd: 3, ang: 0.06, pow: 0.16 },  // Rookie
    { k: 9, rnd: 6, ang: 0.022, pow: 0.07 }, // Pro
    { k: 16, rnd: 10, ang: 0.006, pow: 0.03 } // Champion
  ];
  function segDist2(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + dx * t - px, ey = ay + dy * t - py;
    return ex * ex + ey * ey;
  }
  const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  function evaluate(G, i, a) {
    const c = clone(G); c.last = null;
    if (shoot(c, i, a)) return -1e9;
    const r = c.last.res, team = G.players[i].team;
    let s = r.own * 10 - r.opp * 7 + (r.cov ? 14 : 0) + (r.q && !r.qBack ? 6 : 0) - (r.foul ? 22 : 0) - (r.viol ? 12 : 0) - (r.qBack && G.queen.st === 'pend' ? 8 : 0);
    if (c.last.board) s += c.last.board.w === team ? 200 : -200;
    if (r.cont) s += 3;
    return s;
  }

  function botShot(G, i, opts) {
    const L = LEVELS[opts && LEVELS[opts.level] ? opts.level : 1];
    const pl = G.players[i], side = pl.side, team = pl.team, own = COL[team];
    const { f, r } = frame(side);
    const ons = G.pieces.filter(p => p.on);
    const ownOn = ons.filter(p => p.k === own).length;
    const qOn = G.queen.st === 'on';
    const mk = (x, dx, dy, v) => { const d = Math.sqrt(dx * dx + dy * dy); return { t: 'shot', x, vx: (dx * r[0] + dy * r[1]) / d * v, vy: (dx * f[0] + dy * f[1]) / d * v }; };
    const cands = [];

    if (G.first) {
      // Casse : plein centre, fort.
      const x = (Math.random() - 0.5) * 40, s = basePos(side, x);
      cands.push({ a: mk(x, -s[0], -s[1], VMAX * (0.88 + Math.random() * 0.1)), h: 0 });
    } else {
      let targets = ons.filter(p => p.k === own);
      if (qOn && ownOn <= 1) targets = ons.filter(p => p.k === 'q'); // couvrir la reine avant le dernier pion
      else if (qOn) targets.push(ons.find(p => p.k === 'q'));
      const xs = []; for (let k = 0; k <= 24; k++) xs.push(-XMAX + k * XMAX / 12);
      for (const c of targets) {
        if (!c) continue;
        for (const [px, py] of POCKETS) {
          let ux = px - c.x, uy = py - c.y; const Lcp = Math.sqrt(ux * ux + uy * uy); ux /= Lcp; uy /= Lcp;
          const gx = c.x - ux * (RC + RS), gy = c.y - uy * (RC + RS);
          if (Math.abs(gx) > H - RS || Math.abs(gy) > H - RS) continue;
          if (ons.some(o => o !== c && segDist2(o.x, o.y, c.x, c.y, px, py) < (2 * RC - 1) * (2 * RC - 1))) continue;
          for (const x of xs) {
            if (!canPlace(G, side, x)) continue;
            const [sx, sy] = basePos(side, x);
            const dx = gx - sx, dy = gy - sy, Ld = Math.sqrt(dx * dx + dy * dy);
            if (dx * f[0] + dy * f[1] < 20) continue;
            const cut = (dx * ux + dy * uy) / Ld;
            if (cut < 0.3) continue;
            if (ons.some(o => o !== c && segDist2(o.x, o.y, sx, sy, gx, gy) < (RS + RC - 1) * (RS + RC - 1))) continue;
            const vc = Math.sqrt(2 * DECEL * Lcp + 380 * 380);
            const vh = vc / ((1 + EB) * MS / (MS + MC) * cut);
            const v0 = Math.sqrt(vh * vh + 2 * DECEL * Ld);
            if (v0 > VMAX) continue;
            cands.push({ a: mk(x, dx, dy, v0), h: cut * cut * 3 - Ld / 800 - Lcp / 900 + (c.k === 'q' ? 0.8 : 0) });
          }
        }
      }
      cands.sort((a, b) => b.h - a.h);
      cands.splice(L.k);
      // Quelques tirs au hasard vers un de ses pions : parfois un rebond fait mieux.
      const mine = ons.filter(p => p.k === own || (qOn && p.k === 'q'));
      for (let k = 0; k < L.rnd && mine.length; k++) {
        const c = mine[Math.floor(Math.random() * mine.length)];
        const x = nearestPlace(G, side, (Math.random() * 2 - 1) * XMAX);
        if (x === null) break;
        const [sx, sy] = basePos(side, x);
        const dx = c.x - sx, dy = c.y - sy;
        if (dx * f[0] + dy * f[1] < 20) continue;
        cands.push({ a: mk(x, dx, dy, VMAX * (0.35 + Math.random() * 0.55)), h: -5 });
      }
      if (!cands.length) { // rien de jouable : un tir franc vers le centre
        const x = nearestPlace(G, side, 0);
        if (x !== null) { const s = basePos(side, x); cands.push({ a: mk(x, -s[0] * 0.3 + (Math.random() - 0.5) * 60, -s[1] * 0.3 + (Math.random() - 0.5) * 60, VMAX * 0.6), h: -9 }); }
      }
    }
    if (!cands.length) return null;
    let best = null, bs = -Infinity;
    for (const c of cands) {
      const s = (cands.length > 1 ? evaluate(G, i, c.a) : 0) + c.h * 0.5;
      if (s > bs) { bs = s; best = c.a; }
    }
    // La main tremble un peu (selon le niveau).
    const th = gauss() * L.ang, k = Math.max(0.3, 1 + gauss() * L.pow);
    // Rotation d'un petit angle (la trigonométrie ne sert que chez l'hôte : le tir envoyé est exact).
    const cs = Math.cos(th), sn = Math.sin(th);
    let vx = (best.vx * cs - best.vy * sn) * k, vy = (best.vx * sn + best.vy * cs) * k;
    const sp = Math.sqrt(vx * vx + vy * vy);
    if (sp > VMAX) { vx *= VMAX / sp; vy *= VMAX / sp; }
    if (vy <= 1) vy = 1;
    return { t: 'shot', x: best.x, vx, vy };
  }

  const api = {
    H, RC, RS, MC, MS, POCKET, PR, POCKETS, BL, XMAX, DECEL, VMAX, DT, NCOIN, TARGET, MAXBOARDS, QUEEN_PTS, COL, LEVELS,
    frame, basePos, toBoardVel, Sim, newGame, apply, view, canPlace, nearestPlace, checkShot, botShot, onCount, offCount, teamName, clone
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CarromEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
