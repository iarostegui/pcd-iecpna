# PCD — despliegue y operación en cPanel
**Destino acordado:** `https://pcd.unobdata.com`, mismo hosting existente. La actual V2.2 estática es **solo demo**. Sustituirla por producción únicamente tras pruebas y respaldos.

## 1. Prerrequisitos
Verificar en cPanel ruta Document Root exacta, HTTPS válido y Force HTTPS; PHP 8.x compatible, OPcache, PHP-FPM si disponible y suficiente memoria, MySQL/MariaDB con InnoDB, espacio y backup. No inventar rutas por defecto.

## 2. Build
En PC de desarrollo o CI (no en cPanel): `npm ci && npm run build`; generar `frontend/dist`. Desplegar assets versionados en raíz de documento; mantener `index.html` y `assets/`. **No necesita Node residente**.

## 3. API
Crear `/api/v1` ruteada a PHP `backend/public/index.php` (configurar rewrite según Apache de hosting), colocar código y secretos fuera de webroot cuando sea posible. Evitar exponer `.env`, dumps y código fuente. Mantener mismo origen para evitar CORS complicado. HTTPS obligatorio.

## 4. Base
Crear usuario y base MySQL específicos de PCD desde cPanel con privilegios mínimos. Ejecutar `database/migrations/001_initial.sql` en BD de pruebas primero; seed únicamente con catálogos comprobados. Provisionar contraseña común inicial de forma protegida (hash PHP) **sin texto claro en SQL/Git**.

## 5. Seguridad/validación
Cookies HttpOnly/Secure/SameSite, CSRF, rate-limit, no directory listing, cabeceras, control de acceso real. Hacer pruebas de todas las rutas, PII no persistida en navegador, auditoría y GPS 1 vez/sesión.

## 6. Rendimiento
Medir carga progresiva contra baseline web existente; OPcache y caché assets; API no-store; índices. No utilizar procesos cron obligatorios, websocket ni workers residentes.

## 7. Respaldo y rollback
Backup protegido BD y versión build ANTES de reemplazar `index.html`; simulacro de restauración; despliegue reversible de activos y backend; monitorear errores 4xx/5xx. Establecer procedimiento de cierre de campaña y retención autorizada.

## Notas
El prototipo en `prototypes/` no autentica realmente y no debe usarse para fichas reales; despliegue productivo requiere backend PHP/MySQL terminado y probado.

## Validación del modelo V4 antes de despliegue
El `database/migrations/001_initial.sql` **fue reemplazado por un esquema nuevo de 11 tablas** para instalaciones desde cero. Si ya hay alguna BD con tablas anteriores **no aplicar 001 encima**, realizar respaldo, diagnóstico y migración de datos independiente. Primero ejecutar SQL y [seed](../../database/seeds/002_catalogos_calidad.sql) en base de **pruebas**; verificar `organizacion`, `catalogo`, `ubigeo`, `sesion`, FKs y CHECK; verificar su compatibilidad con versión real cPanel.

Consulta de Persona/GC de alcance total solo dentro de funcionalidad autorizada, filtros opcionales Presbiterio/Sede; backend prohíbe modificar fichas ajenas. Carga de UBIGEO es entrada I02. [Checklist GO de producción](checklist-produccion.md) condiciona H-40, restore y seguridad.

## Instalación nueva de CR-001 para UAT

Usar un subdominio y una base de datos aislados, sin fichas reales. El ZIP de Actions incluye el frontend compilado, el backend y sus dependencias. Descomprimir fuera del webroot, verificar con `sha256sum -c SHA256SUMS.txt` y preparar `backend/.env` a partir de la plantilla protegida. Configurar las conexiones y credenciales de pruebas por el canal autorizado, conservando `PCD_ENV=uat`. Para un clon de una base existente se requiere un inventario y un procedimiento de conciliación específico.

Desde la raíz del paquete, con la base nueva seleccionada en el cliente MySQL, aplicar en este orden.

1. Ejecutar `database/001_initial.sql`, `database/002_cr001_expand.sql`, `database/003_ficha_sesion_origen.sql` y `database/002_calidad_sin_organizacion.sql`.
2. Cargar la referencia geográfica con `php scripts/i02/importar-ubigeo.php --file=database/ubigeo-referencia-usuario.csv --sha256=8a3abc99898d2927d926536e4f31120b324e08e571111414846c6d2508cb650b --fuente-tipo=usuario --referencia=H-UBIGEO-2026-11-04 --apply`.
3. Ejecutar `database/003_cr001_organizacion.sql`. Ejecutar `php scripts/bootstrap-provision.php --mode=cr001-uat` y verificar 36 sedes y 182 cuentas iniciales.
4. Configurar `PCD_CR001_ENABLED=true` y exponer solo `public-frontend/` y el punto de entrada del API. Proteger el archivo de configuración y mantener código, scripts, SQL y dependencias fuera del directorio público.
5. Verificar login por perfil, sede fija, captura, rechazo de cambio de contexto de DIGITADOR y creación de sede por ADMIN. Conservar evidencia de aceptación en el PR. Las cuentas de nuevas sedes quedan inactivas hasta el procedimiento de asignación de credenciales.

Para retirar una UAT nueva, desactivar su acceso y conservar el respaldo y los registros de aceptación antes de retirar los artefactos. La restauración de una base preexistente requiere su respaldo verificado.

## Inventario previo para una base con fichas

Realizar el diagnóstico sobre una copia protegida de la base. Registrar únicamente metadatos técnicos y totales. Resguardar la relación institucional entre códigos históricos y definitivos fuera del repositorio.

```sql
SELECT tipo, activo, COUNT(*) AS total FROM organizacion GROUP BY tipo, activo;
SELECT perfil, activo, COUNT(*) AS total FROM usuario GROUP BY perfil, activo;
SELECT presbiterio_id, sede_id, tipo_ficha, COUNT(*) AS total
  FROM ficha GROUP BY presbiterio_id, sede_id, tipo_ficha;
SELECT ficha_tipo, COUNT(*) AS total FROM grupo_crecer GROUP BY ficha_tipo;
```

Antes del corte, verificar que cada sede histórica tenga correspondencia única o una decisión de conservación como inactiva, que los IDs y autores de las fichas se mantengan y que los permisos anteriores queden revocados al cambiar de asignación. Revisar las sedes con fichas antes de moverlas de presbiterio, porque la FK de la ficha referencia ambos identificadores. La validación de una instalación nueva cubre otro escenario. La aprobación del inventario y una restauración de prueba son condiciones para decidir el procedimiento de transición.
