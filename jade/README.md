# Jade

Jeu de tuiles numérotées au palais impérial pour Tablée : formez des suites et des séries, réorganisez toute la table pour y glisser vos tuiles, et videz votre chevalet avant les autres. Seul contre 1 à 3 bots, ou en ligne de 2 à 4 joueurs.

## Règles en bref

- 106 tuiles : les nombres 1 à 13 en quatre couleurs (jade, cinabre, ivoire, encre), chacune en deux exemplaires, et deux Dragons (jokers). 14 tuiles chacun, le reste forme la réserve.
- Combinaisons : une suite (au moins 3 nombres consécutifs de la même couleur, le 1 ne suit pas le 13) ou une série (3 ou 4 fois le même nombre, couleurs toutes différentes). Le Dragon remplace n'importe quelle tuile.
- À son tour : poser au moins une tuile de son chevalet, ou piocher une tuile.
- Première pose : uniquement avec ses propres tuiles, au moins 30 points (une tuile vaut son nombre, le Dragon la tuile qu'il remplace). Avant elle, on ne touche pas à la table.
- Ensuite : réorganisation libre de la table (compléter, couper, déplacer, reprendre un Dragon en le remplaçant), si toutes les combinaisons sont valides à la fin du tour et qu'aucune tuile de la table ne revient sur un chevalet.
- Fin : le premier chevalet vide gagne. Réserve vide et un tour complet sans pose : le plus petit chevalet gagne. Chaque perdant perd la valeur de ses tuiles (Dragon = 30), le gagnant marque la somme.

Règles inspirées d'un jeu de tuiles existant, avec un nom, un thème et des visuels propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (tuiles, combinaisons, vérification d'une pose, vues par joueur, bots à 3 niveaux). `window.JadeEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel. Une pose est envoyée comme la table entière voulue à la fin du tour (`{ t:'play', sets:[[ids]…] }`), le moteur vérifie tout ; sinon `{ t:'draw' }`.
- `index.html` : interface. Le joueur réorganise une table « brouillon » (toucher pour choisir, toucher une cible pour poser, ou glisser au doigt ou à la souris), les combinaisons invalides sont entourées de rouge, et rien n'est envoyé avant « Valider ». « Annuler » remet la table du début du tour, « ⇄ » fait passer un Dragon de l'autre côté d'une suite. Chevalet toujours visible en bas, tri par couleur ou par nombre.
- `sound.js` : sons Web Audio (tuiles sur la laque, soie, clochettes, gong, cithare) et un air pentatonique en option.
- `fx.js` : effets (tuiles qui glissent sur la table, poussière d'or, bannières, fleurs de prunier, médaillon du vainqueur).
- `test/sim.js` : tests du moteur et parties simulées entre bots (aucune tuile perdue ni dupliquée, table toujours valide).

## En ligne

Comme les autres jeux, avec `shared/net.js` (canal `jade-CODE`, l'hôte garde l'état) ou le serveur de jeu (`server/games.js`). Chaque joueur ne reçoit que sa vue : son chevalet et le nombre de tuiles des autres ; la tuile piochée par un autre n'apparaît pas dans les événements.

## Vérifier le moteur

```
node jade/test/sim.js 60
```
