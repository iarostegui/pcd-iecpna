# Changelog documental y técnico — PCD

## 2026-12-04 — Ajustes de registro tras prueba móvil
- La captura de Persona verifica el DNI base. En la sede activa permite abrir una ficha existente o continuar con una nueva Persona. Fuera de la sede solo indica que existe coincidencia.
- La nueva captura asigna y conserva el DNI base o su siguiente sufijo correlativo en la transacción. La consulta agrupa por los primeros ocho dígitos. El contrato previo de reutilización permanece disponible para integraciones existentes.
- Formularios: indicadores obligatorios visibles, avisos de validación, departamento inicial por presbiterio y retiro de campos de papel o fuera del flujo. Los errores HTTP se registran con código y referencia de solicitud.

## 2026-12-04 — Sesión de origen de la ficha
- ALC-10 y OpenSpec de auditoría. Al guardar una ficha Persona o Grupo Crecer, el backend registra en la misma transacción la sesión autenticada de origen. Las correcciones conservan el vínculo.
- La migración 003 amplía el esquema de forma aditiva y conserva las fichas históricas sin atribuirles una sesión.

## 2026-12-04 — Número de ficha digital
- Persona y Líder de Grupo Crecer muestran el identificador generado por la base al confirmar el guardado. Los formularios de alta ya no solicitan número impreso ni responsable en papel (ALC-10, OpenSpec de captura y auditoría).
- La autoría y hora de alta se registran en la ficha. La IP de ingreso y la ubicación opcional pertenecen a la sesión; el alta de ficha carece de una referencia directa a esa sesión. Se conserva la compatibilidad de los datos históricos.

