#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
umask 077
mkdir -p backups
backup=$(mktemp -d backups/pcd-local-XXXXXXXX)
restore_name="pcd_restore_$(openssl rand -hex 8)"
compose=(docker compose --env-file .env.local)

db() {
    "${compose[@]}" exec -T db sh -ec 'export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"; exec "$@"' sh "$@"
}

options=(--single-transaction --no-tablespaces --set-gtid-purged=OFF --skip-comments --order-by-primary)
db mysqldump "${options[@]}" pcd_local > "$backup/pcd_local.sql"
db mysql -Nse "SELECT CONCAT('CREATE DATABASE ${restore_name} CHARACTER SET ',
    DEFAULT_CHARACTER_SET_NAME, ' COLLATE ', DEFAULT_COLLATION_NAME) FROM information_schema.SCHEMATA
    WHERE SCHEMA_NAME = 'pcd_local'" | db mysql
db mysql "$restore_name" < "$backup/pcd_local.sql"

# Comparar definiciones y filas contra la copia, omitiendo metadatos del cliente.
project_dump() {
    awk '/^CREATE TABLE / { ddl=1 }
         ddl || /^INSERT INTO / { print }
         /^\) ENGINE=/ { ddl=0 }'
}

if ! db mysqldump "${options[@]}" "$restore_name" | project_dump | cmp -s <(project_dump < "$backup/pcd_local.sql") -; then
    printf '%s\n' 'La restauración difiere en las filas o en el esquema.' >&2
    exit 1
fi
(
    cd "$backup"
    sha256sum pcd_local.sql > SHA256SUMS.txt
)
printf 'Restauración comprobada en %s. Copia y huella: %s\n' "$restore_name" "$backup"
