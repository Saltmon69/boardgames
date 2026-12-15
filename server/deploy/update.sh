#!/usr/bin/env bash
# Met à jour le serveur de jeu avec la dernière version de main, puis le redémarre.
# Les parties en cours sont sauvegardées à l'arrêt et reprennent au redémarrage.
#   sudo /opt/tablee/boardgames/server/deploy/update.sh
set -euo pipefail
DIR=/opt/tablee/boardgames

echo "== Récupération de la dernière version"
sudo -u tablee git -C "$DIR" pull --ff-only

echo "== Dépendances"
sudo -u tablee npm --prefix "$DIR/server" ci --omit=dev --no-audit --no-fund

echo "== Fichier de service"
if ! cmp -s "$DIR/server/deploy/tablee-server.service" /etc/systemd/system/tablee-server.service; then
  cp "$DIR/server/deploy/tablee-server.service" /etc/systemd/system/tablee-server.service
  systemctl daemon-reload
  echo "   (fichier de service mis à jour)"
fi

echo "== Redémarrage"
systemctl restart tablee-server
sleep 2
systemctl --no-pager --lines=5 status tablee-server || true
echo
curl -fsS http://127.0.0.1:8787/health && echo && echo "== Serveur à jour et en marche."
