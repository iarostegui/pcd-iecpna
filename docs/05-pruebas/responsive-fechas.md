# PCD · Responsive y fechas de fichas

Base de reconstrucción `cdbadd8306a5483e638d00186d26b810460fd615`. El historial previo se conserva en `backup/responsive-20261206`. Alcance existente de captura Persona, Líder GC, contexto operativo, consulta y reportes. Trazabilidad a PER-08, OpenSpec `grupos-crecer`, `catalogos` e `reportes` del repositorio y al cambio [responsive-fechas](../../openspec/changes/2026-12-06-responsive-fechas/proposal.md).

## Matriz de validación

| Campo | Pantalla y API | Persistencia | Validación |
| --- | --- | --- | --- |
| `fecha_nacimiento` | Persona, altas y corrección existente | `persona.fecha_nacimiento`, `ficha.persona_capturada_json` cuando hay snapshot | Opcional. Fecha civil válida |
| `fecha_condicion` | Persona, altas y corrección existente | `persona.fecha_condicion`, `ficha.persona_capturada_json` cuando hay snapshot | Opcional. Igual o posterior al nacimiento |
| `responsabilidades.fecha_desde` | Persona, datos de responsabilidad | `ficha.datos_fuente_json` | Opcional. Igual o posterior al nacimiento |
| `responsabilidades.otra_fecha_desde` | Persona, otra responsabilidad | `ficha.datos_fuente_json` | Opcional. Igual o posterior al nacimiento |
| `fecha_papel` | Campo histórico aceptado por API de ficha Persona y GC | `ficha.fecha_papel` | Opcional. En Persona, igual o posterior al nacimiento |
| `fecha_inicio` | Alta y corrección existente de Grupo Crecer | `grupo_crecer.fecha_inicio` | Opcional. Fecha civil válida |
| `desde`, `hasta` | Filtros de consultas e informe de avance | Límites de consulta sobre fechas de registro o auditoría | Opcionales. Admiten hoy y validan el rango. Se mantienen las bases horarias de cada consulta |
| Sesión, ubicación y vencimientos | Login, logout, contexto, GPS y respuestas de sesión | `sesion.fecha_login`, `fecha_logout`, `last_seen`, `revocada_en`, `geo_capturada_en` | Marcas de tiempo según contrato de sesión. Los vencimientos son derivados |
| Alta, modificación, anulación y auditoría | Consulta de fichas y avance | `created_at`, `updated_at`, `ficha.anulada_at` | Marcas UTC generadas por el servidor |

Las seis fechas de captura usan el rango inclusivo 01/01/1900 a ayer en Lima y admiten omisión, nulo o cadena vacía en la API. Una fecha inválida devuelve HTTP 422 con `error.details.campo`. En el navegador se conserva el control de fecha nativo con límites y mensaje asociado. Las dos responsabilidades son independientes.

## Riesgos y correcciones verificadas

- Grilla de captura rígida y contenedor angosto en escritorio. La grilla compartida usa una columna en móvil, incluso en la vista horizontal de 844 × 390. Pasa a dos columnas desde 640 × 480 o desde 960 px de ancho y a tres desde 1080 px de ancho, incluidos los 1093 px CSS de una laptop de 1366 px al 125 %. Las filas con campos relacionados distribuyen su ancho según el contenido. Los resultados de verificación ocupan su propia fila.
- Persona y Grupo Crecer verificaban fechas con rutinas distintas. Se unificó la validación de calendario y corte en Lima en `CaptureDate`.
- Los filtros podían enviar rangos invertidos. El frontend ahora los revisa antes de consultar. El backend conserva su validación.
- Los textos aprobados y los flujos de registro se comprobaron con datos sintéticos. La auditoría histórica necesita una copia autorizada de la base para producir hallazgos.

## Regresión de DNI coincidente

El flujo de alta permite elegir entre registrar una ficha independiente con sufijo o vincular la nueva ficha a la Persona de una coincidencia activa de la sede de sesión. El vínculo registra el snapshot y la sesión de origen y conserva el consolidado. Se verifica en `tests/browser/responsive.cjs` con API simulada y en `tests/api/i02.php` con MySQL para comprobar persistencia, idempotencia y rechazo por sede o DNI.

## Actualización local y reversión

En `~/pcd-responsive`, con Docker de WSL disponible y el checkout limpio:

```bash
git fetch origin fix/responsive
git branch -m fix/responsive backup/responsive-local-20261206
git switch --track origin/fix/responsive
bash scripts/local/actualizar-responsive.sh
```

El script fija el proyecto de desarrollo `pcd-iecpna-responsive` y el puerto 8082. Si ya existe su contenedor de BD, reconstruye solo la aplicación. La actualización requiere el archivo de configuración y el contenedor de BD de desarrollo existentes.

Para revertir, conserva la rama y selecciona temporalmente la base anterior. Reconstruye únicamente la aplicación contra el mismo volumen de desarrollo:

```bash
git switch --detach backup/responsive-local-20261206
PCD_LOCAL_PORT=8082 docker compose -p pcd-iecpna-responsive --env-file .env.local build app
PCD_LOCAL_PORT=8082 docker compose -p pcd-iecpna-responsive --env-file .env.local up -d --wait --no-deps app
curl -fsS http://127.0.0.1:8082/api/v1/ready
```

## Auditoría histórica de solo lectura

Ejecutar sobre una copia autorizada en desarrollo. El CSV contiene identificadores y campos, sin nombres ni valores originales. El alcance incluye fichas anuladas y los snapshots registrados.

```bash
umask 077
docker compose -p pcd-iecpna-responsive --env-file .env.local exec -T app php scripts/local/auditar-fechas.php > /tmp/pcd-fechas-observadas.csv
```
