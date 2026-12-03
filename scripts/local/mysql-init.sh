#!/usr/bin/env bash
# MySQL carga estos archivos una vez, al inicializar el volumen dedicado.
(
    set -euo pipefail
    docker_process_sql --database="$MYSQL_DATABASE" < /pcd-database/migrations/001_initial.sql
    docker_process_sql --database="$MYSQL_DATABASE" < /pcd-database/migrations/002_cr001_expand.sql
    sed -n '/^INSERT IGNORE INTO catalogo /,$p' /pcd-database/seeds/002_catalogos_calidad.sql |
        docker_process_sql --database="$MYSQL_DATABASE"
)
