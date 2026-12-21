# Odyssée

Jeu de parcours de vie pour Tablée : la vie d'un artiste, de l'atelier de jeunesse à sa rétrospective. On lance une roue, on choisit sa route aux carrefours et on cherche à la fois la renommée ★ et le bonheur ♥. Seul contre 1 à 5 bots, ou en ligne de 2 à 6 joueurs.

## Règles en bref

- À son tour : jouer si l'on veut une carte **Opportunité** (une par tour), puis lancer la **roue** (1 à 10) et avancer.
- **Cachet** (€) : on touche son cachet en passant comme en s'arrêtant ; en s'y arrêtant, on reçoit aussi le bonus de sa discipline.
- Cases d'**arrêt** (double cercle) : Rencontre, Atelier, Diplôme, Rétrospective. Aux **carrefours**, on choisit sa route puis on finit son mouvement.
- Trois carrefours : **Beaux-Arts** (25 k€ de frais, plus long, discipline mieux payée au choix parmi trois) ou **Autodidacte** (discipline tout de suite, parmi deux) ; **Famille** (♥) ou **Tournée** (★, coûteuse) ; **Valeur sûre** ou **Chef-d'œuvre** (court, la roue décide).
- Cartes **Imprévu** : effet direct ou choix (dont des paris tranchés par la roue).
- **Atelier** : on l'achète (★ ou ♥ tout de suite) ou on reste locataire ; il est revendu à la Rétrospective, prix bas ou haut selon la roue.
- Sans argent, prêts automatiques de 20 k€, 25 k€ à rendre à la fin.
- **Rétrospective** : +4 ★ au premier arrivé, +3, +2, puis +1. La partie s'arrête quand tout le monde y est.
- **Score** : argent − 25 par prêt + 10 par ★ + 10 par ♥ + 5 × le plus petit des deux (équilibre) + 5 par carte Opportunité gardée.

Règles inspirées des jeux de parcours de vie, avec un nom, un plateau, des cartes et des visuels propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (plateau en graphe, roue, cartes, choix, vues par joueur, bots à 3 niveaux, `pace()` : durée des animations du dernier coup, utilisée par la page et le serveur pour faire attendre les bots). `window.OdysseeEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel. Actions : `{ t:'card', k, v }`, `{ t:'spin' }`, `{ t:'choose', k }`.
- `index.html` : interface. Plateau en SVG (serpentin de 4 rangées, routes parallèles aux carrefours), à faire défiler sur téléphone ; roue animée, pions qui avancent case par case, cartes qui apparaissent, choix sous forme de cartes à toucher. Toucher une case du plateau explique ce qu'elle fait.
- `sound.js` : sons Web Audio (roue en bois, piano, boîte à musique, papier) et une petite valse au piano en option.
- `fx.js` : effets (éclaboussures de peinture, gouttes, bannières de papier, confettis, couronne de laurier).
- `test/sim.js` : tests du moteur et parties simulées entre bots.

## En ligne

Comme les autres jeux, avec `shared/net.js` (l'hôte garde l'état et lance la roue) ou le serveur de jeu (`server/games.js`). Chaque joueur reçoit sa vue : ses cartes Opportunité ; celles des autres restent cachées.

## Vérifier le moteur

```
node odyssee/test/sim.js 100
```
