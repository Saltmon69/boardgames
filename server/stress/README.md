# Stress tests du serveur de jeu (k6)

But : savoir combien de tables le serveur tient avant de ralentir, et repérer une fuite de mémoire.
Le script `tablee.js` simule des tables complètes : chaque table a plusieurs joueurs avec chacun sa connexion, qui créent un salon, lancent une partie et jouent leurs tours avec un temps de réflexion, jusqu'à la fin. Puis une autre table prend la place.

Pour jouer leurs coups, les joueurs simulés demandent au serveur de jouer à leur place avec l'IA des bots (message `auto`). Ce message n'est accepté que si le serveur est lancé avec `STRESS=1` : **ne laissez jamais ce réglage en temps normal**.

## 1. Installer k6 (une fois, sur votre PC)

```powershell
winget install k6 --source winget
```

Fermez et rouvrez PowerShell, puis `k6 version`.

## 2. Contre un serveur local (à faire en premier)

PowerShell n° 1, le serveur en mode stress :

```powershell
cd server
$env:STRESS = "1"; $env:MAX_PER_IP = "100000"; $env:DATA_DIR = "$env:TEMP\tablee-stress"
npm start
```

PowerShell n° 2, à la racine du dépôt :

```powershell
k6 run -e TABLES=20 server/stress/tablee.js
```

Pendant le test, `http://localhost:8787/health` montre les salons, les joueurs connectés et la mémoire (`rssMB`).
À la fin, fermez le serveur (Ctrl+C) et effacez le dossier `$env:TEMP\tablee-stress`.

## 3. Lire le résultat

k6 affiche un résumé à la fin. Les lignes qui comptent :

| Ligne | Ce que c'est | Bon signe |
| --- | --- | --- |
| `tablee_move_ms` | temps entre un coup joué et la nouvelle vue reçue | p(95) sous 250 ms |
| `tablee_join_ms` | temps pour entrer dans un salon | quelques dizaines de ms |
| `tablee_connect_ok` | connexions réussies | 100 % |
| `tablee_games_finished` | parties jouées jusqu'au bout | augmente avec la durée |
| `tablee_moves` | coups joués | |
| `tablee_errors` | refus, coupures, parties bloquées | 0 |

Les seuils ✓ / ✗ en haut du résumé disent si le test passe. Un ✗ sur `tablee_move_ms` veut dire que le serveur sature à ce niveau de charge.

## 4. Monter en charge petit à petit

Une table = `PLAYERS` connexions (4 par défaut). Essayez dans l'ordre, et notez `tablee_move_ms` p(95) et `rssMB` à chaque palier :

```powershell
k6 run -e TABLES=20  server/stress/tablee.js
k6 run -e TABLES=100 server/stress/tablee.js
k6 run -e TABLES=300 -e HOLD=5m server/stress/tablee.js
k6 run -e TABLES=100 -e GAME=mix server/stress/tablee.js     # tous les jeux mélangés
k6 run -e TABLES=50  -e THINK=200 server/stress/tablee.js    # joueurs très rapides
```

Arrêtez de monter quand p(95) dépasse 250 ms ou que des erreurs apparaissent : le palier d'avant est la capacité du serveur.
Pour chercher une fuite de mémoire : un long palier (`-e TABLES=50 -e HOLD=30m`) ; `rssMB` doit se stabiliser, pas grimper sans arrêt.

## 5. Contre le serveur Oracle

À faire **avant** d'ouvrir le serveur aux joueurs (ou à un moment où personne ne joue).

Sur la VM, activez le mode stress temporairement :

```bash
sudo systemctl edit tablee-server
```

Entre les lignes de commentaires, ajoutez :

```
[Service]
Environment=STRESS=1
Environment=MAX_PER_IP=100000
```

Enregistrez, puis `sudo systemctl restart tablee-server`. Sur votre PC :

```powershell
k6 run -e SERVER=wss://tablee.duckdns.org/ws -e TABLES=50 server/stress/tablee.js
```

Sur la VM, pendant le test : `htop` (processeur et mémoire, `sudo apt install htop` si besoin) et `journalctl -u tablee-server -f`.

**Après le test, retirez le mode stress** :

```bash
sudo systemctl revert tablee-server
sudo systemctl restart tablee-server
journalctl -u tablee-server -n 5     # ne doit plus afficher « MODE STRESS TEST »
```

Remarque : depuis votre PC, c'est aussi votre connexion Internet qui est testée. Si les temps sont bons en local et mauvais sur Oracle, comparez avec un test plus petit pour voir si c'est le réseau ou le serveur.
