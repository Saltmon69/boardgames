// Les jeux que le serveur sait faire tourner.
//
// Chaque jeu garde ses règles dans son engine.js (le même fichier que dans le navigateur) :
// le serveur le charge tel quel. Ici, on ne décrit que ce qui était dans la page du jeu
// côté hôte : noms des bots, réglages du salon, et quand / comment faire jouer un bot.
//
// Pour un jeu :
//   engine          les règles (newGame, apply, view, botAction…)
//   max             nombre de joueurs maximum
//   bots            noms des bots, dans l'ordre où ils rejoignent la table
//   opts(o)         réglages du salon envoyés par le chef de salle, nettoyés (jamais pris tels quels)
//   newGame(seats, opts)
//   botDue(G)       place du bot qui doit jouer, ou -1
//   botDelay(G)     attente avant qu'il joue (laisse le temps aux animations chez les joueurs)
//   botPlay(G, i)   fait jouer le bot (avec un coup de secours si son coup est refusé)
//   leadOnly(a)     actions réservées au chef de salle (ex. lancer la manche suivante)
//   skipVersion(a)  actions acceptées même si le joueur n'a pas la toute dernière vue
//   canReclaim(p)   un joueur revenu peut-il reprendre sa place au bot remplaçant ?
//   clock(G), tick(G)  jeux minutés : temps restant de l'étape (ms, -1 si rien), et passage à la suite
'use strict';
const path = require('path');
const load = name => require(path.join(__dirname, '..', name, 'engine.js'));

const pick = (v, list, def) => list.includes(v) ? v : def;
const lvl = o => pick(o && o.level, [0, 1, 2], 1);

// Joue l'action du bot ; si elle est refusée, joue le coup de secours.
function play(E, G, i, a, fallback){
  let err = a ? E.apply(G, i, a) : 'aucune action';
  if(err){
    console.warn('[bot]', err, JSON.stringify(a));
    const b = fallback();
    err = b ? E.apply(G, i, b) : 'aucun coup de secours';
    if(err) console.warn('[bot] secours refusé :', err);
  }
  return !err;
}

const butin = (() => {
  const E = load('butin');
  const NOISE = [14, 5, 0];
  return {
    engine:E, max:E.MAXP,
    bots:['Barbe-Grise','Jambe-de-Bois','Anne la Rousse','Le Borgne','Perroquet','Mains-Sales'],
    opts:o => ({ level:lvl(o) }),
    newGame:(seats, o) => { const g = E.newGame(seats); g.noise = NOISE[o.level]; return g; },
    botDue:G => G.phase==='play' && G.players[G.turn].bot ? G.turn : -1,
    botDelay:G => { const l = G.last || {}; return G.rolls===0 ? (l.t==='score' ? (l.kb || l.pts>=40 ? 1900 : 1300) : 1100) : (l.kraken ? 2800 : 1600); },
    botPlay:(G, j) => play(E, G, j, E.botAction(G, j, { noise:G.noise || 0 }),
      () => G.rolls < 1 ? { t:'roll' } : { t:'score', cat:E.CATS.find(k => G.players[j].card[k]===null) })
  };
})();

const chaudron = (() => {
  const E = load('chaudron');
  const due = G => G.phase==='reveal' ? G.players.findIndex(p => p.bot && E.upCount(p) < 2)
    : G.phase==='play' && G.players[G.turn].bot ? G.turn : -1;
  return {
    engine:E, max:8,
    bots:['Ortie','Sureau','Belladone','Corbeau','Hibou','Chardon','Verveine'],
    opts:o => ({ target:pick(o && o.target, [100, 50, 0], 100) }),
    newGame:(seats, o) => E.newGame(seats, { target:o.target }),
    botDue:due,
    botDelay:G => G.phase==='reveal' ? (G.players.every(p => !p.bot || E.upCount(p)===0) ? 1700 : 380) : G.step==='draw' ? 900 : G.step==='hold' ? 1150 : 800,
    botPlay:(G, j) => play(E, G, j, E.botAction(G, j), () => {
      const p = G.players[j], hid = p.grid.findIndex(c => c && !c.up), any = p.grid.findIndex(c => c);
      return G.phase==='reveal' ? { t:'reveal', k:hid } : G.step==='draw' ? { t:'draw', from:'deck' }
        : G.step==='hold' ? { t:'swap', k:any } : { t:'flip', k:hid };
    }),
    leadOnly:a => a.t==='next',
    skipVersion:a => a.t==='reveal'
  };
})();

