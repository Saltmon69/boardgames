# Écho stellaire

Jeu web de déduction : des corps célestes colorés sont cachés dans une grille de 10 × 8. On envoie des signaux depuis les balises du bord (1 à 18, A à R), on note où ils ressortent et de quelle couleur, et on reconstitue la carte.

- **Solo** : deviner un secteur tiré au hasard (mode base ou expert).
- **Multijoueur à 2** : chacun cache ses 5 corps, puis on joue chacun son tour (signal, sonde ou carte soumise). Le jeu répond à la place de l'adversaire.

Tout tient dans `index.html`, sans étape de build.

## Mise en ligne

### 1. Supabase (le multijoueur)

1. Créez un compte et un projet gratuit sur [supabase.com](https://supabase.com).
2. Dans le projet, ouvrez **Project Settings → API**. Copiez l'adresse du projet (`Project URL`) et la clé publique (`anon` / `publishable`).
3. Collez-les dans `config.js`.

Aucune table n'est nécessaire : le jeu utilise seulement les canaux temps réel (Realtime, actif par défaut). Ne mettez jamais la clé `service_role` dans ce fichier.

### 2. GitHub Pages (l'hébergement)

1. Dans le dépôt, ouvrez **Settings → Pages**.
2. Choisissez **Deploy from a branch**, la branche `main` et le dossier `/ (root)`.
3. Après une minute, le jeu est en ligne à `https://<votre-pseudo>.github.io/boardgames/echo-stellaire/`.

Partagez ce lien : n'importe qui peut jouer, sans compte.

## Jouer en local

Ouvrez `index.html` dans un navigateur. Le solo fonctionne directement. Le multijoueur fonctionne aussi en local dès que `config.js` est rempli.

## Organisation du code

- **Moteur** (`window.EchoEngine`) : grille, pièces, tracé des signaux, mélanges de couleurs. Il ne touche pas à la page.
- **État et actions** : chaque coup est une action JSON. En multijoueur, chaque joueur publie son état (questions posées, réponses données) dans la présence du salon `echo-CODE`, et c'est son propre navigateur qui répond aux questions sur son secteur. Les corps cachés ne sont partagés qu'à la fin de la partie.
- **Salon** : `supabaseRooms()` si `config.js` est rempli. Sinon, le salon de claude.ai si la page y est ouverte.

`../shared/vendor/supabase.js` (partagé par tous les jeux) est la version 2.119.1 de supabase-js (licence MIT, voir `shared/vendor/supabase-LICENSE`).
