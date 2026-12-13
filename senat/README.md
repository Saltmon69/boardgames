# Sénat

Jeu de cartes d'influence dans la Rome antique pour Tablée : faites et défaites les factions au Sénat, peuplez votre domaine de clients honorés, et glissez chez vos rivaux ceux qui vont tomber en disgrâce. Seul contre 1 à 4 bots, ou en ligne de 2 à 5 joueurs.

## Règles en bref

- 84 cartes : 6 factions (Aigles, Lauriers, Tridents, Épis, Colonnes, Amphores) de 14 cartes chacune : 7 sénateurs, 2 patriciens, 2 sicaires, 1 espion, 2 prétoriens. Selon le nombre de joueurs, des cartes sont retirées face cachée pour que chacun joue autant de tours (60 cartes à 2, 72 à 3, 84 à 4, 75 à 5).
- À son tour : piocher 3 cartes et les jouer toutes, une par destination : une au Sénat (faveur ou disgrâce de sa faction), une dans son domaine, une dans le domaine d'un rival.
- Au Sénat, une faction est honorée si sa faveur pèse plus que sa disgrâce, déchue dans le cas contraire, neutre à égalité (un patricien pèse 2).
- Fin : quand la pioche est vide. Dans chaque domaine, une carte d'une faction honorée rapporte sa valeur, une carte d'une faction déchue la coûte.
- Sicaire : élimine, s'il le veut, une carte de l'endroit où il arrive (Sénat ou domaine), sauf un prétorien. Espion : posé face cachée dans un domaine, révélé à la fin. Prétorien : intouchable.
- Deux missions secrètes par joueur (+3 ou +4) : une faction honorée ou déchue, 2 patriciens, 2 prétoriens, 5 factions, le domaine le plus peuplé, au plus une carte déchue, 2 éliminations.
- Égalité : le meilleur domaine l'emporte.

Règles inspirées d'un jeu de cour existant, avec un nom, un thème, des cartes et des missions propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (règles, paquet, missions, vues par joueur, bots à 3 niveaux). `window.SenatEngine` dans le navigateur, `require` dans Node : il peut tourner tel quel sur un serveur de jeu. Les noms affichés sont regroupés dans `NAMES`, les règles ne manipulent que des identifiants (`f0`…`f5`, `sicarius`, `spy`…).
- `index.html` : interface (Sénat en six colonnes faveur / disgrâce, domaines groupés par faction, main, missions, choix de la destination et de la victime du sicaire), solo, salon en ligne. Chaque type de carte a son pictogramme (buste, « II », dague, œil, bouclier) et chaque faction sa couleur et son emblème.
- `sound.js` : sons Web Audio synthétisés (tablettes sur le marbre, lyre, cornu, rumeur de l'assemblée, dague du sicaire, bouclier) et un air de lyre en option.
- `fx.js` : effets visuels (cartes qui volent, sceau quand une faction bascule, coup de dague, pétales, couronne de laurier du vainqueur).
- `test/sim.js` : tests du moteur et parties simulées entre bots (aucune carte perdue ni dupliquée, même nombre de tours pour tous).

## En ligne

Comme les autres jeux, avec `shared/net.js` : canal Realtime `senat-CODE`, l'hôte garde l'état et fait jouer les bots, chaque joueur ne reçoit que sa vue chiffrée (sa main, ses missions, ses propres espions ; les espions des autres restent masqués, y compris dans les événements). Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node senat/test/sim.js 200
```
