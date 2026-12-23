# Azulejo

La course du patio pour Tablée, sur les règles classiques du parchís espagnol. Seul contre 1 à 3 bots, ou en ligne de 2 à 4 joueurs.

## Règles en bref

- Un dé, 4 pions par joueur, un tour de 68 cases (sens inverse des aiguilles d'une montre), puis un couloir de 7 cases jusqu'à la fontaine, au nombre exact.
- **Premier lancer** de chaque joueur : un pion sort quel que soit le dé (un 6 fait quand même rejouer).
- **5** : sortie d'un pion, obligatoire tant qu'il en reste à la maison et que deux de ses pions n'occupent pas la case de départ. Si la case est pleine avec au moins un adversaire, le dernier adversaire arrivé est mangé.
- **6** : on rejoue. Il compte **7** sans pion à la maison, et oblige à ouvrir une de ses barrières si c'est possible. Au **troisième 6** de suite, le dernier pion joué rentre à la maison (sauf dans son couloir ou à la fontaine).
- **Manger** : +20 cases. **Rentrer un pion** : +10 cases. Pour le pion de son choix ; la prime est perdue si aucun pion ne peut la jouer en entier.
- **Barrière** : deux pions de même couleur sur une case, infranchissable pour tous. Jamais plus de deux pions par case.
- **12 cases sûres** (étoile) : 5, 12, 17, 22, 29, 34, 39, 46, 51, 56, 63 et 68. On n'y mange pas, deux couleurs peuvent s'y côtoyer.
- Réglages : 4, 2 ou 1 pion à rentrer ; « départ lancé » (un pion déjà sorti).

Les règles du parchís varient d'une table à l'autre ; celles-ci suivent surtout la version de [Ludoteka](https://ludoteka.com/games/parcheesi/rules).

## Fichiers

- `engine.js` : moteur pur, sans dépendance (déplacements permis, prises, primes, barrières, vues, bots à 3 niveaux, durée des animations). `window.AzulejoEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel (`server/games.js`).
- `index.html` : interface (plateau SVG tourné pour que votre couleur soit en bas, aperçu du chemin au survol ou au premier toucher, coup joué tout seul quand il n'y en a qu'un), solo, salon en ligne.
- `sound.js` : sons Web Audio synthétisés (guitare à cordes pincées, castagnettes, palmas, céramique, eau) et un air de guitare en option.
- `fx.js` : effets visuels.
- `test/sim.js` : tests du moteur et parties simulées entre bots.

## En ligne

Comme les autres jeux, avec `shared/net.js` : canal Realtime `azulejo-CODE`, ou le serveur de jeu si `gameServer` est rempli. Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node azulejo/test/sim.js 200
```
