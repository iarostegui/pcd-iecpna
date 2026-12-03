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

# Comparar las filas del volcado sin los encabezados y opciones volátiles de MySQL.
dump_rows() {
    LC_ALL=C awk '/^INSERT INTO /' | LC_ALL=C sort
}

if ! db mysqldump "${options[@]}" "$restore_name" | dump_rows | cmp -s <(dump_rows < "$backup/pcd_local.sql") -; then
    printf '%s\n' 'Las filas restauradas difieren del respaldo.' >&2
    exit 1
fi

schema_signature() {
    db mysql -NB -e "
        SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE,
               COLUMN_DEFAULT, COLLATION_NAME, GENERATION_EXPRESSION
          FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = '$1'
         ORDER BY TABLE_NAME, ORDINAL_POSITION;
        SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE
          FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = '$1'
         ORDER BY TABLE_NAME, CONSTRAINT_NAME;
    "
}

schema_signature pcd_local > "$backup/origen-schema.txt"
schema_signature "$restore_name" > "$backup/restaurado-schema.txt"
if ! cmp -s "$backup/origen-schema.txt" "$backup/restaurado-schema.txt"; then
    printf '%s\n' 'Las columnas o restricciones restauradas difieren del esquema original.' >&2
    exit 1
fi

(
    cd "$backup"
    sha256sum pcd_local.sql > SHA256SUMS.txt
)
printf 'Restauración comprobada en %s. Copia y huella: %s\n' "$restore_name" "$backup"
