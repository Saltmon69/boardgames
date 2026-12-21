/* Mascarade : moteur de jeu pur (aucun accès à la page), utilisable dans le navigateur
   (window.MascaradeEngine) comme dans Node (require). Aucune dépendance : il tourne tel quel
   sur le serveur de jeu, qui fait le meneur et garde les rôles secrets.

   Jeu de rôles cachés de 4 à 12 joueurs. Deux camps : les Invités et les Assassins masqués.
   - Au début, chacun reçoit un rôle secret. Les Assassins se connaissent entre eux.
   - La nuit : les Assassins choisissent ensemble une victime ; l'Espion découvre le camp d'un
     joueur ; le Médecin protège un joueur (pas le même deux nuits de suite) ; l'Empoisonneuse
     (à partir de 8 joueurs) peut, une fois par partie, sauver la victime avec son antidote et,
     une fois par partie, empoisonner quelqu'un.
   - Le Doge (à partir de 6 joueurs) a une voix qui compte double aux votes.
   - Au matin, on découvre qui est mort (et son rôle, si l'option est choisie). Le Duelliste qui
     meurt tire aussitôt sur un joueur de son choix.
   - Le jour : débat (le chat, et les déclarations rapides : accuser, défendre, révéler une
     enquête, vraie ou fausse), puis vote public. Le joueur qui a le plus de voix est démasqué et
     quitte le bal ; en cas d'égalité, personne ne sort.
   - Les Invités gagnent quand tous les Assassins sont démasqués ; les Assassins gagnent dès
     qu'ils sont au moins aussi nombreux que les autres joueurs vivants.

   Le temps : chaque étape a une durée (st.endsAt, horloge de l'hôte ou du serveur). L'hôte
   appelle tick(st) quand elle est écoulée ; une étape finit plus tôt quand tout le monde a agi.
   Les vues donnent le temps restant (left, en ms) pour que chaque joueur affiche le compte à
   rebours avec sa propre horloge.

   Actions : { t:'ready', n }, { t:'night', n, target }, { t:'witch', n, heal, kill },
   { t:'shoot', n, target }, { t:'say', n, kind:'accuse'|'defend'|'claim', target, as },
   { t:'vote', n, target } (-1 : blanc), { t:'whisper', text } (Assassins, la nuit).
   n : numéro de l'étape (st.stepN) vu par le joueur, pour refuser une action périmée. */
