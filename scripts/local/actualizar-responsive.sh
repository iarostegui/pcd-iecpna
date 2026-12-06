#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
git diff --quiet && git diff --cached --quiet || {
    echo 'El árbol de trabajo tiene cambios. Usa un checkout de desarrollo limpio.' >&2
    exit 1
}

export COMPOSE_PROJECT_NAME=pcd-iecpna-responsive
export PCD_LOCAL_PORT=8082
if [[ ! -f .env.local ]]; then
    echo 'Falta .env.local del entorno de desarrollo existente.' >&2
    exit 1
fi

compose=(docker compose --project-name "$COMPOSE_PROJECT_NAME" --env-file .env.local)
if [[ -z $("${compose[@]}" ps -aq db) ]]; then
    echo 'No se encontró el contenedor de BD existente del proyecto de desarrollo.' >&2
    exit 1
fi
"${compose[@]}" start --wait db
"${compose[@]}" build app
"${compose[@]}" up -d --wait --no-deps app
curl -fsS http://127.0.0.1:8082/api/v1/ready
