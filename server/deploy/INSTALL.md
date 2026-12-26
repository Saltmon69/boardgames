# Installer le serveur de jeu sur Oracle Cloud (Always Free)

Ce guide part de zéro : pas de compte Oracle, pas de serveur. Comptez une à deux heures la première fois.
Chaque étape finit par une vérification : ne passez à la suivante que si elle est bonne.

```
navigateur du joueur ──wss://tablee.duckdns.org/ws──▶ Caddy (ports 80/443, HTTPS) ──▶ serveur de jeu (127.0.0.1:8787)
                                                         sur la VM Oracle                  service systemd « tablee-server »
```

- **Caddy** reçoit les connexions d'Internet, gère le certificat HTTPS tout seul, et les passe au serveur de jeu.
- **Le serveur de jeu** n'écoute que sur la VM elle-même : il n'est jamais exposé directement.
- **DuckDNS** donne un nom (`tablee.duckdns.org`) à l'adresse IP de la VM. Remplacez partout `tablee` par le sous-domaine que vous aurez choisi.

Avant Oracle, vous pouvez tout faire sur votre PC maison s'il est sous Linux (Ubuntu ou Debian) : voir « Variante : le PC maison » à la fin.

---

## 1. Le compte Oracle Cloud

1. Créez un compte sur [oracle.com/cloud/free](https://www.oracle.com/cloud/free/). Une carte bancaire est demandée pour vérifier l'identité ; rien n'est prélevé.
2. **Région d'origine** : choisissez la plus proche (Paris ou Marseille). Elle ne pourra plus changer, et les VM gratuites ne vivent que dans celle-ci.
3. Conseillé, une fois le compte actif : **passer en « Pay As You Go »** (menu ☰ → Billing & Cost Management → Upgrade and Manage Payment).
   - Ce qui reste dans les limites Always Free reste gratuit.
   - Sans ça, Oracle peut **récupérer une VM gratuite** qui reste 7 jours sous 20 % d'utilisation (processeur, réseau et mémoire). Un serveur de jeu calme est dans ce cas.
   - Le passage en Pay As You Go aide aussi quand Oracle répond « Out of capacity » à la création de la VM.
   - Par sécurité, créez un budget avec alerte : Billing & Cost Management → Budgets → Create Budget, montant 1 €, alerte à 100 %. Vous serez prévenu par e-mail si quelque chose devient payant.

Limites gratuites en décembre 2026 : processeurs ARM Ampere A1 pour **2 cœurs (OCPU) et 12 Go de mémoire** au total, 200 Go de disque, 10 To de trafic sortant par mois. Le serveur de Tablée en utilise une toute petite partie.

✅ Vérification : vous êtes connecté à la console Oracle et voyez votre région en haut à droite.

## 2. Une clé SSH sur votre PC

Elle sert à vous connecter à la VM sans mot de passe. Dans PowerShell :

```powershell
ssh-keygen -t ed25519 -f $HOME\.ssh\oracle-tablee
```

Appuyez sur Entrée aux questions (ou mettez une phrase de passe). Deux fichiers sont créés : `oracle-tablee` (la clé privée, **à ne jamais partager**) et `oracle-tablee.pub` (la clé publique, à donner à Oracle).

```powershell
Get-Content $HOME\.ssh\oracle-tablee.pub
```

✅ Vérification : une ligne qui commence par `ssh-ed25519`.

## 3. Créer la VM

Console Oracle → ☰ → Compute → Instances → **Create instance**.

1. **Name** : `tablee`.
2. **Image and shape** → Edit :
   - Image : **Canonical Ubuntu 24.04** (la version « aarch64 » s'affiche une fois la forme ARM choisie).
   - Shape : **Ampere** → `VM.Standard.A1.Flex`, **2 OCPU, 12 Go** (ou 1 OCPU, 6 Go pour garder de la place pour une 2e VM).
3. **Networking** : laissez « Create new virtual cloud network » et « Create new public subnet », et cochez **Assign a public IPv4 address**.
4. **Add SSH keys** → Paste public keys : collez la ligne de l'étape 2.
5. **Boot volume** : la taille par défaut (environ 47 à 50 Go) suffit.
6. **Create**.

Si Oracle répond **« Out of capacity »** : réessayez plus tard ou dans un autre « Availability domain » (même page, en haut). C'est fréquent sur les VM ARM gratuites, et plus rare en Pay As You Go.

Quand l'instance est **Running**, notez sa **Public IP address** (page de l'instance).

✅ Vérification : dans PowerShell (remplacez l'adresse) :

```powershell
ssh -i $HOME\.ssh\oracle-tablee ubuntu@123.45.67.89
```

Répondez `yes` à la première question. Vous êtes sur la VM quand l'invite devient `ubuntu@tablee:~$`. Toutes les commandes suivantes se tapent **sur la VM**.

## 4. Mettre le système à jour

```bash
sudo apt update && sudo apt full-upgrade -y
sudo timedatectl set-timezone Europe/Paris
sudo reboot
```

Reconnectez-vous en SSH au bout d'une minute. Les mises à jour de sécurité s'installent ensuite toutes seules (Ubuntu active `unattended-upgrades` par défaut) ; vérifiez-le :

```bash
systemctl is-enabled unattended-upgrades
```

✅ Vérification : `enabled`.

## 5. Ouvrir les ports 80 et 443

Il y a **deux pare-feu**, et il faut ouvrir les deux.

**a. Celui d'Oracle (la « Security List »)** : page de l'instance → Primary VNIC → cliquez le **Subnet** → Security → la Security List par défaut → **Add Ingress Rules**, deux fois :

| Source CIDR | IP Protocol | Destination Port Range | Description |
| --- | --- | --- | --- |
| `0.0.0.0/0` | TCP | `80` | HTTP (certificat Let's Encrypt) |
| `0.0.0.0/0` | TCP | `443` | HTTPS / WebSocket des jeux |

Ne créez **pas** de règle pour le port 8787 : le serveur de jeu ne doit être joignable que par Caddy.

**b. Celui de la VM (iptables)** : les images Ubuntu d'Oracle bloquent tout sauf SSH. Sur la VM :

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

La dernière commande garde ces règles après un redémarrage (dans `/etc/iptables/rules.v4`). N'utilisez pas `ufw` en plus : il entre en conflit avec ces règles.

✅ Vérification : `sudo iptables -L INPUT -n --line-numbers` montre les lignes `dpt:80` et `dpt:443` en `ACCEPT`, **au-dessus** de la ligne `REJECT`.

## 6. Le nom DuckDNS

1. Allez sur [duckdns.org](https://www.duckdns.org/), connectez-vous (GitHub ou Google).
2. Choisissez un sous-domaine (par exemple `tablee`), **add domain**.
3. Dans **current ip**, mettez l'adresse publique de la VM, **update ip**.

L'adresse publique d'une VM Oracle ne change pas tant que la VM existe : pas besoin de script de mise à jour.

✅ Vérification : dans PowerShell, `Resolve-DnsName tablee.duckdns.org` renvoie l'adresse de la VM (attendez une minute si ce n'est pas encore le cas).

## 7. Node.js et le code du serveur

Node.js 24 (version LTS) depuis le dépôt officiel NodeSource :

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs git
node -v
```

Un utilisateur système dédié, sans mot de passe ni connexion possible, qui fera tourner le serveur :

```bash
sudo useradd --system --create-home --home-dir /opt/tablee --shell /usr/sbin/nologin tablee
sudo -u tablee git clone https://github.com/Saltmon69/boardgames.git /opt/tablee/boardgames
sudo -u tablee npm --prefix /opt/tablee/boardgames/server ci --omit=dev
```

✅ Vérification : `node -v` affiche `v24…`, et `ls /opt/tablee/boardgames/server/node_modules` liste `ws` et `jose`.

## 8. Le service systemd

Il démarre le serveur avec la VM, le relance s'il plante, et l'enferme dans son dossier.

```bash
sudo cp /opt/tablee/boardgames/server/deploy/tablee-server.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now tablee-server
```

✅ Vérification :

```bash
systemctl status tablee-server        # « active (running) »
curl http://127.0.0.1:8787/health     # {"ok":true,…}
journalctl -u tablee-server -f        # le journal en direct (Ctrl+C pour sortir)
```

## 9. Caddy et le HTTPS

Installation depuis le dépôt officiel de Caddy (commandes de [caddyserver.com/docs/install](https://caddyserver.com/docs/install), à reprendre de là si elles ont changé) :

```bash
sudo apt install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

Puis la configuration :

```bash
sudo cp /opt/tablee/boardgames/server/deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile      # remplacez tablee.duckdns.org par votre sous-domaine (Ctrl+O, Entrée, Ctrl+X)
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy demande alors le certificat à Let's Encrypt (quelques secondes). Si ça échoue, c'est presque toujours le port 80 ou 443 encore fermé (étape 5) ou le nom DuckDNS qui ne pointe pas sur la VM (étape 6) : `journalctl -u caddy -f` dit lequel.

✅ Vérification, depuis votre PC (PowerShell) :

```powershell
curl.exe https://tablee.duckdns.org/health
```

Réponse attendue : `{"ok":true,…}` avec un cadenas valide (aucune erreur de certificat).

## 10. Sauvegardes et surveillance

**Sauvegarde quotidienne** des salons (archive gardée 14 jours dans `/var/backups/tablee`) :

```bash
echo '30 4 * * * root /opt/tablee/boardgames/server/deploy/backup.sh' | sudo tee /etc/cron.d/tablee-backup
```

**Surveillance** (facultatif) : un service gratuit comme UptimeRobot peut appeler `https://tablee.duckdns.org/health` toutes les 5 minutes et vous écrire si le serveur ne répond plus.

**Ce que dit `/health`** : `rooms` (salons ouverts), `games` (parties en cours), `players` (joueurs connectés), `rssMB` (mémoire utilisée), `refused` (connexions refusées : site non autorisé, trop de connexions par adresse…).

## 11. Brancher les jeux sur le serveur

1. **Essai sans toucher au site** : sur `https://saltmon69.github.io/boardgames/senat/`, ouvrez la console (F12) et tapez
   `localStorage.setItem('tablee.gameServer', 'wss://tablee.duckdns.org/ws')`, rechargez, créez une partie en ligne.
   Dans `journalctl -u tablee-server -f`, vous voyez `[salon] senat-XXXX créé` puis `[partie] … lancée`.
2. **Pour tout le monde** : mettez `gameServer: "wss://tablee.duckdns.org/ws"` dans `shared/config.js` (une PR suffit).
   Si un jour le serveur est éteint, les jeux reviennent tout seuls au mode navigateur.

## 12. Mettre à jour le serveur

Après la fusion d'une PR qui touche `server/` ou un `engine.js` :

```bash
sudo /opt/tablee/boardgames/server/deploy/update.sh
```

Le script récupère `main`, réinstalle les dépendances, met à jour le service si besoin et redémarre. Les parties en cours sont sauvegardées à l'arrêt et reprennent au redémarrage ; les joueurs se reconnectent tout seuls en quelques secondes.

⚠️ Le site (GitHub Pages) et le serveur doivent avoir la même version des règles : mettez le serveur à jour juste après chaque fusion qui change un `engine.js`.

## 13. Sécurité : les bons réflexes

- Connexion SSH par clé seulement (c'est le réglage par défaut d'Oracle) ; ne donnez jamais la clé privée.
- Seuls les ports 22, 80 et 443 sont ouverts. Le port 8787 reste fermé.
- Aucun secret dans le dépôt. La seule clé secrète du serveur (statistiques, section 14) est dans `/etc/tablee/secrets.env`, lisible par root seulement.
- Si un jour les jetons Supabase sont encore signés avec l'ancien secret partagé (HS256), le journal affiche « jeton refusé » et les joueurs passent en invités. Dans ce cas seulement : `sudo systemctl edit tablee-server`, ajoutez `[Service]` puis `Environment=SUPABASE_JWT_SECRET=…` (le secret JWT du tableau de bord Supabase), et redémarrez.

## 14. Statistiques des profils (parties en ligne)

Le serveur enregistre le résultat des parties en ligne dans les profils des joueurs (parties jouées, victoires, succès). Il écrit dans Supabase avec la **clé secrète** du projet : c'est la seule clé qui ne doit jamais quitter la VM (ni dans le dépôt, ni dans un message, ni dans une capture d'écran).

1. Sur Supabase : **Project Settings → API Keys**. Dans « Secret keys », créez une clé nommée `tablee-server` (ou prenez l'ancienne clé `service_role` si votre projet n'a que celle-là) et copiez-la.
2. Sur la VM :

```bash
sudo mkdir -p /etc/tablee
sudo nano /etc/tablee/secrets.env
```

Écrivez une seule ligne (collez votre clé à la place de `…`), enregistrez (Ctrl+O, Entrée, Ctrl+X) :

```
SUPABASE_SECRET_KEY=…
```

3. Protégez le fichier et redémarrez :

```bash
sudo chmod 600 /etc/tablee/secrets.env
sudo chown root:root /etc/tablee/secrets.env
sudo systemctl restart tablee-server
journalctl -u tablee-server -n 20
```

Le journal ne doit plus afficher « SUPABASE_SECRET_KEY absente ». À la fin de chaque partie en ligne avec au moins un joueur connecté à son compte, il affiche `[stats] … résultat(s) enregistré(s)`. Si vous y lisez « enregistrement impossible : HTTP 401 », la clé est fausse ; « HTTP 404 », le `schema.sql` n'a pas été relancé.

Clé compromise ? Supprimez-la sur Supabase (API Keys), créez-en une autre, remplacez-la dans le fichier et redémarrez.

## 15. Durée de conservation des journaux

La page Confidentialité du site annonce que les journaux (adresses IP, pseudos) sont gardés **12 mois au plus**. Sans réglage, ils ne sont limités que par leur taille. À faire une fois sur la VM :

```bash
# Journal du système : fichiers d'un mois, effacés après 11 mois (donc 12 mois au plus)
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nMaxRetentionSec=11month\nMaxFileSec=1month\n' | sudo tee /etc/systemd/journald.conf.d/tablee.conf
sudo systemctl restart systemd-journald

# Caddy : le journal des accès passe dans le journal du système
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.avant
sudo cp /opt/tablee/boardgames/server/deploy/Caddyfile /etc/caddy/Caddyfile   # remettez votre sous-domaine s'il est différent
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Ouvrez le site, lancez une partie en ligne, puis vérifiez que des accès apparaissent avec `sudo journalctl -u caddy -n 5`. Si c'est bon, supprimez les anciens fichiers : `sudo sh -c 'rm -f /var/log/caddy/tablee*.log*'`.

## Dépannage

| Symptôme | Cause probable | À regarder |
| --- | --- | --- |
| `curl …/health` sur la VM ne répond pas | service arrêté ou planté | `systemctl status tablee-server`, `journalctl -u tablee-server -n 50` |
| Erreur 502 sur `https://…/health` | Caddy marche mais le serveur de jeu non | idem |
| Pas de certificat / délai dépassé | port 80 ou 443 fermé, ou nom DuckDNS faux | étapes 5 et 6, `journalctl -u caddy -n 50` |
| Les jeux restent en mode navigateur | adresse `gameServer` absente ou fausse, ou serveur injoignable | console du navigateur : « serveur de jeu indisponible » |
| `refused` augmente dans `/health` | site non autorisé ou trop de connexions depuis une même adresse | variables `ORIGINS` et `MAX_PER_IP` dans le service |
| VM arrêtée par Oracle | VM gratuite jugée inutilisée | étape 1, passage en Pay As You Go |

## Variante : le PC maison (Ubuntu ou Debian)

Mêmes étapes 4 et 6 à 12, avec ces différences :

- **Étape 5** : pas de Security List ni de règles iptables Oracle. Il faut à la place **rediriger les ports 80 et 443** de votre box vers l'adresse locale du PC (menu « NAT / redirection de ports » de la box), et ouvrir ces ports si le PC a un pare-feu (`sudo ufw allow 80,443/tcp` si vous utilisez ufw).
- **Étape 6** : l'adresse de votre box change de temps en temps. Ajoutez la mise à jour automatique de DuckDNS (le jeton est en haut de la page duckdns.org) :
  ```bash
  echo '*/5 * * * * root curl -fsS "https://www.duckdns.org/update?domains=tablee&token=VOTRE_JETON&ip=" >/dev/null' | sudo tee /etc/cron.d/duckdns
  sudo chmod 600 /etc/cron.d/duckdns
  ```
- Certaines box ou opérateurs bloquent le port 80 entrant : dans ce cas le certificat ne peut pas être obtenu ainsi, et Oracle est plus simple.
