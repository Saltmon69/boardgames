/* Néocité : parties simulées entre bots, pour vérifier que le moteur ne se bloque jamais.
   Lancer depuis la racine du dépôt : node neocite/test/sim.js 200 */
'use strict';
const E = require('../engine.js');
const games = +(process.argv[2] || 100);
let over = 0, time = 0, actions = 0;
for (let g = 0; g < games; g++) {
  const n = 2 + (g % 5);
  const G = E.newGame(Array.from({ length: n }, (_, k) => ({ name: 'Bot' + k, bot: true })), { maxRounds: g % 2 ? 40 : 0, mods: Object.fromEntries(E.MODS.filter(() => Math.random() < 0.5).map(m => [m.id, true])) });
  let guard = 0;
  while (G.phase === 'play') {
    if (++guard > 60000) throw new Error('Partie bloquée (partie ' + g + ', étape ' + G.step + ')');
    const k = E.actor(G);
    const a = E.botAction(G, k);
    if (!a) throw new Error('Aucune action pour le bot ' + k + ' (étape ' + G.step + ')');
    const err = E.apply(G, k, a);
    if (err) throw new Error('Action refusée : ' + err + ' ' + JSON.stringify(a));
    actions++;
    G.players.forEach((p, j) => { if (!p.out && p.cash < 0) throw new Error('Crédits négatifs pour ' + j); });
  }
  over++; if (G.endWhy === 'time') time++;
}
console.log(over + ' parties terminées (' + time + ' au temps), ' + actions + ' actions.');