const couronnes = (() => {
  const E = load('couronnes');
  return {
    engine:E, max:E.MAXP,
    bots:['Dame Aliénor','Sire Godefroy','Baronne Isaure','Comte Enguerrand','Duchesse Mahaut'],
    opts:o => ({ level:lvl(o) }),
    newGame:(seats, o) => { const g = E.newGame(seats); g.level = o.level; return g; },
    botDue:G => { if(G.phase!=='play') return -1; const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    botDelay:G => { const l = G.last || {}; return l.t==='resolved' && l.kind==='seize' ? 2200 : l.t==='play' ? 1500 : l.t==='paid' || l.t==='no' ? 1300 : l.t==='draw' ? 1100 : 850; },
    botPlay:(G, k) => play(E, G, k, E.botAction(G, k, { level:G.level ?? 1 }), () => {
      const p = G.players[k];
      if(G.pend) return G.pend.kind==='pay' && G.pend.chain % 2===0 ? { t:'pay', cards:E.payables(p) } : { t:'accept' };
      return { t:'end', discard:p.hand.slice(0, Math.max(0, p.hand.length - E.HAND_MAX)) };
    })
  };
})();

const expedition = (() => {
  const E = load('expedition');
  return {
    engine:E, max:6,
    bots:['Jaguar','Toucan','Capucin','Anaconda','Ocelot'],
    opts:() => ({}),
    newGame:seats => E.newGame(seats),
    botDue:G => G.phase==='play' && G.players[G.turn].bot ? G.turn : -1,
    botDelay:G => G.step==='draw' ? 550 : 700,
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i), () => {
      if(G.step==='draw') return { t:'draw', from:'deck' };
      const h = G.players[i].hand, c = h.find(x => !E.isStorm(x)) ?? h[0];
      return { t:'discard', card:c, target:E.stormTargets(G, i)[0] };
    }),
    leadOnly:a => a.t==='next'
  };
})();

const neocite = (() => {
  const E = load('neocite');
  const stepMs = d => d <= 12 ? 120 : Math.min(60, 1400 / d);
  // Même calcul que la page du jeu : durée des animations de ce qui vient de se passer.
  function animTime(ev){
    let t = 0;
    (ev || []).forEach(e => {
      if(e.t==='roll') t += 480;
      else if(e.t==='move'){ const d = (e.to - e.from + E.N) % E.N; t += e.warp ? 650 : d===0 ? 0 : d * stepMs(d) + 120; }
      else if(e.t==='jail') t += 650;
      else if(e.t==='card') t += 900;
      else if(e.t==='city' || e.t==='auction' || e.t==='jackpot') t += 450;
    });
    return t;
  }
  return {
    engine:E, max:6,
    bots:['Spectre','Kobra','Vega','Nyx','Rook'],
    opts:o => {
      const dur = Number.isInteger(o && o.dur) && o.dur >= 0 && o.dur <= 200 ? o.dur : 30;
      const mods = {};
      (E.MODS || []).forEach(m => { if(o && o.mods && o.mods[m.id]===true) mods[m.id] = true; });
      return { dur, mods };
    },
    newGame:(seats, o) => E.newGame(seats, { maxRounds:o.dur, mods:o.mods }),
    botDue:G => { if(G.phase!=='play') return -1; const k = E.actor(G); return k >= 0 && G.players[k].bot ? k : -1; },
    botDelay:G => {
      const ev = G.ev || [], last = ev[0] ? ev[0].t : '';
      const quick = ['build','sell','mort','unmort'].includes(last);
      return (quick ? 380 : 750) + animTime(ev) + (ev.some(e => e.t==='card') ? 1100 : 0);
    },
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i),
      () => G.offer ? { t:'refuse' } : G.step==='roll' ? { t:'roll' } : G.step==='buy' ? { t:'pass' } : G.step==='debt' ? { t:'bankrupt' } : { t:'end' }),
    canReclaim:p => !p.out
  };
})();

