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
db mysql -e "CREATE DATABASE \`${restore_name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
db mysql "$restore_name" < "$backup/pcd_local.sql"

# Comparar exactamente el contenido restaurado con la copia tomada, incluso si
# los usuarios siguen registrando fichas en la base original.
db mysqldump "${options[@]}" "$restore_name" | cmp "$backup/pcd_local.sql" -
(
    cd "$backup"
    sha256sum pcd_local.sql > SHA256SUMS.txt
)
printf 'Restauración comprobada en %s. Copia y huella: %s\n' "$restore_name" "$backup"
