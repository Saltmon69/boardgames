# Atout

La belote classique à quatre, en deux équipes, au comptoir d'un café des années 50, pour Tablée : on prend ou on passe, le valet et le 9 d'atout font la loi, on coupe, on surcoupe, et celui qui tient le roi et la dame d'atout annonce belote et rebelote. Seul avec trois bots (un partenaire, deux adversaires), ou en ligne de 2 à 4 joueurs (les places libres sont prises par des bots).

## Règles en bref

- 32 cartes, 4 joueurs, équipes face à face. 5 cartes chacun, la suivante est retournée.
- Enchères : 1er tour, prendre la couleur retournée comme atout ou passer ; 2e tour, nommer une autre couleur ou passer ; si personne ne prend, on redonne. Le preneur ramasse la carte retournée et 2 cartes, les autres 3 (8 chacun).
- Jeu : fournir la couleur ; à l'atout, monter si possible ; sans la couleur, couper si l'adversaire est maître (surcouper s'il a coupé, sinon sous-couper), libre si le partenaire est maître.
- Valeurs : atout V 20, 9 14, A 11, 10 10, R 4, D 3 ; hors atout A 11, 10 10, R 4, D 3, V 2. Dix de der : 10. 162 points par donne. Belote-rebelote : 20.
- Contrat : l'équipe du preneur doit faire plus que la défense, sinon elle est dedans (162 pour la défense, le preneur garde sa belote). Litige : les points du preneur vont à l'équipe qui gagne la donne suivante. Capot : 252.
- Annonces (option, activée par défaut) : tierce 20, cinquante 50, cent 100, carré de valets 200, de 9 150, d'as, de 10, de rois ou de dames 100. Déclarées automatiquement au premier pli ; seule l'équipe qui a la meilleure annonce marque les siennes ; elles comptent dans le contrat (et vont à la défense si le preneur est dedans, à l'équipe qui fait capot dans tous les cas).
- Partie en 500, 1000 ou 1500 points.

Règles d'après la belote traditionnelle française ; nom, thème et dessins des cartes propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (donne, enchères, cartes permises, plis, belote, points, vues par joueur, bots à 3 niveaux). `window.AtoutEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel. Actions : `{ t:'bid', take, suit }`, `{ t:'play', card }`, `{ t:'next' }`. Fin de partie : `G.places` (1 pour les deux gagnants), lu par `shared/results.js`.
- `index.html` : interface. Le tapis vert (moi en bas, mon partenaire en face), le pli au centre, l'ardoise des points, la main en bas. Toucher une carte la choisit (les cartes permises sont entourées de vert), la toucher encore la joue. Dans le salon en ligne, le chef de salle choisit les équipes.
- `sound.js` : sons Web Audio (cartes battues, claquées, coupe, verres qui trinquent, brouhaha) et une petite valse musette en option.
- `fx.js` : effets (cartes qui volent, carte retournée, bannières en néon, textes à la craie, confettis).
- `test/sim.js` : tests du moteur et parties simulées entre bots (32 cartes toujours là, 162 points par donne, coups toujours permis).

## Vérifier le moteur

```
node atout/test/sim.js 60
```