## 2026-11-02 — Correcciones técnicas I01-O01…O03
- **O01:** el límite de 5 fallos por cuenta ahora usa `usuario_id` (o `codigo_intentado` si no existe) + `presbiterio_id`; intentos en un presbiterio no bloquean el login legítimo en otro. IP sigue global (20/15 min). Pruebas HTTP de aislamiento y de repositorio.
- **O02:** `SesionRepository::storeLocationIfEmpty()` usa un `UPDATE ... WHERE geo_estado IS NULL` atómico y `rowCount`; dos POST concurrentes producen 200 + 409 y no sobrescriben la primera ubicación. Pruebas HTTP concurrentes y de dos conexiones MySQL.
- **O03:** `PhpSession::cookieName()/cookieOptions()` centralizan `__Host-pcd_sid`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` y sin `Domain`; guardia `__Host-`+`Secure`; no se confía en `X-Forwarded-Proto`. Pruebas de producción/HTTPS; cPanel/TLS real BLOCKED (E-07).
- Sin cambios de tablas/columnas ni de reglas funcionales; PR #4 se mantiene Draft.

## 2026-11-02 — I01: autenticación, sesiones y contexto operativo
- Backend PHP 8.2: login real con presbiterio + código tecleado + contraseña verificada en MySQL; límites 5/cuenta y 20/IP en 15 min; `login_evento` sin secretos.
- Sesión persistida en `sesion` con hash de cookie, `HttpOnly/SameSite/Secure`, CSRF, regeneración al autenticar, inactividad 45 min, absoluta 12 h, revocación por `auth_version` y logout real.
- `GET /presbiterios` público mínimo; `GET/POST /sedes` por presbiterio, normalización NFKD RN-33, 409 exacto, advertencia por similitud, idempotencia y concurrencia; `PUT /contexto/sede` y `PUT /contexto/presbiterio` (solo ADMIN, con auditoría).
- `POST /auth/ubicacion`: una captura por sesión con estados OK/DENEGADA/ERROR/NO_DISPONIBLE, sin coordenadas en `/auth/me`, sin bloqueo de operaciones y sin uso probatorio.
- React/TS: login sin listado de cuentas, contexto y alta de sede, identidad/perfil/contexto, logout, expiración por 401 y GPS opcional una vez; sin `localStorage` para sesión/credenciales/coordenadas.
- Pruebas: PHPUnit 70/179; runner HTTP I01 con CA-01…CA-14, CA-56…CA-60, CA-61…CA-67, CA-76, CA-84, CA-91/92/94, CA-110/112/113/114; Vitest/Testing Library y build Vite.
- OpenAPI con extensiones aditivas y documentadas en `AuthMe`/`Sede`; sin cambios de SQL, tablas, columnas ni rutas de I02–I06.
- CI [run 41456246321](https://github.com/iarostegui/pcd-iecpna/actions/runs/41456246321): jobs `documentos`, `backend`, `frontend` e `i00` en verde; MySQL 8.0.46/PHP 8.2.35; I01 42/42, PHPUnit 70/178 (1 omitida por Argon2id), I00 31 PASS/0 FAIL/1 BLOCKED, frontend 8/8 y build.
- **Límites:** E-07/cPanel, H-14, H-40, revisión del especialista y GO productivo siguen pendientes; solo datos sintéticos.

## 2026-11-02 — I00: verificación técnica
- `scripts/i00/verificar.php`: 32 controles de entorno, MySQL, enforcement y seguridad con salida JSON.
- Job CI `i00` con MySQL 8: migraciones, seed, bootstrap UAT idempotente, build del frontend y artefacto de evidencia.
- Resultado CI: MySQL 8.0.46, 11 tablas/146 columnas/23 FK/11 UNIQUE/4 CHECK, 26 cuentas Argon2id; `PASS=30 FAIL=0 BLOCKED=1 NOT_IMPLEMENTED=1`.
- [Matriz](docs/08-ia/i00/MATRIZ-I00.md) y [acta preliminar](docs/08-ia/i00/ACTA-PRELIMINAR-I00.md): **NO-GO de cierre** por cPanel (E-07), H-14, H-40 y revisión del especialista.
- Sin cambios en SQL, OpenAPI, prototipo ni decisiones funcionales.
## 2026-11-02 — P01: andamiaje ejecutable
- Backend PHP 8.2 (Composer/PSR-4 `Pcd\`), router explícito, manejo centralizado de errores, PDO utf8mb4, CSRF/CORS y `GET /api/v1/health`.
- Placeholders 501 para rutas de I01; no se implementan login, captura, consulta ni reportes.
- `scripts/bootstrap-provision.php`: 24 DIGITADORES + ADMIN + REPORTES, idempotente, Argon2id y modo separado `admin-prod`.
- Frontend React/TS/Vite con cliente HTTP centralizado, `request_id` y CSRF en memoria.
- PHPUnit y runner HTTP de 23 verificaciones con estados PASS/FAIL/BLOCKED/NOT_IMPLEMENTED.
- P01-O01: `/health` (liveness, sin MySQL) y `/ready` (readiness 200/503 según dependencia), con pruebas de ambos escenarios.
- P01-O02: respuestas operativas sin identificador de entorno, credenciales, DSN, rutas internas ni trazas.
- P01-O03: aprovisionamiento no destructivo; no actualiza perfil, presbiterio, activo ni claves existentes, e informa conflictos sin corregirlos (código 5).
- CI con MySQL 8 real, PHPUnit, aprovisionamiento, runner y build del frontend.
- Sin cambios en SQL, OpenAPI, prototipo V2.3 ni decisiones funcionales.
## 2026-11-01 — P00: consolidación de consistencia SDD V4.1
- Casos CA-06/25/39/40/48/58/66/67/68/69/72 alineados a H-03/H-12/H-13/E1-D01 y ALC-03, sin renumerar IDs.
- E1-CA-01 alineado a H-12: consulta general de la funcionalidad y edición solo del autor, sin restricción de visualización ajena.
- Corregidos el enlace V2.3 que apuntaba a V2.2, la numeración duplicada del alcance, E1-D01 dado por pendiente y etiquetas V4.0/134 columnas obsoletas.
- E2-D02 registrada como **APROBADA** (ALC-03); README de integración alineado a OpenAPI 4.1.
- `package-lock.json` incorporado; CI y documentación usan `npm ci`. Validadores estáticos en verde; no sustituyen pruebas de motor.
## 2026-11-01 — SDD V4.1 (vigente para revisión de especialista)
- Consolidación normativa [ALC-PCD-4.0](docs/01-analisis/alcance-funcional.md), conservando ALC-01…12 y EXC-01…10.
- Clave común **solo UAT**, rotación individual y revocación antes de producción.
- E1-D01 aprobado: nueva ficha de identidad documental existente, incluso entre presbiterios, sin sobrescribir consolidado; endpoint conservado.
- Los presbiterios LIM, TRU, CHI e IQU se precargan y no se agregan desde UI/API; sedes sí.
- Alta de ficha solo `created_at`/`created_by`; ediciones con auditoría **solo de campos cambiados**, actor congelado.
- 11 tablas, **146 columnas y 23 FK**, timestamps en todas, UNIQUE para presbiterio raíz, índice de limpieza idempotencia, normalización de nombres sin tildes.
- JSON Schema V1.0 cerrado para secciones de Persona/GC, contrato OpenAPI V4, validaciones CI y documentación de seguridad.
- Objetivo: preparar construcción IA, no ampliar auditorías; SQL y PHP/React productivos **NO PROBADOS**.
## 2026-11-01 — SDD V4.0 (histórico)
- Reducción de modelo previo de 17 a 11 tablas; catálogos unificados, UBIGEO jerárquico, organización presbiterio/sede.
- Consulta general por funcionalidad con filtros, sin ACL territorial por usuario; documento solo tipo y número.
- Prototipo V2.3 como referencia UI; V2.2 histórico.
## 2026-10-31 — SDD V3.1 y auditorías E1–E3 (supersedidas cuando contradicen V4.1)
- Registro de hallazgos, propuestas y decisiones previas; materiales conservados para trazabilidad, **no** como órdenes de implementación.

## 2026-11-03 — I02 continuación técnica directa (PR #5 Draft)
- Tras agotamiento de cuota de DeepSeek Harness, se retomó implementación sobre rama I02 mediante GitHub; no se alteró el modelo 11/146/23.
- Introducidos OpenSpec, backend Persona/Ficha, UI React y controles PHPUnit, HTTP y Vitest sobre datos sintéticos.
- Pendientes obligatorios H-24, CE/INEI, H-14, H-40/cPanel y revisión especialista; ninguna habilitación de producción.
