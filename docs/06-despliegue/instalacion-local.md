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

## Verificar respaldo y restauración

Con los contenedores iniciados y solo datos de prueba, ejecuta `bash scripts/local/verificar-respaldo.sh`. Comprueba la restauración comparando el SQL de una base independiente con el respaldo original. El script imprime el nombre de la base restaurada y guarda la copia con su huella SHA-256 en `backups/`. Conserva ambos para inspección. El respaldo contiene hashes de las cuentas sintéticas, por lo que debe mantenerse privado.
