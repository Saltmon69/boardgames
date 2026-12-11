# Butin

Jeu de dés de pirates pour Tablée : secouez le gobelet, gardez vos meilleurs dés et remplissez votre feuille de butin en 13 tours. Seul (pour battre son record ou contre 1 à 5 bots) ou en ligne de 2 à 6 joueurs.

## Règles en bref

- 5 dés, 3 lancers par tour. Entre deux lancers, on garde les dés qu'on veut et on relance les autres.
- Après n'importe quel lancer, on inscrit le résultat dans une case libre de sa feuille (0 si la combinaison n'y est pas). 13 cases, 13 tours.
- Haut de la feuille : Rats de cale, Mousses, Matelots, Canonniers, Officiers, Capitaines (somme des 1, des 2… des 6). Prime de l'équipage : +35 si ces six cases font au moins 63.
- Bas de la feuille : Trio (3 identiques, somme des dés), Mutinerie (4 identiques, somme), Abordage (3 + 2 identiques, 25), Petite traversée (suite de 4, 30), Grande traversée (suite de 5, 40), Kraken (5 identiques, 50), Fortune de mer (somme des dés).
- Kraken en plus : +100 pour chaque nouveau Kraken si la case Kraken vaut déjà 50. Si la case du haut de cette valeur est remplie, il sert de joker pour l'Abordage et les Traversées.
- Le plus gros butin gagne.

## Fichiers

- `engine.js` : moteur pur (règles, calcul des cases, bots). `window.ButinEngine` dans le navigateur, `require` dans Node. Les bots calculent l'espérance exacte des lancers restants (tables précalculées des 252 jets possibles) ; trois niveaux en ajoutant un peu d'imprécision.
- `index.html` : interface (tonneau, gobelet, feuille de butin), solo, salon en ligne. Raccourcis : Espace pour lancer, 1 à 5 pour garder un dé.
- `sound.js` : sons Web Audio synthétisés (gobelet, dés qui rebondissent, pièces, cloche du navire, canon, Kraken) et chanson de marins en option.
- `fx.js` : effets visuels (pièces qui volent vers la feuille, éclaboussures, tentacules du Kraken, bannières, pluie de doublons).
- `test/sim.js` : tests du moteur et parties simulées entre bots.

## En ligne

Aucune table Supabase : un canal Realtime `butin-CODE`. L'hôte garde l'état, lance les dés et fait jouer les bots ; les invités envoient leurs actions. Un joueur déconnecté peut être remplacé par un bot et reprend sa place à son retour. Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node butin/test/sim.js 100
```
