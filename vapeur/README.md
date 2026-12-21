# Vapeur

Jeu de plateau hexagonal pour Tablée, au temps des premiers chemins de fer (1850). Chaque joueur dirige une compagnie ferroviaire : il récolte bois, fer, laine, blé et charbon, pose rails, gares et usines, commerce avec les autres et la banque, et doit composer avec le Saboteur. Seul contre 1 à 5 bots, ou en ligne de 2 à 6 joueurs (à 5 ou 6, plateau agrandi).

## Règles en bref

- 19 tuiles : 4 forêts (bois), 3 mines de fer (fer), 4 pâturages (laine), 4 champs (blé), 3 houillères (charbon), 1 lande. Numéros de 2 à 12 (jamais deux 6 ou 8 côte à côte), 9 ports (4 « 3:1 », 5 « 2:1 » pour une ressource). Plateau tiré au hasard à chaque partie.
- Mise en place : une gare et un rail chacun, puis une deuxième gare et un rail dans l'ordre inverse ; la deuxième gare rapporte une ressource de chaque tuile voisine. Règle de distance : jamais deux gares sur des coins voisins.
- Tour : lancer les dés (production pour tous : 1 par gare, 2 par usine), puis construire, échanger, jouer une carte de progrès, et finir son tour.
- 7 : qui a plus de 7 cartes en défausse la moitié, puis le Saboteur change de tuile (elle ne produit plus) et le joueur vole une carte à un voisin de cette tuile.
- Coûts : rail = bois + fer ; gare = bois + fer + laine + blé ; usine = 2 blé + 3 charbon ; carte de progrès = laine + blé + charbon.
- Banque : 4 contre 1, 3 contre 1 avec un port « 3:1 », 2 contre 1 avec le port de la ressource. Échanges entre joueurs : offre à tous, chacun accepte ou refuse, le joueur du tour choisit avec qui conclure.
- Cartes de progrès (25) : Détective ×14 (déplace le Saboteur), Brevet ×5 (1 point secret), Concession ×2 (2 rails gratuits), Subvention ×2 (2 ressources de la banque), Cartel ×2 (tous vous donnent une ressource choisie). Une par tour, pas celle achetée ce tour-ci.
- Points : gare 1, usine 2, Grande ligne 2 (plus longue ligne, 5 rails au moins), Agence de détectives 2 (3 Détectives au moins), Brevet 1. Le premier à 10 points pendant son tour gagne (8 ou 12 selon la durée choisie).
- Banque à court : si plusieurs joueurs doivent recevoir une ressource qui manque, personne ne la reçoit.

Règles inspirées d'un jeu de colonisation sur plateau hexagonal existant, avec un nom, un thème et des visuels propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (plateau, règles, vues par joueur, bots à 3 niveaux). `window.VapeurEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel. Le plateau est une liste d'hexagones (coordonnées axiales) ; coins, côtés et voisinages en sont déduits (`geo`), ce qui permettra d'autres plateaux (`LAYOUTS`).
- `index.html` : interface. Plateau SVG zoomable ; « Rail », « Gare » ou « Usine » allument les emplacements possibles en doré, un toucher montre l'aperçu, un deuxième (ou « Construire ») confirme. Fenêtre d'échanges (banque et joueurs), défausse, cartes de progrès.
- `sound.js` : sons Web Audio (dés de laiton, enclume, vapeur, sifflet de locomotive, cloche de quai, tiroir-caisse) et un air de piano de music-hall en option.
- `fx.js` : effets (ressources qui filent des tuiles vers les compagnies, étincelles de forge, fumée du Saboteur, bannières, pluie d'engrenages, haut-de-forme du vainqueur).
- `test/sim.js` : tests du moteur et parties simulées entre bots (ressources conservées, pièces jamais en trop, parties qui se terminent).

## En ligne

Comme les autres jeux, avec `shared/net.js` (l'hôte garde l'état) ou le serveur de jeu (`server/games.js`). Chaque joueur ne reçoit que sa vue : ses cartes, et le seul nombre de cartes des autres ; la carte volée et la carte de progrès achetée ne sont montrées qu'aux joueurs concernés. Les défausses et les réponses aux offres peuvent arriver de plusieurs joueurs à la fois (`skipVersion`). Les bots ne proposent pas d'échanges, mais répondent à ceux qu'on leur fait.

## Extension 5-6 joueurs

Choisie d'office à 5 ou 6 compagnies (`LAYOUTS.big`) : 30 tuiles en rangées de 3, 4, 5, 6, 5, 4, 3 (6 forêts, 5 mines de fer, 6 pâturages, 6 champs, 5 houillères, 2 landes), 28 numéros, 11 ports, banque de 24 cartes par ressource, 34 cartes de progrès (20 Détectives, 5 Brevets, 3 de chaque autre). Après chaque tour, **phase de construction** : chacun des autres joueurs, dans l'ordre, peut construire ou acheter une carte de progrès (`{t:'build'}`, `{t:'buy'}`, ou `{t:'pass'}`), sans échange ni carte jouée. Les points gagnés pendant cette phase font gagner au début de son propre tour.

## Extensions envisagées

Ensuite : mer et bateaux (tuiles de mer, îles, routes maritimes) ; puis une extension plus lourde de cités et d'attaques (nouvelles ressources, barbares). Chacune passe par une nouvelle entrée de `LAYOUTS` et quelques règles en plus dans le moteur.

## Vérifier le moteur

```
node vapeur/test/sim.js 60
```
