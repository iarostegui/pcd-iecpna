# scripts — Validadores y aprovisionamiento

[↑ Índice principal](../README.md)

## Validación documental
Desde la raíz del repositorio, con dependencias reproducibles:

```bash
npm ci
node scripts/validar-sdd-i00.cjs
node scripts/validar-prototipo-v2.3.cjs
```

`validar-prototipo-v2.3.cjs` no requiere paquetes; `validar-sdd-i00.cjs` usa `js-yaml` como parser formal y el `package-lock.json` fija la versión. Comprueban **sintaxis/estructura**, no MySQL ni E2E.

## Verificación técnica I00 — `scripts/i00/verificar.php`
Con una BD MySQL 8 de pruebas ya migrada (001 + 002) y aprovisionada:
```bash
PCD_DB_HOST=127.0.0.1 PCD_DB_NAME=pcd_test PCD_DB_USER=root PCD_DB_PASSWORD=... \
  php scripts/i00/verificar.php --json=.tmp/i00-evidencia.json
```
Comprueba 32 controles: entorno, 11 tablas/146 columnas/23 FK, UNIQUE/CHECK, columna generada, idempotencia, utf8mb4, timestamps, seed, enforcement FK/CHECK/UNIQUE, Argon2id, secretos y sesión. Las pruebas negativas usan transacción + rollback; no modifica el esquema. Estados: PASS/FAIL/BLOCKED/NOT_IMPLEMENTED.

El prototipo [V2.2](../prototypes/PCD_v2.2.html) se preserva y [V2.3](../prototypes/PCD_v2.3.html) es la UI vigente.

## Aprovisionamiento de cuentas — `bootstrap-provision.php`
```bash
# Plan sin BD (no escribe nada)
php scripts/bootstrap-provision.php --mode=uat --dry-run

# UAT: ADMIN, REPORTES y 6 DIGITADORES por presbiterio
php scripts/bootstrap-provision.php --mode=uat

# Primer ADMIN productivo (exige PCD_ENV=production)
php scripts/bootstrap-provision.php --mode=admin-prod
php scripts/bootstrap-provision.php --mode=admin-prod --rotate
```

Variables: `PCD_DB_HOST`, `PCD_DB_PORT`, `PCD_DB_NAME`, `PCD_DB_USER`, `PCD_DB_PASSWORD`, `PCD_UAT_DIGITADOR_PASSWORD`, `PCD_ADMIN_PASSWORD`, `PCD_REPORTES_PASSWORD`.

Reglas:
- Idempotente por `usuario.codigo`; no duplica cuentas.
- **Segunda ejecución no modifica** credenciales, perfil, presbiterio ni `activo` de cuentas existentes.
- Si una cuenta existente difiere del plan (perfil, presbiterio o cuenta deshabilitada), **informa el conflicto sin corregirlo** y devuelve código 5; nunca reactiva cuentas.
- **Argon2id obligatorio**; si PHP no lo ofrece, aborta (código 4) y no usa otro algoritmo.
- La clave común de DIGITADOR es **solo UAT**; antes de producción se rota a credenciales individuales.
- No imprime contraseñas ni hashes; las credenciales se leen del entorno.
- Códigos de salida: `0` correcto, `2` configuración, `3` BD, `4` Argon2id ausente, `5` conflictos detectados sin corregir.

## I02 — importación oficial INEI
- `i02/importar-ubigeo.php` valida un CSV UTF-8 derivado de descarga oficial, requiere SHA256 y fecha/corte, comprueba jerarquía y opera por defecto en **dry-run**. La opción `--apply` solo funciona fuera de producción. La CI genera un CSV sintético **temporal en /tmp**, sin versionarlo y sin importarlo.
- Una descarga verificada del INEI y su corte siguen pendientes. No atribuir al archivo de pruebas carácter oficial.

## Instalación local CR-001
`bash scripts/local/arrancar.sh` prepara los servicios Docker y la base dedicada. Consulta el [manual Windows/WSL](../docs/06-despliegue/instalacion-local.md).

`bash scripts/local/verificar-respaldo.sh` comprueba que el esquema y los datos de la base Docker local pueden recuperarse en una base independiente. Está incorporado a la validación CI de la instalación.

- `local/actualizar-responsive.sh` actualiza el desarrollo en 8082. `local/auditar-fechas.php` lista observaciones con consultas de solo lectura. [Procedimiento](../docs/05-pruebas/responsive-fechas.md).
