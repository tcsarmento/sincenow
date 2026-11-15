#!/usr/bin/env bash
# Teste de restauração (TST-035): restaura um backup num banco TEMPORÁRIO e confere os dados.
# Nunca toca no banco de produção. Rode todo mês com o backup mais recente.
# Uso: ./restore-test.sh backups/contador-AAAAMMDDTHHMMSSZ.sql.gz.enc
set -euo pipefail
cd "$(dirname "$0")"
set -a; . ./.env; set +a

file="${1:?informe o arquivo de backup}"
scratch="contador_restore_test"

docker compose exec -T db psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE IF EXISTS $scratch" -c "CREATE DATABASE $scratch"

openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE -in "$file" \
  | gunzip \
  | docker compose exec -T db psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$scratch"

echo "--- linhas restauradas ---"
docker compose exec -T db psql -U "$POSTGRES_USER" -d "$scratch" -At -c \
  "SELECT 'users', count(*) FROM users UNION ALL SELECT 'counters', count(*) FROM counters UNION ALL SELECT 'counter_events', count(*) FROM counter_events UNION ALL SELECT 'migrations', count(*) FROM flyway_schema_history"

docker compose exec -T db psql -U "$POSTGRES_USER" -d postgres -c "DROP DATABASE $scratch"
echo "restauração verificada"