(function (root) {
  'use strict';

  const MINP = 4, MAXP = 12;
  const DAYS = [60, 120, 180];                 // durée du débat (secondes)
  const MS = { intro: 15000, night: 45000, witch: 25000, dawn: 9000, vote: 45000, verdict: 9000, hunter: 25000 };
  const SAY_MAX = 4, WHISPER_MAX = 8, WHISPER_LEN = 160, FEED = 100;
  const ROLES = ['wolf', 'seer', 'doctor', 'witch', 'hunter', 'doge', 'villager'];
  const team = r => r === 'wolf' ? 'wolf' : 'good';
  const wolvesFor = n => n <= 5 ? 1 : n <= 8 ? 2 : 3;

  // Rôles distribués selon le nombre de joueurs.
  function deal(n, opts) {
    const list = [];
    for (let k = 0; k < wolvesFor(n); k++) list.push('wolf');
    list.push('seer');
    if (n >= 5) list.push('doctor');
    if (n >= 6) list.push('doge');
    if (n >= 7) list.push('hunter');
    if (n >= 8 && !(opts && opts.witch === false)) list.push('witch');
    while (list.length < n) list.push('villager');
    return list;
  }

  function shuffle(a, R) {
    for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(R() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
    return a;
  }
  const rnd = () => Math.random();
  const pickOne = (list, R) => list[Math.floor((R || rnd)() * list.length)];
  const clean = t => typeof t !== 'string' ? ''
    : Array.from(t.replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, WHISPER_LEN).join('');

  // Complète la table avec des bots jusqu'au minimum de joueurs.
  function pad(seats, names) {
    const out = seats.slice(0, MAXP), used = new Set(out.map(s => s.name));
    for (const b of names || []) { if (out.length >= MINP) break; if (!used.has(b)) { out.push({ name: b, bot: true }); used.add(b); } }
    for (let k = 1; out.length < MINP; k++) out.push({ name: 'Invité ' + k, bot: true });
    return out;
  }

  /* ===== Création ===== */
  function newGame(players, opts, rng) {
    opts = opts || {};
    const R = rng || rnd;
    const ps = players.slice(0, MAXP);
    const roles = shuffle(deal(ps.length, opts), R);
    const st = {
      ver: 0, phase: 'play', step: null, stepN: 0, endsAt: 0, dur: 0, cycle: 0,
      day: DAYS.includes(opts.day) ? opts.day : 120, reveal: opts.reveal !== false,
      players: ps.map((p, k) => ({ name: String(p.name || 'Invité').slice(0, 20), bot: !!p.bot, pid: p.pid || null, sub: false,
        role: roles[k], alive: true, died: null, know: {} })),
      night: null, lastGuard: -1, potions: { heal: true, kill: true },
      ready: {}, votes: {}, said: {}, hunters: [], after: null,
      side: null, winners: null, feed: [], wolfLog: [], claims: [], seq: 0,
      ai: ps.map(() => ({ sus: ps.map(() => R() * 0.6), reply: false }))
    };
    st.players.forEach((p, k) => { st.ai[k].sus[k] = -99; });
    setStep(st, 'intro');
    pub(st, { t: 'start', n: ps.length, comp: count(roles) });
    return st;
  }
  function count(roles) { const c = {}; roles.forEach(r => { c[r] = (c[r] || 0) + 1; }); return c; }

  const alive = st => st.players.map((p, k) => k).filter(k => st.players[k].alive);
  const aliveRole = (st, r) => alive(st).filter(k => st.players[k].role === r);
  const humansIn = (st, list) => list.filter(k => !st.players[k].bot);

  function setStep(st, step, now) {
    st.step = step; st.stepN++; st.ready = {};
    st.dur = step === 'day' ? st.day * 1000 : MS[step];
    st.endsAt = (now == null ? Date.now() : now) + st.dur;
  }
  function pub(st, e) {
    e.n = ++st.seq; e.c = st.cycle;
    st.feed.push(e);
    if (st.feed.length > FEED) st.feed.splice(0, st.feed.length - FEED);
    hear(st, e);
  }

  /* ===== Déroulement ===== */
  function startNight(st, now) {
    st.cycle++;
    st.night = { wolf: {}, seer: null, guard: null, victim: -1, heal: false, kill: -1 };
    st.players.forEach(p => { p.wh = 0; });
    setStep(st, 'night', now);
    pub(st, { t: 'night' });
  }
  function startDay(st, now) {
    st.said = {}; st.ai.forEach(a => { a.reply = false; });
    setStep(st, 'day', now);
    pub(st, { t: 'day' });
  }
  function kill(st, j, cause) {
    const p = st.players[j];
    if (!p || !p.alive) return null;
    p.alive = false; p.died = { c: st.cycle, cause };
    if (p.role === 'hunter') st.hunters.push(j);
    return { who: j, role: st.reveal ? p.role : null };
  }
  function winner(st) {
    const al = alive(st), w = al.filter(k => st.players[k].role === 'wolf').length;
    if (w === 0) return 'good';
    if (w >= al.length - w) return 'wolf';
    return null;
  }
  function finish(st, side) {
    st.phase = 'over'; st.side = side; st.step = 'over'; st.endsAt = 0;
    st.winners = st.players.map((p, k) => k).filter(k => team(st.players[k].role) === side);
    st.places = st.players.map(p => team(p.role) === side ? 1 : 2);   // profils : tout le camp gagnant est premier
    pub(st, { t: 'end', side, roles: st.players.map(p => p.role) });
  }
  // Après des morts : le Duelliste tire d'abord, puis on regarde si un camp a gagné.
  function afterDeaths(st, next, now) {
    if (st.hunters.length) { st.after = next; setStep(st, 'hunter', now); pub(st, { t: 'hunter', who: st.hunters[0] }); return; }
    const w = winner(st);
    if (w) return finish(st, w);
    if (next === 'day') startDay(st, now); else startNight(st, now);
  }

  // Cible des Assassins : la plus votée (au hasard entre ex æquo), sinon un joueur au hasard.
  function wolfTarget(st) {
    const tally = {};
    Object.values(st.night.wolf).forEach(t => { tally[t] = (tally[t] || 0) + 1; });
    const keys = Object.keys(tally).map(Number).filter(t => st.players[t] && st.players[t].alive && st.players[t].role !== 'wolf');
    if (keys.length) { const m = Math.max(...keys.map(t => tally[t])); return pickOne(keys.filter(t => tally[t] === m)); }
    const prey = alive(st).filter(k => st.players[k].role !== 'wolf');
    return prey.length ? pickOne(prey) : -1;
  }
  function nightDone(st) {
    const N = st.night, wolves = aliveRole(st, 'wolf');
    const tg = wolves.map(k => N.wolf[k]);
    if (tg.some(t => t == null) || new Set(tg).size > 1) return false;
    if (aliveRole(st, 'seer').length && N.seer == null) return false;
    if (aliveRole(st, 'doctor').length && N.guard == null) return false;
    return true;
  }
  function endNight(st, now) {
    st.night.victim = wolfTarget(st);
    const witch = aliveRole(st, 'witch')[0];
    if (witch != null && (st.potions.heal || st.potions.kill)) { setStep(st, 'witch', now); return; }
    resolveNight(st, now);
  }
  function resolveNight(st, now) {
    const N = st.night, dead = [];
    if (N.guard != null) st.lastGuard = N.guard;
    const saved = N.victim >= 0 && (N.victim === N.guard || N.heal);
    if (N.victim >= 0 && !saved) dead.push(kill(st, N.victim, 'night'));
    if (N.kill >= 0) { const d = kill(st, N.kill, 'night'); if (d) dead.push(d); }
    setStep(st, 'dawn', now);
    pub(st, { t: 'dawn', dead: dead.filter(Boolean) });
  }
  function resolveVote(st, now) {
    const tally = {};
    alive(st).forEach(k => { const t = st.votes[k]; if (t != null && t >= 0) tally[t] = (tally[t] || 0) + (st.players[k].role === 'doge' ? 2 : 1); });
    const keys = Object.keys(tally).map(Number);
    let out = -1;
    if (keys.length) {
      const m = Math.max(...keys.map(t => tally[t])), top = keys.filter(t => tally[t] === m);
      if (top.length === 1) out = top[0];
    }
    const votes = {};
    alive(st).forEach(k => { votes[k] = st.votes[k] != null ? st.votes[k] : -1; });
    const d = out >= 0 ? kill(st, out, 'vote') : null;
    setStep(st, 'verdict', now);
    pub(st, { t: 'verdict', votes, tally, out, role: d ? d.role : null });
  }

  // L'étape en cours est-elle finie ? Si oui, passe à la suite (plusieurs fois si besoin).
  function progress(st, now) {
    for (let guard = 0; guard < 12 && st.phase === 'play'; guard++) {
      const s = st.step;
      const humans = humansIn(st, st.players.map((p, k) => k));
      if (s === 'intro' || s === 'dawn' || s === 'verdict') {
        if (!humans.every(k => st.ready[k])) return;
        if (s === 'intro') startNight(st, now);
        else afterDeaths(st, s === 'dawn' ? 'day' : 'night', now);
      } else if (s === 'night') {
        if (!nightDone(st)) return;
        endNight(st, now);
      } else if (s === 'day') {
        if (!alive(st).every(k => st.ready[k])) return;
        setStep(st, 'vote', now); st.votes = {};
        pub(st, { t: 'vote' });
      } else if (s === 'vote') {
        if (!alive(st).every(k => st.votes[k] != null)) return;
        resolveVote(st, now);
      } else return;   // witch, hunter : on attend l'action ou la fin du temps
    }
  }

  // Le temps de l'étape est écoulé : on passe à la suite. Renvoie true si l'état a changé.
  function tick(st, now) {
    now = now == null ? Date.now() : now;
    if (st.phase !== 'play' || now < st.endsAt) return false;
    const s = st.step;
    if (s === 'intro') startNight(st, now);
    else if (s === 'night') endNight(st, now);
    else if (s === 'witch') resolveNight(st, now);
    else if (s === 'dawn') afterDeaths(st, 'day', now);
    else if (s === 'verdict') afterDeaths(st, 'night', now);
    else if (s === 'hunter') shoot(st, st.hunters[0], -1, now);
    else if (s === 'day') { setStep(st, 'vote', now); st.votes = {}; pub(st, { t: 'vote' }); }
    else if (s === 'vote') resolveVote(st, now);
    progress(st, now);
    st.ver++;
    return true;
  }
  // Temps restant avant la fin de l'étape (ms), ou -1 si la partie est finie.
  const clock = (st, now) => st.phase !== 'play' ? -1 : Math.max(0, st.endsAt - (now == null ? Date.now() : now));

  function shoot(st, i, target, now) {
    st.hunters.shift();
    const d = target >= 0 ? kill(st, target, 'shot') : null;
    pub(st, { t: 'shot', who: i, target: d ? target : -1, role: d ? d.role : null });
    if (st.hunters.length) { setStep(st, 'hunter', now); pub(st, { t: 'hunter', who: st.hunters[0] }); return; }
    afterDeaths(st, st.after || 'day', now);
  }

  /* ===== Actions ===== */
  function apply(st, i, a) {
    if (!a || typeof a !== 'object') return 'Action inconnue.';
    const p = st.players[i];
    if (!p) return 'Joueur inconnu.';
    if (st.phase !== 'play') return 'La partie est finie.';
    if (a.t !== 'whisper' && a.n !== st.stepN) return 'Trop tard : le bal a avancé.';
    const err = act(st, i, p, a);
    if (err) return err;
    progress(st);
    st.ver++;
    return null;
  }
  const okTarget = (st, t) => Number.isInteger(t) && st.players[t] && st.players[t].alive;

  function act(st, i, p, a) {
    const s = st.step;
    switch (a.t) {
      case 'ready':
        if (s === 'day' && !p.alive) return 'Vous ne participez plus au débat.';
        if (!['intro', 'dawn', 'verdict', 'day'].includes(s)) return 'Rien à confirmer maintenant.';
        st.ready[i] = true; return null;
      case 'night': {
        if (s !== 'night' || !p.alive) return 'Ce n\'est pas le moment.';
        if (!okTarget(st, a.target)) return 'Choisissez un joueur vivant.';
        const N = st.night, t = a.target;
        if (p.role === 'wolf') {
          if (st.players[t].role === 'wolf') return 'Pas un complice !';
          N.wolf[i] = t; return null;
        }
        if (p.role === 'seer') {
          if (N.seer != null) return 'Vous avez déjà enquêté cette nuit.';
          if (t === i) return 'Enquêtez sur quelqu\'un d\'autre.';
          N.seer = t; p.know[t] = team(st.players[t].role);
          st.ai[i].sus[t] = p.know[t] === 'wolf' ? 100 : -100;
          return null;
        }
        if (p.role === 'doctor') {
          if (N.guard != null) return 'Vous protégez déjà quelqu\'un cette nuit.';
          if (t === st.lastGuard) return 'Pas le même joueur deux nuits de suite.';
          N.guard = t; return null;
        }
        return 'Votre rôle n\'agit pas la nuit.';
      }
      case 'witch': {
        if (s !== 'witch' || !p.alive || p.role !== 'witch') return 'Ce n\'est pas le moment.';
        const N = st.night, kill = Number.isInteger(a.kill) && a.kill >= 0 ? a.kill : -1;
        // Tout est vérifié avant de toucher à l'état.
        if (a.heal && (!st.potions.heal || N.victim < 0)) return 'Plus d\'antidote.';
        if (kill >= 0 && !st.potions.kill) return 'Plus de poison.';
        if (kill >= 0 && (!okTarget(st, kill) || kill === i)) return 'Choisissez un autre joueur vivant.';
        if (a.heal) { N.heal = true; st.potions.heal = false; }
        if (kill >= 0) { N.kill = kill; st.potions.kill = false; }
        resolveNight(st);
        return null;
      }
      case 'shoot': {
        if (s !== 'hunter' || st.hunters[0] !== i) return 'Ce n\'est pas à vous de tirer.';
        const t = Number.isInteger(a.target) ? a.target : -1;
        if (t >= 0 && (!okTarget(st, t) || t === i)) return 'Choisissez un joueur vivant.';
        shoot(st, i, t);
        return null;
      }
      case 'say': {
        if ((s !== 'day' && s !== 'vote') || !p.alive) return 'Ce n\'est pas le moment de parler.';
        if ((st.said[i] || 0) >= SAY_MAX) return 'Vous avez assez parlé pour aujourd\'hui.';
        if (!['accuse', 'defend', 'claim'].includes(a.kind) || !okTarget(st, a.target)) return 'Déclaration impossible.';
        if (a.target === i && a.kind !== 'defend') return 'Pas sur vous-même.';
        const as = a.kind === 'claim' ? (a.as === 'wolf' ? 'wolf' : 'good') : null;
        st.said[i] = (st.said[i] || 0) + 1;
        if (a.kind === 'claim') st.claims.push({ who: i, target: a.target, as, c: st.cycle });
        // Un bot mis en cause pourra répondre.
        if (a.kind !== 'defend' && a.target !== i && st.players[a.target].bot) { delete st.ready[a.target]; st.ai[a.target].reply = true; }
        pub(st, { t: 'say', who: i, kind: a.kind, target: a.target, as });
        return null;
      }
      case 'vote': {
        if (s !== 'vote' || !p.alive) return 'Ce n\'est pas le moment de voter.';
        const t = Number.isInteger(a.target) ? a.target : -1;
        if (t >= 0 && (!okTarget(st, t) || t === i)) return 'Vote impossible.';
        st.votes[i] = t; return null;
      }
      case 'whisper': {
        if (p.role !== 'wolf' || !p.alive || (s !== 'night' && s !== 'witch')) return 'Seuls les Assassins chuchotent, la nuit.';
        const text = clean(a.text);
        if (!text) return 'Message vide.';
        if ((p.wh || 0) >= WHISPER_MAX) return 'Assez chuchoté pour cette nuit.';
        p.wh = (p.wh || 0) + 1;
        st.wolfLog.push({ n: ++st.seq, c: st.cycle, who: i, text });
        if (st.wolfLog.length > 30) st.wolfLog.shift();
        return null;
      }
    }
    return 'Action inconnue.';
  }

  /* ===== Vues =====
     Chaque joueur ne voit que son rôle, les complices s'il est Assassin, ses enquêtes s'il est
     l'Espion, et les rôles des morts si l'option est choisie. Tout est montré à la fin. */
  function view(st, me) {
    const P = st.players[me], over = st.phase === 'over', wolf = P.role === 'wolf';
    const N = st.night, s = st.step;
    const v = {
      ver: st.ver, phase: st.phase, step: s, stepN: st.stepN, left: clock(st), dur: st.dur, cycle: st.cycle,
      day: st.day, reveal: st.reveal, me, side: st.side, winners: st.winners ? st.winners.slice() : null,
      players: st.players.map((p, k) => ({ name: p.name, bot: p.bot, pid: p.pid, sub: p.sub, alive: p.alive, died: p.died,
        role: k === me || over || (st.reveal && !p.alive) || (wolf && p.role === 'wolf') ? p.role : null,
        know: P.role === 'seer' && P.know[k] ? P.know[k] : null })),
      ready: Object.assign({}, st.ready),
      votes: s === 'vote' ? Object.assign({}, st.votes) : {},
      said: st.said[me] || 0, sayMax: SAY_MAX,
      feed: st.feed.slice(-60).map(e => Object.assign({}, e, e.roles && !over ? { roles: undefined } : {})),
      mine: null, pack: null, wolfLog: null, potions: null, victim: null, lastGuard: null,
      hunter: s === 'hunter' ? st.hunters[0] : null
    };
    if (P.role === 'wolf') {
      v.wolfLog = st.wolfLog.slice(-20);
      if (N && (s === 'night' || s === 'witch')) v.pack = Object.assign({}, N.wolf);
    }
    if (N && s === 'night' && P.alive) v.mine = P.role === 'wolf' ? N.wolf[me] ?? null : P.role === 'seer' ? N.seer : P.role === 'doctor' ? N.guard : null;
    if (P.role === 'doctor') v.lastGuard = st.lastGuard;
    if (P.role === 'witch') { v.potions = Object.assign({}, st.potions); if (s === 'witch') v.victim = N.victim; }
    return v;
  }

  /* ===== Bots =====
     Chaque bot tient un carnet de soupçons (st.ai[k].sus, jamais envoyé aux joueurs), nourri
     seulement par ce qu'il a le droit de savoir : son rôle, ses enquêtes, ses complices, et ce
     qui se dit et se vote en public. Trois niveaux (opts.level 0, 1, 2) : plus le niveau monte,
     moins il y a de hasard, et plus les Assassins savent mentir. */
  const trust = (ai, a) => 1 / (1 + Math.max(0, ai.sus[a]) * 0.5);
  function hear(st, e) {
    const n = st.players.length;
    if (e.t === 'say') {
      const a = e.who, j = e.target;
      for (let k = 0; k < n; k++) {
        if (k === a) continue;
        const ai = st.ai[k], me = st.players[k], tr = trust(ai, a), good = me.role !== 'wolf';
        if (e.kind === 'accuse') {
          if (j === k) { if (good) ai.sus[a] += 1.5; }
          else ai.sus[j] += 1.0 * tr;
        } else if (e.kind === 'defend') {
          if (j !== k) ai.sus[j] -= (j === a ? 0.3 : 0.6) * tr;
        } else if (e.kind === 'claim') {
          if (me.role === 'seer' && me.alive) { ai.sus[a] += 8; continue; }    // un faux Espion : forcément louche
          if (j === k && e.as === 'wolf' && good) { ai.sus[a] += 6; continue; } // il ment sur moi
          const others = st.claims.filter(c => c.who !== a && st.players[c.who].alive).map(c => c.who);
          if (others.length) { ai.sus[a] += 1.5; others.forEach(o => { ai.sus[o] += 0.5; }); }
          if (j !== k) ai.sus[j] += e.as === 'wolf' ? 3 * tr : -2 * tr;
        }
      }
    } else if (e.t === 'verdict' && e.out >= 0 && e.role) {
      const wasWolf = e.role === 'wolf';
      for (let k = 0; k < n; k++) Object.keys(e.votes).forEach(v => { v = +v; if (v !== k && e.votes[v] === e.out) st.ai[k].sus[v] += wasWolf ? -1 : 0.8; });
      deathNews(st, e.out, e.role);
    } else if (e.t === 'dawn') {
      e.dead.forEach(d => { if (d.role) deathNews(st, d.who, d.role); });
    } else if (e.t === 'shot' && e.target >= 0 && e.role) deathNews(st, e.target, e.role);
  }
  // Un mort dont le rôle est connu : ses enquêtes annoncées deviennent sûres s'il était l'Espion.
  function deathNews(st, j, role) {
    st.claims.filter(c => c.who === j).forEach(c => {
      st.ai.forEach((ai, k) => {
        if (k === c.target) return;
        if (role === 'seer') ai.sus[c.target] += c.as === 'wolf' ? 5 : -4;
        else ai.sus[c.target] += c.as === 'wolf' ? -2 : 1;   // un menteur démasqué
      });
    });
  }
  // Soupçon moyen de la table envers j (sert aux Assassins pour se fondre dans la masse).
  function heat(st, j) {
    const ks = alive(st).filter(k => k !== j && st.players[k].role !== 'wolf');
    return ks.length ? ks.reduce((s, k) => s + st.ai[k].sus[j], 0) / ks.length : 0;
  }
  const claimed = (st, j) => st.claims.some(c => c.who === j);
  function best(list, score) {
    let b = null, bs = -Infinity;
    list.forEach(x => { const s = score(x); if (s > bs) { bs = s; b = x; } });
    return b;
  }
  // Cible que les complices ont déjà choisie (les humains d'abord), ou null.
  function packLead(st, i) {
    const N = st.night, wolves = aliveRole(st, 'wolf').filter(k => k !== i && N.wolf[k] != null);
    const hum = wolves.filter(k => !st.players[k].bot);
    const from = hum.length ? hum : wolves.slice(0, 1);
    if (!from.length) return null;
    const tally = {};
    from.forEach(k => { tally[N.wolf[k]] = (tally[N.wolf[k]] || 0) + 1; });
    return +Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0];
  }

  function botAction(st, i, opts, rng) {
    const R = rng || rnd, lvl = opts && Number.isInteger(opts.level) ? opts.level : 1;
    const noise = [3, 1.2, 0.4][lvl] || 1.2;
    const p = st.players[i], ai = st.ai[i], s = st.step, n = st.stepN;
    const others = alive(st).filter(k => k !== i);
    const good = others.filter(k => st.players[k].role !== 'wolf');
    const r = () => R() * noise;
    if (s === 'night') {
      if (p.role === 'wolf') {
        const lead = packLead(st, i);
        if (lead != null) return { t: 'night', n, target: lead };
        if (lvl === 0) return { t: 'night', n, target: pickOne(good, R) };
        const accusedWolf = j => st.feed.filter(e => e.t === 'say' && e.who === j && e.kind !== 'defend' && st.players[e.target].role === 'wolf' && (e.kind === 'accuse' || e.as === 'wolf')).length;
        return { t: 'night', n, target: best(good, j => (claimed(st, j) ? 5 : 0) + accusedWolf(j) * 1.5 - heat(st, j) * 0.4 + (st.players[j].role === 'seer' && lvl >= 2 && claimed(st, j) ? 2 : 0) + r() * 2) };
      }
      if (p.role === 'seer') {
        const fresh = others.filter(k => !p.know[k]);
        const list = fresh.length ? fresh : others;
        return { t: 'night', n, target: lvl === 0 ? pickOne(list, R) : best(list, k => ai.sus[k] + r()) };
      }
      if (p.role === 'doctor') {
        const list = alive(st).filter(k => k !== st.lastGuard);
        return { t: 'night', n, target: best(list, k => (claimed(st, k) && ai.sus[k] < 2 ? 5 : 0) + (k === i ? 1.5 : 0) - ai.sus[k] * 0.3 + r()) };
      }
      return null;
    }
    if (s === 'witch') {
      const v = st.night.victim;
      const heal = st.potions.heal && v >= 0 && (v === i || claimed(st, v) || R() < [0.35, 0.55, 0.7][lvl]);
      let kill = -1;
      if (st.potions.kill) {
        const t = best(others, k => ai.sus[k]);
        if (t != null && ai.sus[t] >= [6, 4, 3.5][lvl] && R() < 0.8 && t !== v) kill = t;
      }
      return { t: 'witch', n, heal, kill };
    }
    if (s === 'hunter') {
      const t = best(others, k => ai.sus[k] + r());
      return { t: 'shoot', n, target: t == null ? -1 : t };
    }
    if (s === 'day') {
      const said = st.said[i] || 0;
      if (ai.reply && said < SAY_MAX) {
        ai.reply = false;
        if (p.role === 'seer') {
          const w = Object.keys(p.know).map(Number).find(k => p.know[k] === 'wolf' && st.players[k].alive);
          if (w != null) return { t: 'say', n, kind: 'claim', target: w, as: 'wolf' };
          const g = Object.keys(p.know).map(Number).find(k => st.players[k].alive);
          if (g != null) return { t: 'say', n, kind: 'claim', target: g, as: 'good' };
        }
        return { t: 'say', n, kind: 'defend', target: i };
      }
      if (said < [1, 2, 2][lvl]) {
        if (p.role === 'seer') {
          const told = new Set(st.claims.filter(c => c.who === i).map(c => c.target));
          const w = Object.keys(p.know).map(Number).find(k => p.know[k] === 'wolf' && st.players[k].alive && !told.has(k));
          if (w != null && R() < [0.5, 0.85, 0.9][lvl]) return { t: 'say', n, kind: 'claim', target: w, as: 'wolf' };
        } else if (p.role === 'wolf') {
          // Niveau 1-2 : une enquête qui vise un complice ? On se fait passer pour l'Espion.
          const hit = st.claims.find(c => c.c === st.cycle && c.as === 'wolf' && st.players[c.target].role === 'wolf' && st.players[c.who].alive && st.players[c.who].role !== 'wolf');
          if (hit && !claimed(st, i) && R() < [0, 0.35, 0.6][lvl]) return { t: 'say', n, kind: 'claim', target: hit.who, as: 'wolf' };
          if (R() < 0.5 && good.length) return { t: 'say', n, kind: 'accuse', target: best(good, k => heat(st, k) + r()) };
        } else {
          const t = best(others, k => ai.sus[k] + r() * 0.5);
          if (t != null && ai.sus[t] > 1.6 && R() < 0.75) return { t: 'say', n, kind: 'accuse', target: t };
        }
      }
      return { t: 'ready', n };
    }
    if (s === 'vote') {
      const on = k => alive(st).filter(x => st.votes[x] === k).length;
      if (p.role === 'wolf') return { t: 'vote', n, target: good.length ? best(good, k => heat(st, k) + on(k) * 0.9 + r()) : -1 };
      const t = best(others, k => ai.sus[k] + on(k) * 0.6 + r());
      return { t: 'vote', n, target: t == null ? -1 : t };
    }
    return null;
  }
  // Coup de secours si l'action d'un bot est refusée.
  function fallback(st, i) {
    const s = st.step, n = st.stepN, p = st.players[i];
    const others = alive(st).filter(k => k !== i);
    if (s === 'night') {
      const list = p.role === 'wolf' ? others.filter(k => st.players[k].role !== 'wolf') : p.role === 'doctor' ? alive(st).filter(k => k !== st.lastGuard) : others;
      return list.length ? { t: 'night', n, target: list[0] } : null;
    }
    if (s === 'witch') return { t: 'witch', n, heal: false, kill: -1 };
    if (s === 'hunter') return { t: 'shoot', n, target: -1 };
    if (s === 'vote') return { t: 'vote', n, target: -1 };
    if (s === 'day') return { t: 'ready', n };
    return null;
  }
  // Bot qui doit agir maintenant, ou -1. On commence à une place différente à chaque étape.
  function botDue(st) {
    if (st.phase !== 'play') return -1;
    const n = st.players.length, s = st.step, N = st.night;
    for (let o = 0; o < n; o++) {
      const k = (st.stepN + o) % n, p = st.players[k];
      if (!p.bot || !p.alive) continue;
      if (s === 'night') {
        if (p.role === 'wolf') { const lead = packLead(st, k); if (N.wolf[k] == null || (lead != null && N.wolf[k] !== lead)) return k; }
        if (p.role === 'seer' && N.seer == null) return k;
        if (p.role === 'doctor' && N.guard == null) return k;
      } else if (s === 'witch') { if (p.role === 'witch') return k; }
      else if (s === 'hunter') { if (st.hunters[0] === k) return k; }
      else if (s === 'day') { if (!st.ready[k]) return k; }
      else if (s === 'vote') { if (st.votes[k] == null) return k; }
    }
    if (s === 'hunter' && st.players[st.hunters[0]] && st.players[st.hunters[0]].bot) return st.hunters[0];
    return -1;
  }
  // Attente avant qu'un bot agisse (il « réfléchit » ; laisse le temps de lire).
  function botDelay(st) {
    const s = st.step, R = Math.random();
    if (s === 'night') return 1400 + R * 1800;
    if (s === 'day') return 2200 + R * 2600;
    if (s === 'vote') return 1100 + R * 1700;
    return 2600 + R * 1200;
  }
  // Joueur(s) qui doivent agir maintenant (affichage).
  function waitingFor(st) {
    const s = st.step;
    if (s === 'hunter') return [st.hunters[0]];
    if (s === 'witch') return aliveRole(st, 'witch');
    if (s === 'vote') return alive(st).filter(k => st.votes[k] == null);
    if (s === 'day') return alive(st).filter(k => !st.ready[k]);
    return [];
  }

  const api = { MINP, MAXP, DAYS, MS, SAY_MAX, ROLES, team, deal, wolvesFor, pad, newGame, apply, tick, clock, view,
    botAction, fallback, botDue, botDelay, waitingFor, alive };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MascaradeEngine = api;
})(typeof window !== 'undefined' ? window : this);
