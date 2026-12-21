# Safari

La course de la savane pour Tablée, sur les règles des petits chevaux : zèbres, gazelles, éléphants et girafes font le tour du point d'eau, puis grimpent leur sentier jusqu'à la source. Seul contre 1 à 3 bots, ou en ligne de 2 à 4 joueurs.

## Règles en bref

- 2 à 4 troupeaux de 4 animaux, au départ dans leur enclos. Piste de 56 cases (14 par troupeau), sens des aiguilles d'une montre.
- À son tour : lancer le dé, puis déplacer **un** animal. Un **6** fait sortir un animal sur sa case de départ, et fait rejouer.
- Un animal qui s'arrête sur un animal adverse le renvoie à l'enclos. On ne s'arrête pas sur son propre troupeau, et on ne dépasse pas les autres animaux (option **galop libre** : dépassement permis).
- Arrivée **pile** au pied du sentier (case juste avant le départ), sinon on recule de l'excédent. Montée **classique** : un 1 pour la 1re marche, un 2 pour la 2e… jusqu'à la 6e, puis un 6 pour la source. Option **montée rapide** : on continue d'avancer dans le sentier, nombre exact pour la source.
- Gagne le premier troupeau qui rentre ses 4 animaux (ou 2, ou 1, selon la durée choisie).

Règles des petits chevaux traditionnels (d'après Wikipédia), avec un nom et un thème propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (piste, sentiers, déplacements permis, prises, vues, bots à 3 niveaux Lionceaux / Guépards / Lions). `window.SafariEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel (`server/games.js`).
- `index.html` : interface (plateau SVG tourné pour que votre troupeau soit en bas, dé à lancer, animaux qui sautent de case en case, aperçu du chemin au survol ou au premier toucher, coup joué tout seul quand il n'y en a qu'un), solo, salon en ligne.
- `sound.js` : sons Web Audio synthétisés (dé dans une calebasse, sabots, djembé, kalimba, oiseaux, barrissement à chaque prise) et un air de kalimba en option.
- `fx.js` : effets visuels (sauts, poussière, bannières, pluie de feuilles, coupe du vainqueur).
- `test/sim.js` : tests du moteur et parties simulées entre bots (jamais deux animaux sur une case).

## En ligne

Comme les autres jeux, avec `shared/net.js` : canal Realtime `safari-CODE`, ou le serveur de jeu si `gameServer` est rempli. Rien n'est caché dans ce jeu : chacun reçoit tout le plateau. Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node safari/test/sim.js 200
```