const senat = (() => {
  const E = load('senat');
  return {
    engine:E, max:E.MAXP,
    bots:['Cassia Varro','Marcus Albus','Livia Nerva','Quintus Rufo','Aurelia Celsa'],
    opts:o => ({ level:lvl(o) }),
    newGame:(seats, o) => { const g = E.newGame(seats); g.level = o.level; return g; },
    botDue:G => { if(G.phase!=='play') return -1; const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    botDelay:G => { const l = G.last || {}; return l.t==='kill' ? 1700 : l.t==='turn' ? 1200 : 1100; },
    botPlay:(G, k) => play(E, G, k, E.botAction(G, k, { level:G.level ?? 1 }), () => {
      const p = G.players[k], to = ['senate','mine','rival'].find(d => !G.used[d]);
      return { t:'play', card:p.hand[0], to, side:'up', target:(k + 1) % G.players.length };
    })
  };
})();

const jade = (() => {
  const E = load('jade');
  return {
    engine:E, max:E.MAXP,
    bots:['Dame Pivoine','Maître Bambou','Grue Blanche','Lune d’automne'],
    opts:o => ({ level:lvl(o) }),
    newGame:(seats, o) => { const g = E.newGame(seats); g.level = o.level; return g; },
    botDue:G => { if(G.phase!=='play') return -1; const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    // Même calcul que la page du jeu : le temps que les tuiles posées glissent sur la table.
    botDelay:G => { const ev = G.ev || [], p = ev[ev.length - 2]; return p && p.t==='play' ? 400 + 180 * Math.min(8, (p.tiles || []).length) + (p.first ? 600 : 0) : 900; },
    botPlay:(G, k) => play(E, G, k, E.botAction(G, k, { level:G.level ?? 1 }), () => ({ t:'draw' }))
  };
})();

const delta = (() => {
  const E = load('delta');
  return {
    engine:E, max:E.MAXP,
    bots:['Néferet','Khaï','Satamon','Ipouy','Menna'],
    opts:o => ({ level:lvl(o), target:pick(o && o.target, E.TARGETS, 200) }),
    newGame:(seats, o) => { const g = E.newGame(seats, { target:o.target }); g.level = o.level; return g; },
    botDue:G => { const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    // Même attente que la page du jeu : la tuile vole, puis les bonus s'affichent.
    botDelay:G => { const l = G.last || {}; return l.t==='place' ? (l.bonus && l.bonus.length ? 2000 : 1250) : l.t==='draw' ? 750 : l.t==='round' ? 1600 : 1000; },
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G, i)),
    leadOnly:a => a.t==='next'
  };
})();

const odyssee = (() => {
  const E = load('odyssee');
  return {
    engine:E, max:E.MAXP,
    bots:['Camille Lys','Basile Ocre','Nina Fresque','Oscar Fusain','Léa Pastel'],
    opts:o => ({ level:lvl(o) }),
    newGame:(seats, o) => { const g = E.newGame(seats); g.level = o.level; return g; },
    botDue:G => { const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    // Même attente que la page du jeu : la roue tourne, le pion avance, la carte s'affiche (calculé par le moteur).
    botDelay:G => E.pace(G),
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G, i))
  };
})();

const safari = (() => {
  const E = load('safari');
  return {
    engine:E, max:E.MAXP,
    bots:['Kibo','Zuri','Amani'],
    opts:o => ({ level:lvl(o), goal:pick(o && o.goal, E.GOALS, 4), climb:pick(o && o.climb, E.CLIMBS, 'classic'), pass:!!(o && o.pass===true) }),
    newGame:(seats, o) => { const g = E.newGame(seats, { goal:o.goal, climb:o.climb, pass:o.pass }); g.level = o.level; return g; },
    botDue:G => { const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    // Même attente que la page du jeu : le dé roule, l'animal saute de case en case.
    botDelay:G => { const ev = G.ev || []; let j = ev.length - 1, extra = 0;
      while(j > 0 && (ev[j].t==='again' || ev[j].t==='home')){ if(ev[j].t==='home') extra += 900; j--; }
      const l = ev[j] || {};
      return extra + (l.t==='roll' ? 900 : l.t==='move' ? 450 + 140 * (l.path || []).length + (l.from===-1 ? 400 : 0) + (l.cap ? 900 : 0) : l.t==='nomove' ? 1100 : 900); },
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G, i))
  };
})();

const groupeB = (() => {
  const E = load('groupe-b');
  return {
    engine:E, max:E.MAXP,
    bots:['Aarne Kallio','Colette Brun','Sandro Vettori','Ingrid Sallen'],
    opts:o => ({ level:lvl(o), target:pick(o && o.target, E.TARGETS, 5000) }),
    newGame:(seats, o) => { const g = E.newGame(seats, { target:o.target }); g.level = o.level; return g; },
    botDue:G => { const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    // Même attente que la page du jeu : la carte vole, la voiture avance, le coup dur secoue l'équipage.
    botDelay:G => { const ev = G.ev || [], l = G.last || {}, p = ev[ev.length - 2] || {};
      return l.t==='ask' ? 1300 : ({ dist:1500, haz:1600, cf:2400, safe:1500, rem:1200, discard:950, nocf:900, round:1800 })[p.t] || 1000; },
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G, i)),
    leadOnly:a => a.t==='next',
    // La réponse au coup fourré peut arriver avec une vue un peu ancienne : le moteur vérifie qui doit répondre.
    skipVersion:a => a.t==='cf'
  };
})();

