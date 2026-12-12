# Arcanes

Duel de mages à deux pour Tablée, sur les règles de la Crapette française : videz votre grimoire et votre pioche avant votre rival, montez les autels, maudissez-le en chargeant ses piles, et criez « Contresort ! » quand il enfreint une priorité. Seul contre un bot (3 niveaux), ou en ligne à deux.

## Règles en bref

- Chaque mage a son paquet de 52 cartes : quatre éléments (Lune et Givre pour l'ombre, Flamme et Soleil pour la lumière), de 1 à 13 (11 Apprenti, 12 Enchanteresse, 13 Archimage).
- Au départ : grimoire de 13 cartes (seule celle du dessus est visible), 4 cartes posées dans le cercle (8 piles communes), le reste en pioche. La plus forte carte de grimoire commence (à égalité, la plus forte carte posée au cercle).
- Autels (8, au centre) : par élément, de 1 à 13. Cercle : en descendant, en alternant lumière et ombre ; une pile vide prend n'importe quelle carte. Maudire : sur le grimoire ou la défausse adverse, même élément, une de plus ou une de moins.
- On ne joue jamais de sa propre défausse. Vers les autels seulement, on peut prendre la carte visible du grimoire ou de la défausse adverses.
- Le tour : la carte du dessus de la pioche se retourne d'elle-même ; on joue autant de coups qu'on veut, on retourne la suivante quand on a placé la précédente, et le tour s'arrête quand on défausse la carte retournée. Pioche vide : la défausse est retournée.
- Priorités (la règle la plus stricte de la Crapette française) : une de ses cartes visibles qui peut monter sur un autel doit y monter d'abord ; la carte du grimoire passe avant celles de la pioche. À la faute, l'adversaire crie « Contresort ! » avant le coup suivant et prend la main. Une fausse alerte l'empêche de crier jusqu'au prochain tour.
- Variante indulgente (au choix) : les coups fautifs sont refusés.
- Une partie qui ne progresse plus (ou trop longue) se départage au plus petit nombre de cartes restantes.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (règles, donne, fautes, vues par joueur, bots à 3 niveaux). `window.ArcanesEngine` dans le navigateur, `require` dans Node : il peut tourner tel quel sur un serveur de jeu. Les règles gardent les mots du jeu classique (`crap`, `stock`, `waste`, `found`, `tab`), les noms affichés sont dans `NAMES`.
- `index.html` : interface (table, glisser-déposer ou clic, bouton « Contresort ! » avec la touche C), solo, salon en ligne.
- `sound.js` : sons Web Audio synthétisés (pages, cristaux des autels qui montent avec la pile, malédictions, éclair du contresort) et une musique de harpe en option.
- `fx.js` : effets visuels (cartes qui volent, étincelles et cercles de runes, fumée et œil des malédictions, onde de choc du contresort, pluie d'étoiles).
- `test/sim.js` : tests du moteur et parties simulées entre bots (aucune carte perdue ni dupliquée).

## En ligne

Comme les autres jeux, avec `shared/net.js` : canal Realtime `arcanes-CODE`, l'hôte garde l'état et fait jouer le bot éventuel. La faute en cours n'est jamais envoyée aux joueurs : il faut la repérer soi-même. Le cri « Contresort ! » est accepté même si l'état a changé entre-temps (il est jugé sur l'état de l'hôte au moment où il arrive). Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node arcanes/test/sim.js 200
```
