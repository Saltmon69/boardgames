# Expédition

Jeu de cartes à étapes, original, pour Tablée. On franchit dix étapes dans l'ordre : à chaque manche, il faut réunir en main la combinaison de son étape (brelans, suites, cartes d'une couleur), la poser, puis se débarrasser de ses cartes avant les autres.

- **Solo** : contre 1 à 5 bots. La partie en cours est gardée dans le navigateur.
- **En ligne** : 2 à 6 joueurs, avec des bots en renfort si on veut. On crée une partie et on donne le code (ou on invite un ami depuis le hub Tablée).

## Règles en bref

- 108 cartes : valeurs 1 à 12 en 4 couleurs (Rouge, Bleu, Vert, Or) en double, 8 Boussoles (jokers), 4 Orages (passe-tour).
- 10 cartes par joueur. À son tour : piocher (pioche ou défausse), poser son étape si possible, compléter des groupes déjà posés (une fois son étape posée), défausser.
- Poser son étape : « Composer l'étape » ouvre un groupe par exigence. On touche les cartes de sa main pour les mettre dans le groupe actif, on choisit où vont les Boussoles dans une suite (◀ ▶), et chaque groupe dit en direct s'il est valide. « Compléter automatiquement » remplit le reste en gardant les cartes déjà placées. Pour ajouter une Boussole à une suite posée, on choisit le début ou la fin.
- Un Orage défaussé fait passer son prochain tour au joueur choisi. On ne peut pas le reprendre dans la défausse, ni enchaîner les Orages sur le même joueur : celui qui vient de passer son tour est protégé jusqu'à ce qu'il ait rejoué.
- La manche s'arrête quand un joueur n'a plus de cartes. Étape posée = on passe à la suivante. Cartes restées en main : 5 points (1 à 9), 10 (10 à 12), 15 (Orage), 25 (Boussole).
- Le premier à poser la 10e étape gagne à la fin de la manche ; à égalité, le moins de points.

Les dix étapes : 2 brelans · brelan + suite de 4 · suite de 5 + paire · carré + suite de 4 · 6 cartes d'une couleur · suite de 7 · 2 carrés · suite de 4 d'une couleur + brelan · 5 cartes identiques + paire · suite de 9.

## Organisation du code

- `engine.js` : moteur pur (`window.ExpeditionEngine`, aussi chargeable dans Node). État JSON, actions JSON (`draw`, `lay`, `hit`, `discard`, `next`), validation des groupes, recherche d'une pose (`findLay`), bots (`botAction`), vue par joueur (`view`, qui cache les mains des autres).
- `index.html` : l'affichage et le réseau.
- `fx.js` : les effets visuels (cartes qui volent de la pioche aux mains et vers la défausse, feuilles et étincelles quand une étape est posée, éclair et pluie pour l'Orage, pluie de feuilles en fin de manche). Ils respectent le réglage « réduire les animations » de l'appareil.
- `sound.js` : les sons, synthétisés avec Web Audio (marimba, tambours, cartes, tonnerre), sans fichier audio. Bouton « Son » en haut pour couper ; le choix est gardé dans le navigateur.
- `test/sim.js` : tests du moteur et parties simulées entre bots (`node expedition/test/sim.js 200`).

## En ligne

Aucune table Supabase : seulement un canal Realtime `expedition-CODE` (présence + messages).

- L'hôte (celui qui crée la partie) garde l'état complet dans son navigateur et fait jouer les bots. Il envoie à chaque joueur sa propre vue, où les mains des autres ne sont que des nombres.
- Les invités envoient leurs actions ; l'hôte les vérifie avec le moteur.
- Recharger la page reprend la partie (état gardé dans l'onglet). Si un joueur se déconnecte, l'hôte peut faire jouer un bot à sa place ; il reprend sa place en revenant.
- Limite connue : si l'hôte ferme son onglet pour de bon, la partie s'arrête. Entre amis, c'est suffisant ; un serveur serait l'étape suivante pour des parties publiques.

Le hub lance le jeu avec `?create=CODE` (hôte) ou `?join=CODE` (invité).