const vapeur = (() => {
  const E = load('vapeur');
  return {
    engine:E, max:E.MAXP,
    bots:['Lady Ashcombe','M. Fontvieille','Mme Graveline','Sir Rowan Hale','Miss Penhallow','Don Ezequiel Vara'],
    opts:o => ({ level:lvl(o), win:pick(o && o.win, E.WINS, 10), sea:!!(o && o.sea===true), cities:!!(o && o.cities===true) }),
    newGame:(seats, o) => { const g = E.newGame(seats, { win:o.win, sea:o.sea, cities:o.cities }); g.level = o.level; return g; },
    // Défausses après un 7 et réponses aux offres : des bots peuvent agir hors de leur tour.
    botDue:G => E.botDue(G),
    // Même attente que la page du jeu : le temps que les animations se jouent chez les joueurs.
    botDelay:G => { const l = G.last || {}; return l.t==='prod' ? 900 + Math.min(10, (l.flows || []).length) * 90
      : ({ lud:700, attack:2600, imp:900, metro:1500, guard:700, arm:600, pirate:1000, isle:1200, special:700, roll:1300, build:850, robber:1000, steal:1100, discard:450, turn:900, reply:600, offer:900, title:1500, dev:1200, buy:900, bank:800, trade:1000, start:900 })[l.t] || 800; },
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G, i)),
    // Plusieurs joueurs peuvent défausser ou répondre à une offre en même temps.
    skipVersion:a => a.t==='discard' || a.t==='reply'
  };
})();

const atout = (() => {
  const E = load('atout');
  return {
    engine:E, max:E.N,
    bots:E.NAMES.bots,
    // pair : place (dans l'ordre du salon) du partenaire du premier joueur ; les places libres sont prises par des bots.
    opts:o => ({ level:lvl(o), target:pick(o && o.target, E.TARGETS, 1000), pair:pick(o && o.pair, [1, 2, 3], 2), ann:!(o && o.ann===false) }),
    newGame:(seats, o) => { const g = E.newGame(seats, { target:o.target, pair:o.pair, ann:o.ann }); g.level = o.level; return g; },
    botDue:G => { const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    // Même attente que la page du jeu : la carte glisse sur le tapis, le pli reste visible puis est ramassé.
    botDelay:G => { const l = G.last || {}; return l.t==='card' ? (l.bel ? 1300 : 750) : ({ trick:2300, ann:3200, deal:1800, bid:1000, take:2100, round2:1300 })[l.t] || 900; },
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G, i)),
    leadOnly:a => a.t==='next'
  };
})();

const mascarade = (() => {
  const E = load('mascarade');
  const BOTS = ['Comtesse Ombrine','Signor Brunetti','Dame Opaline','Le Chevalier Noir','Marquise Velours','Don Alvise',
    'Baronne Améthyste','Maestro Tadeo','Lady Corvina','Il Conte Rubino','Donna Serena'];
  return {
    engine:E, max:E.MAXP,
    bots:BOTS,
    opts:o => ({ level:lvl(o), day:pick(o && o.day, E.DAYS, 120), reveal:!(o && o.reveal===false) }),
    // Moins de 4 joueurs : la table est complétée par des bots.
    newGame:(seats, o) => { const g = E.newGame(E.pad(seats, BOTS), { day:o.day, reveal:o.reveal }); g.level = o.level; return g; },
    botDue:G => E.botDue(G),
    botDelay:G => E.botDelay(G),
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G, i)),
    // Le meneur : le temps de chaque étape (nuit, débat, vote…) est compté par le serveur.
    clock:G => E.clock(G),
    tick:G => E.tick(G),
    // Nuit, débat et vote : tout le monde agit en même temps. Le moteur vérifie le numéro d'étape.
    skipVersion:() => true
  };
})();

const azulejo = (() => {
  const E = load('azulejo');
  return {
    engine:E, max:E.MAXP,
    bots:['Lola','Curro','Rocío'],
    opts:o => ({ level:lvl(o), goal:pick(o && o.goal, E.GOALS, 4), quick:!!(o && o.quick===true) }),
    newGame:(seats, o) => { const g = E.newGame(seats, { goal:o.goal, quick:o.quick }); g.level = o.level; return g; },
    botDue:G => { const j = E.actor(G); return j >= 0 && G.players[j].bot ? j : -1; },
    // Même attente que la page du jeu : le dé roule, le pion saute de case en case (calculé par le moteur).
    botDelay:G => E.pace(G),
    botPlay:(G, i) => play(E, G, i, E.botAction(G, i, { level:G.level ?? 1 }), () => E.fallback(G))
  };
})();

const GAMES = { butin, chaudron, couronnes, expedition, neocite, senat, jade, delta, odyssee, safari, 'groupe-b':groupeB, vapeur, atout, mascarade, azulejo };
for(const g of Object.values(GAMES)){
  g.leadOnly = g.leadOnly || (() => false);
  g.skipVersion = g.skipVersion || (() => false);
  g.canReclaim = g.canReclaim || (() => true);
}
module.exports = GAMES;
