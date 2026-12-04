#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
docker compose version >/dev/null
docker info >/dev/null

if [[ ! -e .env.local ]]; then
    (
        umask 077
        set -o noclobber
        for key in PCD_LOCAL_DB_PASSWORD PCD_LOCAL_ROOT_PASSWORD PCD_UAT_DIGITADOR_PASSWORD PCD_ADMIN_PASSWORD PCD_REPORTES_PASSWORD; do
            printf '%s=%s\n' "$key" "$(openssl rand -hex 16)"
        done > .env.local
    )
fi

compose=(docker compose --env-file .env.local)
"${compose[@]}" up -d --wait db
"${compose[@]}" exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --show-warnings -u "$MYSQL_USER" "$MYSQL_DATABASE"' < database/migrations/003_ficha_sesion_origen.sql
"${compose[@]}" exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --show-warnings -u "$MYSQL_USER" "$MYSQL_DATABASE"' < database/migrations/004_ficha_operativa.sql
"${compose[@]}" exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --show-warnings -u "$MYSQL_USER" "$MYSQL_DATABASE"' < database/migrations/005_sede_datos_catalogo.sql
"${compose[@]}" build app
"${compose[@]}" run --rm --no-deps app sh -ec '
    archivo=$(mktemp)
    trap '\''rm -f "$archivo"'\'' EXIT
    cat database/referencias/ubigeo-20261104/parte-*.b64 | base64 -d | xz -dc > "$archivo"
    php scripts/i02/importar-ubigeo.php --file="$archivo" \
      --sha256=8a3abc99898d2927d926536e4f31120b324e08e571111414846c6d2508cb650b \
      --fuente-tipo=usuario --referencia=H-UBIGEO-2026-11-04 --apply
'
"${compose[@]}" exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --show-warnings -u "$MYSQL_USER" "$MYSQL_DATABASE"' \
    < database/seeds/003_cr001_organizacion.sql
"${compose[@]}" exec -T db sh -ec 'MYSQL_PWD="$MYSQL_PASSWORD" mysql --show-warnings -u "$MYSQL_USER" "$MYSQL_DATABASE"' \
    < database/seeds/004_cr001_datos_sede.sql
"${compose[@]}" run --rm --no-deps app php scripts/bootstrap-provision.php --mode=cr001-uat
"${compose[@]}" up -d --wait app
"${compose[@]}" port app 8080
