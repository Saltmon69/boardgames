# Écho stellaire

Jeu web de déduction : des corps célestes colorés sont cachés dans une grille de 10 × 8. On envoie des signaux depuis les balises du bord (1 à 18, A à R), on note où ils ressortent et de quelle couleur, et on reconstitue la carte.

- **Solo** : deviner un secteur tiré au hasard (mode base ou expert).
- **Multijoueur à 2** : chacun cache ses 5 corps, puis on joue chacun son tour (signal, sonde ou carte soumise). Le jeu répond à la place de l'adversaire.

Tout tient dans `index.html`, sans étape de build.

## Mise en ligne

Le jeu fait partie de Tablée : la configuration Supabase est celle de tout le site (`../shared/config.js`, voir le README à la racine). Aucune table n'est nécessaire pour Écho stellaire : il utilise seulement les canaux temps réel.

## Jouer en local

Ouvrez `index.html` dans un navigateur. Le solo fonctionne directement. Le multijoueur fonctionne aussi en local (servez la racine du dépôt, voir le README principal).

## Organisation du code

- **Moteur** (`window.EchoEngine`) : grille, pièces, tracé des signaux, mélanges de couleurs. Il ne touche pas à la page.
- **État et actions** : chaque coup est une action JSON. En multijoueur, chaque joueur publie son état (questions posées, réponses données) dans la présence du salon `echo-CODE`, et c'est son propre navigateur qui répond aux questions sur son secteur. Les corps cachés ne sont partagés qu'à la fin de la partie.
- **Salon** : `../shared/room.js` (la connexion temps réel unique de Tablée, partagée avec le compte et les amis). Sinon, le salon de claude.ai si la page y est ouverte.

`../shared/vendor/supabase.js` (partagé par tous les jeux) est la version 2.119.1 de supabase-js (licence MIT, voir `shared/vendor/supabase-LICENSE`).
