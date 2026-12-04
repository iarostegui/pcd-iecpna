# Instalación local de PCD en Windows con Ubuntu-D

La configuración usa MySQL 8, PHP 8.2 y el frontend React compilado. Windows accede a la aplicación por el puerto local 8080. MySQL se mantiene dentro de la red de Compose y usa un volumen dedicado a PCD. Para las pruebas, usa personas y fichas ficticias.

## Preparación en Windows

1. En PowerShell, ejecuta `wsl --version` y `wsl -l -v`. Comprueba que `Ubuntu-D` figura con versión 2. Ejecuta `Get-Command git,node,npm,code,winget,docker,codex -ErrorAction SilentlyContinue` para identificar los comandos disponibles.
2. Si falta el motor de contenedores, usa el [instalador oficial para Windows](https://docs.docker.com/desktop/setup/install/windows-install/) en modo por usuario y con backend WSL 2. Windows Home admite contenedores Linux, que son los que usa PCD. Abre Docker Desktop y habilita **Settings → Resources → WSL Integration → Ubuntu-D**.
3. Si Docker Desktop no puede operar en ese Windows, el [procedimiento oficial de Docker Engine para Ubuntu](https://docs.docker.com/engine/install/ubuntu/) contempla Ubuntu 26.04. Comprueba primero que la distribución sea Ubuntu 26.04 y que su gestor de servicios esté operativo. Usa un solo motor. Codex CLI es opcional para el desarrollo.

## Arranque en Ubuntu-D

Ejecuta `wsl -d Ubuntu-D` desde PowerShell. Clona en un directorio nuevo dentro del sistema de archivos Linux para conservar cualquier clon existente.

```bash
mkdir -p ~/proyectos
cd ~/proyectos
git clone --branch work/local-validation https://github.com/iarostegui/pcd-iecpna.git pcd-local
cd pcd-local
bash scripts/local/arrancar.sh
```

El script crea `.env.local` con contraseñas sintéticas aleatorias, migra un volumen nuevo, verifica el SHA-256 del insumo UBIGEO e importa el catálogo definitivo. Aprovisiona 180 digitadores y dos cuentas nacionales. Conserva el volumen y las credenciales al repetir la ejecución. El procedimiento parte de una base dedicada y vacía.

En Windows abre [localhost:8080](http://localhost:8080). El chequeo de BD está en [api/v1/ready](http://localhost:8080/api/v1/ready). Si el puerto está ocupado, agrega `PCD_LOCAL_PORT=8082` a `.env.local` y ejecuta el script nuevamente.

Para iniciar sesión como digitador, selecciona Lima, ingresa `LIM-S001-DIG-01` y usa la clave de `PCD_UAT_DIGITADOR_PASSWORD` de tu archivo local. El contexto debe quedar asignado a LURIN. Las cuentas `ADMIN-NAC` y `REPORTES-NAC` usan sus respectivas claves del mismo archivo. Conserva ese archivo junto al volumen.

Para parar la aplicación conservando la base de datos, ejecuta desde el repositorio:

```bash
docker compose --env-file .env.local stop
```

Si MySQL falla al inicializarse, revisa `docker compose --env-file .env.local logs db`. Para repetir una instalación limpia preservando el volumen anterior, usa un nombre de proyecto dedicado distinto con `COMPOSE_PROJECT_NAME` y un puerto local libre.

## Actualizar una instalación existente a la migración 003

Desde el clon local actualizado y con MySQL operativo, aplica primero la migración 003. Después reconstruye la aplicación. El volumen y las credenciales se conservan.

```bash
docker compose --env-file .env.local exec -T db sh -ec \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysql --show-warnings -u "$MYSQL_USER" "$MYSQL_DATABASE"' \
  < database/migrations/003_ficha_sesion_origen.sql &&
docker compose --env-file .env.local up -d --build --no-deps --wait app
```

Para verificar una ficha sintética desde DBeaver con acceso autorizado a la base, reemplaza el 76 por el número digital mostrado al guardar.

```sql
SELECT f.id AS numero_digital, u.codigo AS digitador, f.created_at,
       f.sesion_origen_id, INET6_NTOA(s.ip_login) AS ip_ingreso,
       s.geo_estado
FROM ficha f
JOIN usuario u ON u.id = f.created_by
LEFT JOIN sesion s ON s.id = f.sesion_origen_id
WHERE f.id = 76;
```

Las fichas anteriores a la migración tienen `sesion_origen_id` nulo. La IP corresponde al ingreso. El estado de ubicación depende de si estuvo disponible y se autorizó en la sesión.

## Verificar respaldo y restauración

Con los contenedores iniciados y solo datos de prueba, ejecuta `bash scripts/local/verificar-respaldo.sh`. Comprueba la restauración comparando el SQL de una base independiente con el respaldo original. El script imprime el nombre de la base restaurada y guarda la copia con su huella SHA-256 en `backups/`. Conserva ambos para inspección. El respaldo contiene hashes de las cuentas sintéticas, por lo que debe mantenerse privado.

## Activar la consulta operativa de fichas

Aplica [la migración 004](../../database/migrations/004_ficha_operativa.sql) después de la 003 y antes de reconstruir la aplicación. La migración añade dos columnas opcionales para registrar la anulación y almacenar los datos particulares de cada ficha. Las fichas anteriores siguen activas y muestran los datos consolidados que existen para ellas.

```bash
docker compose --env-file .env.local exec -T db sh -ec \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysql --show-warnings -u "$MYSQL_USER" "$MYSQL_DATABASE"' \
  < database/migrations/004_ficha_operativa.sql
```

Reconstruye el servicio `app` con la misma configuración de red usada en tu instalación. Si tienes acceso temporal por Wi‑Fi, conserva el archivo o bloque adicional de puertos al ejecutar `docker compose up`.


## Actualizar ubicación y dirección de las sedes

En una base local existente con el catálogo CR-001, aplica la ampliación y la carga en este orden. Ejecuta el cliente sin `--force` para que se detenga si los códigos o los nombres de sede no coinciden.

```bash
docker compose --env-file .env.local exec -T db sh -ec \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' \
  < database/migrations/005_sede_datos_catalogo.sql &&
docker compose --env-file .env.local exec -T db sh -ec \
  'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" "$MYSQL_DATABASE"' \
  < database/seeds/004_cr001_datos_sede.sql
```
