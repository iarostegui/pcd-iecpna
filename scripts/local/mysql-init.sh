#!/usr/bin/env bash
# El usuario del esquema ya existe cuando MySQL procesa este archivo.
(
    set -euo pipefail
    export MYSQL_PWD="$MYSQL_PASSWORD"
    mysql_pcd=(mysql --protocol=socket --user="$MYSQL_USER" --database="$MYSQL_DATABASE")
    "${mysql_pcd[@]}" < /pcd-database/migrations/001_initial.sql
    "${mysql_pcd[@]}" < /pcd-database/migrations/002_cr001_expand.sql
    sed -n '/^INSERT IGNORE INTO catalogo /,$p' /pcd-database/seeds/002_catalogos_calidad.sql |
        "${mysql_pcd[@]}"
)
