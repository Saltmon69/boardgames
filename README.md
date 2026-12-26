# Tablée

Des jeux de société à jouer dans le navigateur, seul ou entre amis. La page d'accueil (`index.html`) est le hub : catalogue des jeux, compte joueur, pseudo, liste d'amis et invitations à une partie.

| Jeu | Dossier | Modes |
| --- | --- | --- |
| Écho stellaire | [`echo-stellaire/`](echo-stellaire/) | solo, multijoueur à 2 |
| Expédition | [`expedition/`](expedition/) | solo contre des bots, 2 à 6 joueurs en ligne |
| Néocité | [`neocite/`](neocite/) | solo contre des bots, 2 à 6 joueurs en ligne |
| Chaudron | [`chaudron/`](chaudron/) | solo contre des bots, 2 à 8 joueurs en ligne |
| Butin | [`butin/`](butin/) | solo (record ou contre des bots), 2 à 6 joueurs en ligne |
| Couronnes | [`couronnes/`](couronnes/) | solo contre des bots, 2 à 5 joueurs en ligne |
| Sénat | [`senat/`](senat/) | solo contre des bots, 2 à 5 joueurs en ligne |
| Jade | [`jade/`](jade/) | solo contre des bots, 2 à 4 joueurs en ligne |
| Delta | [`delta/`](delta/) | solo contre des bots, 2 à 6 joueurs en ligne |
| Odyssée | [`odyssee/`](odyssee/) | solo contre des bots, 2 à 6 joueurs en ligne |
| Safari | [`safari/`](safari/) | solo contre des bots, 2 à 4 joueurs en ligne |
| Groupe B | [`groupe-b/`](groupe-b/) | solo contre des bots, 2 à 4 joueurs en ligne |
| Vapeur | [`vapeur/`](vapeur/) | solo contre des bots, 2 à 6 joueurs en ligne |
| Atout | [`atout/`](atout/) | solo avec 3 bots, 2 à 4 joueurs en ligne (bots aux places libres) |
| Mascarade | [`mascarade/`](mascarade/) | solo contre des bots, 4 à 12 joueurs en ligne (rôles cachés) |
| Azulejo | [`azulejo/`](azulejo/) | solo contre des bots, 2 à 4 joueurs en ligne |

## Organisation

