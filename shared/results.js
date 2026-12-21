// Tablée : qui a gagné une partie finie, quel que soit le jeu.
//
// Chaque moteur (engine.js) range la fin de partie à sa façon : la place de chaque joueur
// (G.places, pour les jeux en équipes : les deux partenaires gagnants ont la place 1), un
// classement complet (G.ranking ou G.rank : places des joueurs, du premier au dernier) ou
// seulement le vainqueur (G.winner). Ce module en tire la place de chaque joueur.
// Utilisé par le serveur de jeu (server/stats.js) et par les pages (shared/stats.js).
(function(root, make){
  if(typeof module==='object' && module.exports) module.exports = make();
  else root.TableeResults = make();
})(typeof self!=='undefined' ? self : this, function(){
'use strict';

// Place de chaque joueur (1 = vainqueur), ou null si le jeu ne classe que le vainqueur.
function ranks(G){
  const n = G && Array.isArray(G.players) ? G.players.length : 0;
  const r = new Array(n).fill(null);
  if(Array.isArray(G && G.places) && G.places.length===n && G.places.every(x => Number.isInteger(x) && x >= 1 && x <= n)) return G.places.slice();
  const order = Array.isArray(G && G.ranking) ? G.ranking : Array.isArray(G && G.rank) ? G.rank : null;
  if(order && order.length===n) order.forEach((k, pos) => { if(Number.isInteger(k) && k >= 0 && k < n) r[k] = pos + 1; });
  else if(G && Number.isInteger(G.winner) && G.winner >= 0 && G.winner < n) r[G.winner] = 1;
  return r;
}

// Niveau des bots (0 facile, 1 normal, 2 difficile), ou null si le jeu n'en a pas.
// Butin garde le niveau sous forme de « bruit » dans le choix des bots.
function level(G){
  if(G && Number.isInteger(G.level) && G.level >= 0 && G.level <= 2) return G.level;
  if(G && typeof G.noise==='number'){ const k = [14, 5, 0].indexOf(G.noise); return k >= 0 ? k : null; }
  return null;
}

// Résultat d'un joueur (place i dans G.players), prêt à enregistrer.
function of(G, i){
  const r = ranks(G), n = G.players.length;
  const humans = G.players.filter(p => !p.bot || p.sub).length;
  const rank = r[i] || null;
  // La table matches compte jusqu'à 8 joueurs : une partie plus grande (Mascarade, jusqu'à 12) est notée 8.
  return { rank, won:rank===1 && n >= 2, players:Math.min(8, n), humans:Math.min(8, Math.max(1, humans)), level:level(G) };
}

return { ranks, level, of };
});
