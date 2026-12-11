# Néon Arcade

Le carrom (jeu traditionnel du domaine public) version salle d'arcade des années 80 pour Tablée : visez, tirez votre palet comme une fronde, empochez vos pions et couvrez la reine. Seul contre des bots (1 contre 1, ou 2 contre 2 avec un bot partenaire) ou en ligne à 2 ou à 4 en équipes.

## Règles en bref

- Deux camps de 9 pions : Cyan (clairs) et Magenta (sombres), plus la reine dorée au centre.
- On place son palet sur sa ligne de base, sans toucher de pion, puis on tire vers l'avant.
- Empocher un de ses pions (ou la reine) permet de rejouer ; sinon la main passe.
- La reine doit être couverte : empocher un de ses pions dans le même tir ou au suivant, sinon elle revient au centre. Pas le droit de rentrer le dernier pion d'une couleur avant que la reine soit couverte.
- Faute (palet dans une poche) : les pions de sa couleur rentrés pendant ce tir reviennent au centre, plus un pion de pénalité.
- Le gagnant du plateau marque 1 point par pion adverse restant, +3 s'il a couvert la reine (sous 22 points). Partie en un plateau, ou match en 25 points (8 plateaux au plus).

## Commandes

- Glisser le palet de côté (ou la réglette sous le plateau) : le placer.
- Appuyer ailleurs sur le plateau et tirer vers l'arrière : viser et doser la puissance, relâcher pour tirer.
- Clavier : ← → placer (Maj pour affiner), ↑ ↓ orienter, Espace maintenu puis relâché pour tirer.
- Toucher le plateau pendant un tir l'accélère. Le « viseur » (ligne de visée et pion fantôme) peut être coupé.

## Fichiers

- `engine.js` : moteur pur (physique, règles, bots). `window.CarromEngine` dans le navigateur, `require` dans Node.
  - La simulation d'un tir n'utilise que `+ - * /` et `Math.sqrt` à pas fixe (1/600 s) : elle donne exactement le même résultat dans tous les navigateurs.
  - Les bots cherchent pour chaque pion et chaque poche le point d'impact, les positions du palet sans obstacle, puis simulent réellement les meilleurs tirs (et quelques tirs au hasard). Trois niveaux : Rookie, Pro, Champion (plus ou moins de tirs étudiés, main plus ou moins sûre).
- `index.html` : interface (plateau en canvas, visée, animations), solo, salon en ligne.
- `sound.js` : sons Web Audio synthétisés (clacs, bandes, poches, reine, fautes) et musique synthwave en option.
- `fx.js` : effets visuels (étincelles, anneaux de poche, feux d'artifice, tremblement, bannières néon).
- `test/sim.js` : tests du moteur et parties simulées entre bots.

## En ligne

Aucune table Supabase : un canal Realtime `carrom-CODE`. L'hôte garde l'état, arbitre et fait jouer les bots ; un tir n'est qu'une position et une vitesse. Chacun rejoue l'animation à partir de la position de départ (`last.before`) et du tir, et l'état final de l'hôte fait foi. Pendant qu'un joueur vise, sa visée est diffusée aux autres. Un joueur déconnecté peut être remplacé par un bot et reprend sa place à son retour. Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node carrom/test/sim.js 6
```