- `index.html` : le hub Tablée. Pour ajouter un jeu, ajoutez une entrée au tableau `GAMES` en haut du script.
- `shared/util.js` : petits outils communs (échappement HTML, stockage du navigateur, codes de partie). À inclure en premier.
- `shared/config.js` : adresse du projet Supabase et clé publique (publishable / anon), communes à tout le site.
- `shared/tablee.js` : le compte Tablée dans les jeux (pseudo du profil, pastille « amis en ligne », bannière d'invitation, présence « joue à … », boutons « Partager le lien » marqués `data-tablee-share`, invitation d'amis dans le salon `data-tablee-invite`, alerte « à vous de jouer » et confirmation avant de quitter et écran allumé par `Tablee.sync({ on, play, mine })`). Chaque jeu l'inclut et appelle `Tablee.init({ game, nickKey })`, avec un `<span data-tablee-bar></span>` dans son en-tête.
- `shared/presence.js` : la présence « en ligne, joue à … », visible seulement par ses amis (un canal temps réel privé par joueur, réservé à lui et à ses amis par les règles de `schema.sql`). Utilisé par le hub et `shared/tablee.js`.
- `shared/room.js` : salon temps réel générique (présence + messages) sur la connexion unique du joueur. Base de `shared/net.js`, utilisé directement par Écho stellaire (où chaque joueur répond lui-même aux questions sur son secteur caché).
- `shared/net.js` : le multijoueur en ligne commun (salon, présence, vues, actions), avec sauvegarde de la partie en base et reprise par un autre joueur si l'hôte part. Utilisé par Expédition, Néocité, Chaudron, Butin, Couronnes, Sénat, Jade, Delta, Odyssée, Safari, Groupe B, Vapeur, Atout, Mascarade et Azulejo (modèle « hôte »).
- `shared/net-server.js` : la même chose en passant par le serveur de jeu (`server/`), quand `gameServer` est rempli dans `shared/config.js`. Le serveur garde la partie, fait jouer les bots et envoie à chacun sa vue ; s'il ne répond pas, `shared/net.js` revient au mode navigateur.
- `shared/lobby.js` : salons publics et partie rapide (par le serveur de jeu). Remplit les emplacements `data-tablee-public` (bouton « Partie rapide » et liste des parties ouvertes, dans le menu de chaque jeu et sur l'accueil) et `data-tablee-pubflag` (case « Salon public » du chef de salle dans le salon d'attente). Sans serveur de jeu, rien ne s'affiche et les codes de partie marchent comme avant.
- `server/` : le serveur de jeu Node.js (voir [`server/README.md`](server/README.md)).
- `profil/` : la page de profil (parties jouées, victoires par jeu, dernières parties, succès). `profil/?u=Pseudo` montre celui d'un autre joueur.
- `shared/results.js` : qui a gagné une partie finie, quel que soit le jeu (utilisé par le serveur et les pages).
- `shared/achievements.js` : les succès et les chiffres d'un profil, calculés à partir des parties enregistrées. Ajouter un succès = ajouter une ligne à `DEFS`. Ajouter un jeu = l'ajouter à `GAMES`.
- `shared/stats.js` : compte les parties solo finies (fonction `record_solo`) et annonce les succès débloqués. Les parties en ligne sont comptées par le serveur de jeu (`server/stats.js`, clé secrète sur la VM : voir `server/deploy/INSTALL.md`, section 14).
- `shared/audio.js` : moteur de son commun (contexte audio, volume, réverbération, réglages son et musique, ordonnanceur de musique). Chaque jeu garde ses sons et sa musique dans son `sound.js`.
- `shared/vendor/supabase.js` : supabase-js 2.119.1 (licence MIT), utilisé par le hub et les jeux.
- `supabase/schema.sql` : tables et règles de sécurité des comptes (profils, amitiés, invitations) sauvegarde des parties en ligne (`rooms`, fonctions `room_save` / `room_load`) et statistiques des profils (`matches`, fonctions `record_solo` / `record_online`).
- `tools/check-scripts.js` : vérifie la syntaxe de tous les scripts (à lancer en local : `node tools/check-scripts.js`). Les parties simulées de chaque jeu sont dans `<jeu>/test/sim.js`.
- Un dossier par jeu, avec son propre README.

## Mise en place des comptes (une seule fois, dans Supabase)

1. **SQL Editor → New query** : collez tout `supabase/schema.sql`, puis **Run**. Le script peut être relancé sans risque.
2. **Authentication → Sign In / Providers → Email** : laissez l'e-mail activé. « Confirm email » activé est conseillé (le joueur reçoit un lien pour valider son compte).
3. **Authentication → URL Configuration** :
   - **Site URL** : `https://saltmon69.github.io/boardgames/`
   - **Redirect URLs** : ajoutez `https://saltmon69.github.io/boardgames/**` (et `http://localhost:8000/**` pour tester en local).

Ne mettez jamais la clé `secret` / `service_role` dans le dépôt : seule la clé publique va dans `shared/config.js`. Les règles de sécurité (RLS) de `schema.sql` empêchent chaque joueur de lire ou modifier autre chose que ce qui le concerne.

## Fonctionnement

- **Compte** : e-mail + mot de passe (Supabase Auth), puis choix d'un pseudo unique (3 à 20 caractères).
- **Amis** : on ajoute un ami avec son pseudo ; il accepte la demande depuis son hub. Un point vert indique les amis en ligne sur le hub. Seuls vos amis voient que vous êtes en ligne.
- **Dans les jeux** : une fois connecté sur l'accueil, chaque jeu reprend votre pseudo et affiche une pastille avec vos amis en ligne et le jeu auquel ils jouent. Une invitation reçue apparaît en bannière, même en pleine partie.
- **Parties en ligne** : si l'hôte quitte la partie, un autre joueur la reprend au bout d'une dizaine de secondes ; les absents sont remplacés par un bot et reprennent leur place à leur retour.
- **Inviter** : le bouton « Inviter » crée une partie du jeu choisi et envoie le code à l'ami. Il voit l'invitation apparaître sur son hub et la rejoint en un clic. Les jeux restent jouables sans compte, avec un code de partie.

## Hébergement

GitHub Pages : **Settings → Pages → Deploy from a branch**, branche `main`, dossier `/ (root)`. Le site est alors à `https://saltmon69.github.io/boardgames/`.

Pour tester en local : `python3 -m http.server 8000` à la racine, puis ouvrez `http://localhost:8000/`.
