# Serveur de jeu Tablée

Un petit programme Node.js qui fait tourner les parties en ligne à la place du navigateur de l'hôte.

- Il charge les règles de chaque jeu (`<jeu>/engine.js`, les mêmes fichiers que dans le navigateur).
- Il garde l'état complet de chaque partie, fait jouer les bots et envoie à chaque joueur **sa** vue : personne ne voit plus la main des autres, même avec les outils du navigateur.
- Les joueurs se connectent en WebSocket sur `/ws`. Une page de santé répond sur `/health`.
- Les parties sont sauvegardées sur le disque (`data/`) : après un redémarrage du serveur, elles reprennent et les joueurs se reconnectent tout seuls.
- Les comptes, les amis et la présence restent sur Supabase. Le serveur vérifie le jeton de connexion Supabase du joueur (sa place est alors liée à son compte) ; sans compte, on joue en invité comme avant.
- Jeux pris en charge : Expédition, Néocité, Chaudron, Butin, Couronnes, Sénat, Jade. Écho stellaire garde son propre mode.

Tant que `gameServer` est vide dans `shared/config.js`, rien ne change pour les joueurs. Si le serveur ne répond pas, les jeux reviennent tout seuls au mode navigateur.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `index.js` | serveur HTTP + WebSocket, limites (débit, connexions par adresse IP), page `/health`, arrêt propre |
| `rooms.js` | un salon : joueurs, chef de salle, partie, bots, vues par joueur |
| `games.js` | ce que le serveur doit savoir de chaque jeu (noms des bots, réglages, quand faire jouer un bot) |
| `auth.js` | vérification du jeton Supabase (clés publiques JWKS du projet) |
| `store.js` | sauvegarde des salons sur le disque |
| `test/smoke.js` | essai rapide de tous les jeux contre un serveur local |
| `deploy/` | installation sur Oracle Cloud : guide pas à pas [`deploy/INSTALL.md`](deploy/INSTALL.md), `Caddyfile`, service systemd, scripts de mise à jour et de sauvegarde |
| `stress/` | stress tests k6 : [`stress/README.md`](stress/README.md) |

Côté navigateur, c'est `shared/net-server.js` qui parle au serveur (et `shared/net.js` qui choisit entre serveur et mode navigateur).

## Essayer sur votre PC (Windows, PowerShell)

Il faut Node.js 20 ou plus récent (`node -v`).

```powershell
cd server
npm install
npm run smoke
```

`npm run smoke` lance un serveur local avec des bots accélérés et joue une partie de chaque jeu. Chaque ligne doit commencer par ✓, et la dernière dire « Tout est bon. ».

Ensuite, pour jouer pour de vrai contre le serveur local :

1. Dans un premier PowerShell : `cd server` puis `npm start` (le serveur écoute sur `localhost:8787`).
2. Dans un second PowerShell, à la racine du dépôt : `python -m http.server 8000` (ou, sans Python : `npx http-server -p 8000`).
3. Ouvrez `http://localhost:8000/senat/` (ou un autre jeu), puis la console du navigateur (F12) et tapez :
   `localStorage.setItem('tablee.gameServer', 'ws://localhost:8787/ws')`, puis rechargez la page.
4. Faites pareil dans une fenêtre de navigation privée (elle a son propre stockage), pour avoir un second joueur.
5. Créez une partie en ligne dans la première fenêtre, rejoignez-la avec le code dans la seconde.

Vous verrez chaque salon et chaque partie dans le premier PowerShell, et l'état du serveur sur `http://localhost:8787/health`.
Pour revenir au mode navigateur : `localStorage.removeItem('tablee.gameServer')` (ou la valeur `off` pour le forcer).

## Réglages

Tout se règle par variables d'environnement (voir le haut de `index.js`) : `PORT`, `HOST`, `DATA_DIR`, `ORIGINS`, `TRUST_PROXY`, `MAX_ROOMS`, `MAX_PER_IP`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`.
`BOT_SPEED`, `AUTOBOT_MS` et `STRESS` ne servent qu'aux essais (bots accélérés, remplacement rapide des absents, stress tests).

## Ajouter un jeu

1. Le jeu doit avoir un `engine.js` utilisable par Node (`module.exports`), avec `newGame`, `apply`, `view` et `botAction`.
2. Ajoutez une entrée dans `games.js` en recopiant ce que fait `scheduleBot()` dans la page du jeu.
3. Dans la page du jeu, incluez `../shared/net-server.js` avant `../shared/net.js`, et utilisez `NET.host || NET.lead` là où le salon d'attente teste `NET.host`.
4. Pour les salons publics et la partie rapide : incluez `../shared/lobby.js` après `../shared/net.js`, ajoutez `<div data-tablee-public="mon-jeu"></div>` dans le menu « Entre amis » et `<div data-tablee-pubflag></div>` dans le salon d'attente du chef de salle, puis ajoutez le jeu à la liste `NAMES` de `shared/lobby.js`.
5. Pour le chat : incluez `../shared/chat.js` (voir « Chat du salon »).

## Salons publics et partie rapide

Un salon est privé par défaut (on y entre avec le code). Le chef de salle peut cocher « Salon public » dans le salon d'attente ; la « Partie rapide » ouvre directement un salon public.
Un salon public figure dans la liste « Parties ouvertes » (menu du jeu et accueil) tant que la partie n'a pas commencé, que son chef de salle est connecté et qu'il reste une place pour un humain. Il y revient quand le chef de salle retourne au salon après une partie.

Messages WebSocket (sans être dans un salon, sur la même adresse `/ws`) :
- `{ t:'rooms', game }` → `{ t:'rooms', game, rooms:[{ game, code, nick, n, max, bots }] }` (game vide : tous les jeux) ;
- `{ t:'quick', game }` → `{ t:'quick', game, code, create }` : le salon public le plus rempli (create:false), ou un code libre à créer en public (create:true).
Rien à changer dans Caddy : tout passe par `/ws`.

## Chat du salon

Une bulle 💬 (en bas à droite) ouvre la discussion du salon, dans le salon d'attente comme pendant la partie : messages libres (200 caractères au plus), messages rapides et émojis. Toucher le nom d'un joueur masque ses messages ; la cloche coupe les aperçus.
Tout le code est dans `shared/chat.js`, branché par `shared/net.js` : pour un nouveau jeu, il suffit d'inclure `../shared/chat.js` avec les autres modules.

Messages WebSocket (dans un salon) :
- `{ t:'chat', text }` → à tous les joueurs connectés du salon : `{ t:'chat', id, pid, nick, text, at }` ;
- à l'arrivée (et à chaque reconnexion) : `{ t:'chat-log', list }`, les 40 derniers messages ;
- trop de messages (plus de 5 en 10 s, ou le même deux fois de suite) : `{ t:'chat-slow' }`, message ignoré.
Le serveur retire les caractères de contrôle et d'inversion du sens d'écriture et coupe à 200 caractères. Les messages restent en mémoire seulement (rien sur le disque) : ils disparaissent quand le serveur redémarre ou que le salon ferme.
Sans serveur de jeu (mode navigateur), les messages passent par le canal Supabase du salon, en clair, et seuls les joueurs connectés à ce moment les reçoivent.
