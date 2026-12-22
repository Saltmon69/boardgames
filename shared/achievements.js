// Tablée : les succès (badges) et les chiffres d'un profil, calculés à partir des parties
// enregistrées (table matches de supabase/schema.sql). Rien d'autre n'est stocké : ajouter un
// succès ici le donne aussitôt à tous ceux qui le méritent déjà.
//
//   const S = TableeAchievements.summary(matches);   // chiffres par jeu, totaux
//   const list = TableeAchievements.compute(matches); // [{ id, icon, name, desc, got, cur, goal }]
// matches : lignes de la table, dans n'importe quel ordre.
(function(){
'use strict';

// Jeux comptés dans les statistiques (Écho stellaire n'a pas encore de résultat enregistré).
const GAMES = [
  { id:'expedition', name:'Expédition', icon:'🌿' }, { id:'neocite', name:'Néocité', icon:'🌃' },
  { id:'chaudron', name:'Chaudron', icon:'🧪' }, { id:'butin', name:'Butin', icon:'🏴‍☠️' },
  { id:'couronnes', name:'Couronnes', icon:'👑' }, { id:'senat', name:'Sénat', icon:'🏛️' },
  { id:'jade', name:'Jade', icon:'🀄' }, { id:'delta', name:'Delta', icon:'🔺' },
  { id:'odyssee', name:'Odyssée', icon:'🎨' }, { id:'safari', name:'Safari', icon:'🦓' },
  { id:'groupe-b', name:'Groupe B', icon:'🏁' }, { id:'vapeur', name:'Vapeur', icon:'🚂' },
  { id:'atout', name:'Atout', icon:'♥️' },
  { id:'mascarade', name:'Mascarade', icon:'🎭' }, { id:'azulejo', name:'Azulejo', icon:'🔷' }
];
const gameOf = id => GAMES.find(g => g.id===id) || { id, name:id, icon:'🎲' };
const LEVELS = ['facile', 'normal', 'difficile'];

const byTime = list => list.slice().sort((a, b) => new Date(a.played_at) - new Date(b.played_at));
const day = m => { const d = new Date(m.played_at); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
// Partie contre d'autres joueurs humains (en ligne, au moins deux comptes ou invités à la table).
const versus = m => m.mode==='online' && m.humans >= 2;

function summary(matches){
  const per = {};
  for(const m of matches){
    const s = per[m.game] || (per[m.game] = { game:m.game, played:0, multi:0, wins:0, online:0, onlineWins:0, last:null });
    s.played++; if(m.won) s.wins++; if(m.players >= 2) s.multi++;
    if(m.mode==='online'){ s.online++; if(m.won) s.onlineWins++; }
    if(!s.last || new Date(m.played_at) > new Date(s.last)) s.last = m.played_at;
  }
  const games = Object.values(per).sort((a, b) => b.played - a.played || a.game.localeCompare(b.game));
  const multi = matches.filter(m => m.players >= 2);
  return {
    played:matches.length, wins:matches.filter(m => m.won).length,
    online:matches.filter(m => m.mode==='online').length, versus:matches.filter(versus).length,
    // Taux de victoire : seulement les parties à plusieurs (le « record » solo de Butin ne se gagne pas).
    rate:multi.length ? Math.round(100 * multi.filter(m => m.won).length / multi.length) : null,
    games, fav:games[0] ? games[0].game : null
  };
}

function bestStreak(matches){
  let best = 0, cur = 0;
  for(const m of byTime(matches)){ if(m.players < 2) continue; cur = m.won ? cur + 1 : 0; best = Math.max(best, cur); }
  return best;
}

// Chaque succès : cur = où en est le joueur, goal = ce qu'il faut atteindre.
const DEFS = [
  { id:'first', icon:'🎲', name:'Première partie', desc:'Terminer une partie.', cur:S => S.played, goal:1 },
  { id:'win', icon:'🏆', name:'Première victoire', desc:'Gagner une partie.', cur:S => S.wins, goal:1 },
  { id:'p25', icon:'🪑', name:'Habitué', desc:'Terminer 25 parties.', cur:S => S.played, goal:25 },
  { id:'p100', icon:'🏡', name:'Pilier de la Tablée', desc:'Terminer 100 parties.', cur:S => S.played, goal:100 },
  { id:'w10', icon:'🥇', name:'Champion', desc:'Gagner 10 parties.', cur:S => S.wins, goal:10 },
  { id:'w50', icon:'🌟', name:'Légende', desc:'Gagner 50 parties.', cur:S => S.wins, goal:50 },
  { id:'g5', icon:'🧭', name:'Curieux', desc:'Jouer à 5 jeux différents.', cur:S => S.games.length, goal:5 },
  { id:'gall', icon:'📚', name:'Encyclopédiste', desc:'Jouer à tous les jeux de Tablée.', cur:S => S.games.filter(g => GAMES.some(x => x.id===g.game)).length, goal:GAMES.length },
  { id:'wg5', icon:'🎯', name:'Polyvalent', desc:'Gagner à 5 jeux différents.', cur:S => S.games.filter(g => g.wins > 0).length, goal:5 },
  { id:'social', icon:'🤝', name:'Sociable', desc:'Terminer 10 parties en ligne avec d\'autres joueurs.', cur:S => S.versus, goal:10 },
  { id:'duel', icon:'⚔️', name:'Premier sang', desc:'Gagner une partie en ligne contre un autre joueur.', cur:(S, M) => M.filter(m => versus(m) && m.won).length, goal:1 },
  { id:'streak', icon:'🔥', name:'En feu', desc:'Gagner 3 parties d\'affilée.', cur:(S, M) => bestStreak(M), goal:3 },
  { id:'full', icon:'🎪', name:'Table pleine', desc:'Gagner une partie à 5 joueurs ou plus.', cur:(S, M) => M.filter(m => m.won && m.players >= 5).length, goal:1 },
  { id:'hard', icon:'🧠', name:'Coriace', desc:'Gagner contre les bots en niveau difficile.', cur:(S, M) => M.filter(m => m.won && m.level===2).length, goal:1 },
  { id:'night', icon:'🌙', name:'Noctambule', desc:'Terminer une partie entre minuit et 5 h.', cur:(S, M) => M.filter(m => new Date(m.played_at).getHours() < 5).length, goal:1 },
  { id:'days', icon:'📅', name:'Fidèle', desc:'Jouer 7 jours différents.', cur:(S, M) => new Set(M.map(day)).size, goal:7 }
];

function compute(matches){
  const M = matches || [], S = summary(M);
  const out = DEFS.map(d => { const cur = d.cur(S, M); return { id:d.id, icon:d.icon, name:d.name, desc:d.desc, cur:Math.min(cur, d.goal), goal:d.goal, got:cur >= d.goal }; });
  // Un succès par jeu : 10 victoires.
  for(const g of GAMES){
    const s = S.games.find(x => x.game===g.id), w = s ? s.wins : 0;
    out.push({ id:'master-' + g.id, icon:g.icon, name:'Maître de ' + g.name, desc:'Gagner 10 parties de ' + g.name + '.', cur:Math.min(w, 10), goal:10, got:w >= 10, game:g.id });
  }
  return out;
}

window.TableeAchievements = { GAMES, LEVELS, gameOf, summary, compute, bestStreak };
})();
