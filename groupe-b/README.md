# Groupe B

Course de cartes au temps des monstres du rallye des années 80, pour Tablée : couvrez 1000 km pile de spéciales, envoyez crevaisons, pannes sèches et drapeaux rouges à vos rivaux, abattez vos atouts et tentez le coup fourré. Seul contre 1 à 3 bots, ou en ligne de 2 à 4 pilotes.

## Règles en bref

- 106 cartes : 46 étapes (25, 50, 75, 100 et 200 km), 18 coups durs, 38 parades, 4 atouts. 6 cartes en main ; à son tour on pioche, puis on joue ou on défausse une carte.
- Pour poser une étape, il faut être en course : un **Départ** visible sur sa pile de course. On ne dépasse jamais 1000 km, et pas plus de deux étapes de 200 km par manche.
- Coups durs (sur un adversaire déjà parti et pas déjà arrêté) et leurs parades : Sortie de route / Mécanos, Panne sèche / Jerrican, Crevaison / Roue de secours, Drapeau rouge / Départ. Après une parade, il faut un nouveau Départ. Le **Brouillard** (pile de vitesse, même sur un pilote à l'arrêt) limite les étapes à 50 km jusqu'à l'**Éclaircie**.
- Atouts (protection pour la manche, annulent le coup dur en cours, font rejouer) : Pilote de légende, Réservoir d'endurance, Pneus renforcés, Copilote hors pair (drapeau rouge et brouillard, et plus besoin de Départ).
- Coup fourré : quand on reçoit le coup dur dont on tient l'atout, on peut l'abattre aussitôt ; le coup dur part à la défausse, on pioche et c'est à soi de jouer.
- Fin de manche : un pilote atteint 1000 km, ou la pioche est vide et toutes les cartes sont jouées.
- Points : 1 par km, 100 par atout, +300 pour les quatre, +300 par coup fourré ; pour celui qui arrive : 400, +300 après la fin de la pioche, +300 sans étape de 200 km, +500 si personne d'autre n'a roulé (capot). Partie en une manche, ou jusqu'à 2500 ou 5000 points.

Règles inspirées d'un jeu de cartes de course existant, avec un nom, un thème et des visuels propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (cartes, coups permis, coup fourré, points, vues par joueur, bots à 3 niveaux). `window.GroupeBEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel. Actions : `{ t:'play', card, target }`, `{ t:'discard', card }`, `{ t:'cf', yes }`, `{ t:'next' }`.
- `index.html` : interface. La spéciale (une piste par pilote, la voiture avance avec les km), les équipages (pile de course, brouillard, atouts, points), la main toujours visible en bas. Toucher une carte la choisit (les cartes jouables sont entourées de vert), la toucher encore la joue ; pour un coup dur, on touche l'équipage visé. Fenêtre dédiée pour le coup fourré.
- `sound.js` : sons Web Audio (moteur turbo, pétarades, dérapage, pneu qui éclate, klaxon, clé, feux du départ, foule) et un air de synthé des années 80 en option.
- `fx.js` : effets (cartes qui volent, graviers, fumée, bannières de course, confettis et drapeaux à damier, coupe du vainqueur).
- `test/sim.js` : tests du moteur et parties simulées entre bots (aucune carte perdue ni dupliquée, jamais plus de 1000 km ni de trois 200 km).

## En ligne

Comme les autres jeux, avec `shared/net.js` (l'hôte garde l'état) ou le serveur de jeu (`server/games.js`, jeu `groupe-b`). Chaque joueur ne reçoit que sa vue : sa main, et le nombre de cartes des autres ; la carte piochée par un autre n'apparaît pas. Le chef de salle lance la manche suivante.

## Vérifier le moteur

```
node groupe-b/test/sim.js 60
```
