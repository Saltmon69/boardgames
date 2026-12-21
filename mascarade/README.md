# Mascarade

Jeu de rôles cachés pour Tablée, dans un bal masqué à Venise : des Assassins se cachent parmi les invités. Chaque nuit ils frappent, chaque jour la table débat et vote pour en démasquer un. Seul contre des bots (4 à 12 joueurs à la table), ou en ligne de 4 à 12 joueurs (des bots complètent la table s'il en manque).

## Règles en bref

- Deux camps : les **Invités** et les **Assassins masqués** (1 jusqu'à 5 joueurs, 2 de 6 à 8, 3 de 9 à 12). Les Assassins se connaissent.
- Rôles des Invités : **Espion** (découvre le camp d'un joueur chaque nuit), **Médecin de la peste** (protège un joueur chaque nuit, pas le même deux fois de suite, dès 5 joueurs), **Doge** (voix double, dès 6), **Duelliste** (emporte un joueur en mourant, dès 7), **Empoisonneuse** (un antidote et un poison par partie, dès 8), et les **Invités** sans pouvoir.
- La nuit : les Assassins choisissent ensemble une victime (et chuchotent entre eux), l'Espion enquête, le Médecin protège, puis l'Empoisonneuse décide.
- Au matin : on découvre les morts (et leur rôle, si l'option est choisie). Le jour : débat avec le chat et les déclarations rapides (accuser, défendre, annoncer une enquête, vraie ou fausse), puis vote public. Le plus de voix est démasqué ; égalité : personne.
- Les Invités gagnent quand tous les Assassins sont démasqués ; les Assassins dès qu'ils sont aussi nombreux que les autres vivants.

Jeu inspiré des grands classiques du jeu de rôles cachés, avec un nom, un thème, des rôles et des visuels propres à Tablée.

## Fichiers

- `engine.js` : moteur pur, sans dépendance (rôles, étapes minutées, votes, vues par joueur, bots à 3 niveaux). `window.MascaradeEngine` dans le navigateur, `require` dans Node : le serveur de jeu le charge tel quel. Actions : `ready`, `night`, `witch`, `shoot`, `say`, `vote`, `whisper` (voir l'en-tête du fichier).
- `index.html` : interface. La salle du bal (un masque par joueur), la gazette du bal (morts, déclarations, votes), le coin des complices pour les Assassins, la barre d'actions en bas, le compte à rebours de chaque étape.
- `sound.js` : sons Web Audio (cloche du campanile, clavecin, battements de cœur, plume du vote, chuchotements) et un menuet en option.
- `test/sim.js` : tests du moteur et parties simulées entre bots (vues sans fuite de rôle, fins de partie correctes).

## Le meneur et le temps

Chaque étape (nuit, débat, vote…) a une durée, gardée dans l'état (`endsAt`). Elle finit plus tôt quand tout le monde a agi. C'est l'hôte qui compte le temps : le serveur de jeu (`server/games.js`, fonctions `clock` et `tick`, appelées par `server/rooms.js`), ou, sans serveur, le navigateur de l'hôte. Chaque joueur ne reçoit que sa vue : son rôle, ses complices s'il est Assassin, ses enquêtes s'il est l'Espion, les rôles des morts si l'option est choisie. Tout est révélé à la fin.

## Bots

Chaque bot tient un carnet de soupçons (jamais envoyé aux joueurs), nourri seulement par ce qu'il a le droit de savoir : les déclarations, les votes, les rôles révélés, ses enquêtes. Les bots Espions annoncent leurs découvertes, les Assassins accusent pour se fondre dans la masse et, au niveau le plus fort, se font passer pour l'Espion. Les bots ne lisent pas le chat libre : pour les convaincre, utilisez les déclarations rapides.

## Vérifier le moteur

```
node mascarade/test/sim.js 200
```
