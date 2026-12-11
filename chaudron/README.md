# Chaudron

Jeu de cartes d'alchimistes pour Tablée : remplacez les ingrédients de votre grille, distillez les colonnes identiques et terminez avec la potion la plus légère. Seul contre des bots (1 à 7) ou en ligne de 2 à 8 joueurs.

## Règles en bref

- 150 cartes de −2 à 12 (5 × −2, 10 × −1, 15 × 0, 10 de chaque valeur de 1 à 12), en cinq familles d'ingrédients : poussière d'étoile (−2, −1), rosée de lune (0), herbes (1 à 4), champignons (5 à 8), yeux de triton et autres horreurs (9 à 12).
- Chacun a 12 cartes face cachée en 3 rangées × 4 colonnes et en retourne 2 au début de la manche.
- À son tour : prendre la carte du chaudron (défausse) et l'échanger avec une carte de sa grille, ou piocher puis échanger, ou jeter la carte piochée et retourner une carte cachée.
- Trois cartes visibles identiques dans une colonne sont distillées : elles quittent la grille.
- Dès qu'un joueur a tout révélé, les autres jouent un dernier tour. Celui qui a fini voit ses points doublés s'il n'a pas strictement le plus petit score de la manche (et que ses points sont positifs).
- Durées : 100 points, 50 points ou une seule manche. Le plus petit total gagne.

## Fichiers

- `engine.js` : moteur pur (règles, vue par joueur, bots). `window.ChaudronEngine` dans le navigateur, `require` dans Node.
- `index.html` : interface, solo, salon en ligne.
- `sound.js` : sons Web Audio synthétisés (bulles, fioles, carillons, réverbération) et musique d'ambiance en option.
- `fx.js` : effets visuels (cartes qui volent, fumée de distillation, étincelles, cercle magique, bannières).
- `test/sim.js` : simulation de parties entre bots pour vérifier le moteur.

## En ligne

Aucune table Supabase : un canal Realtime `chaudron-CODE`. L'hôte garde l'état, fait jouer les bots et envoie à chacun sa vue (cartes cachées masquées) ; les invités envoient leurs actions. Un joueur déconnecté peut être remplacé par un bot et reprend sa place à son retour. Le hub peut inviter un ami avec `?create=CODE` / `?join=CODE`.

## Vérifier le moteur

```
node chaudron/test/sim.js 300
```
