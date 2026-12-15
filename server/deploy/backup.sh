#!/usr/bin/env bash
# Copie des sauvegardes de salons dans /var/backups/tablee (une archive par jour, 14 jours gardés).
# À lancer chaque nuit par cron : voir server/deploy/INSTALL.md, étape 10.
set -euo pipefail
mkdir -p /var/backups/tablee
tar -czf "/var/backups/tablee/salons-$(date +%F).tar.gz" -C /var/lib tablee
find /var/backups/tablee -name 'salons-*.tar.gz' -mtime +14 -delete
