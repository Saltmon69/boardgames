# Delta

Jeu de tuiles triangulaires sur les rives du Nil pour Tablée : accordez les chiffres des pierres, bâtissez pyramides, ponts et soleils, et videz votre main avant les autres. Seul contre 1 à 5 bots, ou en ligne de 2 à 6 joueurs.

## Règles en bref

- 56 pierres triangulaires : trois chiffres de 0 à 5 par pierre, rangés dans l'ordre croissant dans le sens des aiguilles d'une montre (toutes les combinaisons, dont 6 triples).
- Main : 9 pierres à 2 joueurs, 7 à 3 ou 4, 6 à 5 ou 6. Le plus gros triple commence (à défaut, la plus grosse pierre) ; la première pierre se pose au centre.
- À son tour : poser une pierre contre une autre par un côté, chaque coin qui touche un coin déjà posé portant le même chiffre. On marque la somme des trois chiffres.
- Sinon : piocher (−5), jusqu'à 3 fois, puis passer (−10).
- Bonus : ouverture par un triple +10, **Pyramide** +20 (grand triangle de 4 pierres), **Pont du Nil** +40 (un côté contre une pierre, la pointe opposée contre une autre), **Soleil de Râ** +50 (6 pierres autour d'un point). Ils se cumulent.
- Fin de manche : le premier qui vide sa main marque 25 + la somme des pierres des autres. Partie bloquée (réserve vide, tout le monde passe) : le plus petit reste marque les restes des autres moins le sien.
- Durée au choix : une manche, ou jusqu'à 200 ou 400 points.

Règles inspirées d'un jeu de dominos triangulaires existant, avec un nom, un thème et des bonus propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (pierres, grille de triangles, poses permises, points et bonus, vues par joueur, bots à 3 niveaux Scribes / Prêtres / Pharaons). `window.DeltaEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel (`server/games.js`).
- `index.html` : interface (plateau SVG avec zoom, cases dorées où la pierre choisie peut aller, aperçu à tourner avant de poser, aide « meilleur coup », main au toucher), solo, salon en ligne. Chiffres en couleurs, ou à l'égyptienne (bâtons) avec le bouton « Chiffres ».
- `sound.js` : sons Web Audio synthétisés (pierres sur la dalle, sable, sistre, harpe, flûte de roseau, gong du Soleil) et un air oriental en option.
- `fx.js` : effets visuels (pierres qui volent, bannières des bonus, disque solaire, pétales et ankhs du vainqueur).
- `test/sim.js` : tests du moteur et parties simulées entre bots (aucune pierre perdue ni dupliquée).

## Grille

La case (x, y) pointe vers le haut si x + y est pair, vers le bas sinon. Ses coins sont des points (u, l) du réseau, et chaque point posé garde un seul chiffre : une pose est permise si la case touche une pierre par un côté et si chacun de ses coins est libre ou porte déjà le même chiffre.

## En ligne

Comme les autres jeux, avec `shared/net.js` : canal Realtime `delta-CODE`, ou le serveur de jeu si `gameServer` est rempli. Chacun ne reçoit que sa main ; celles des autres sont montrées à la fin de la manche. Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node delta/test/sim.js 200
```
