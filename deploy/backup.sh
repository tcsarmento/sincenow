#!/usr/bin/env bash
# Backup diário do PostgreSQL: dump -> gzip -> AES-256 com a frase do .env. Retenção de 30 dias (RN027).
# Agende no cron do servidor, por exemplo:  15 3 * * *  /caminho/deploy/backup.sh
# Copie a pasta backups/ para fora do servidor (ex.: rclone para um bucket) — backup só no mesmo disco não é backup.
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a

mkdir -p backups
umask 077
out="backups/contador-$(date -u +%Y%m%dT%H%M%SZ).sql.gz.enc"

docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner \
  | gzip \
  | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASSPHRASE -out "$out"

find backups -name 'contador-*.sql.gz.enc' -mtime +30 -delete
echo "backup criado: $out"
