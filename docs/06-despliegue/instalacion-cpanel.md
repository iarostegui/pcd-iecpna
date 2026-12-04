# Instalar PCD en un hosting de pruebas

Este paquete instala una instancia UAT nueva con base aislada. Usa cuentas y fichas ficticias. Antes de abrir el sitio, acuerda quién puede acceder y protege el subdominio mediante el mecanismo de acceso del hosting. La habilitación para datos reales requiere la aprobación institucional y las pruebas de producción.

## 1. Confirmar que el hosting admite PCD

| Requisito | Qué comprobar |
|---|---|
| Servidor web | Apache 2.4 con `mod_rewrite` y permiso para usar las reglas de `.htaccess`. El directorio de documentos debe contener exclusivamente el frontend y su entrada pública a la API. |
| PHP web y CLI | PHP 8.2 o posterior con sesiones, `pdo_mysql`, `mbstring` y Argon2id. Usa la misma versión para atender el sitio y para ejecutar los instaladores de la terminal. |
| Base de datos | MySQL 8 con InnoDB y una base nueva. La compatibilidad de MariaDB debe comprobarse en el entorno elegido antes de usarla. |
| Operación | HTTPS válido, posibilidad de guardar archivos privados fuera del directorio público, y acceso SSH o terminal equivalente para importar la referencia geográfica y aprovisionar cuentas. |

No se requiere Node.js en el hosting. El ZIP incluye los archivos estáticos de React y las dependencias de PHP.

## 2. Descargar y revisar el ZIP

En GitHub, abre la ejecución aprobada de **Paquete UAT PCD (sin despliegue)** y descarga el artefacto **pcd-uat-no-go-produccion**. Si la descarga de GitHub contiene `pcd-uat.zip`, extrae también ese ZIP. En la terminal, entra en el directorio `pcd-uat` y comprueba los archivos.

```bash
sha256sum -c SHA256SUMS.txt --quiet
php -v
php -r 'foreach (["pdo_mysql", "mbstring", "session"] as $ext) { if (!extension_loaded($ext)) { fwrite(STDERR, "Falta $ext\n"); exit(1); } } if (!defined("PASSWORD_ARGON2ID")) { fwrite(STDERR, "Falta Argon2id\n"); exit(1); }'
```

Si la comprobación de archivos o PHP falla, corrige la causa antes de cargar la base.

## 3. Crear el sitio y separar lo público de lo privado

1. Crea un sitio exclusivo, por ejemplo `pcd-uat.unobdata.com`. En cPanel, entra a **Domains**, crea el subdominio y elige un **Document Root separado** del portal principal. Usa la ruta exacta que muestra el panel.
2. Coloca el paquete en una carpeta privada. Si el hosting permite apuntar el sitio directamente a `pcd-uat/public-frontend`, esa es la ruta pública. Si el panel obliga a usar otra ruta, copia **únicamente el contenido** de `public-frontend/`, incluido `.htaccess`, al Document Root.
3. Si separaste físicamente el frontend, cambia `$entrypoint` en el `pcd-api.php` público por la **ruta absoluta privada** a `pcd-uat/backend/public/index.php`. El mismo dominio servirá la página y `/api/v1`.
4. Emite el certificado TLS para el subdominio y activa la redirección a HTTPS. Si usas **Directory Privacy** u otro acceso previo, comprueba que protege tanto la portada como las rutas API del mismo origen.

El sitio público contiene `index.html`, `assets/`, `pcd-api.php` y `.htaccess`. Mantén `backend/`, `database/`, `scripts/` y la configuración fuera del Document Root y de cualquier otra raíz web accesible, incluida la del sitio principal.

## 4. Crear una base nueva y configurar el backend

En **Manage My Databases** o el panel equivalente, crea una base y un usuario exclusivos de UAT. Anota los nombres completos, incluidos los prefijos del hosting, y el servidor MySQL que te indique el proveedor. El usuario que instala necesita los permisos de esquema y carga. Para la aplicación usa un usuario limitado a operaciones sobre sus datos, si el proveedor permite separar los privilegios.

Desde la raíz del paquete, crea `backend/.env` a partir de `backend/.env.example` y limita su acceso al usuario de la cuenta. Completa el host, puerto, base, usuario, contraseña y origen HTTPS:

```dotenv
PCD_ENV=uat
PCD_CR001_ENABLED=true
PCD_API_BASE_PATH=/api/v1
PCD_DB_HOST=HOST_MYSQL_DEL_PANEL
PCD_DB_PORT=3306
PCD_DB_NAME=CUENTA_BASE_UAT
PCD_DB_USER=CUENTA_USUARIO_UAT
PCD_DB_PASSWORD=CLAVE_DEL_USUARIO_MYSQL
PCD_ALLOWED_ORIGINS=https://pcd-uat.unobdata.com
PCD_SESSION_NAME=__Host-pcd_uat_sid
PCD_COOKIE_SECURE=true
PCD_CSRF_ENABLED=true
PCD_ALLOW_BCRYPT_FALLBACK=false
```

Sustituye los valores de ejemplo por los de tu cuenta. Deja este archivo fuera de repositorios, correos y del directorio público. PHP lo carga tanto al abrir la API como al ejecutar los scripts de instalación.

## 5. Cargar la base y aprovisionar las cuentas

Desde la raíz de `pcd-uat`, ejecuta los SQL en el siguiente orden. Si usas phpMyAdmin, selecciona la base UAT e importa los mismos archivos. Si usas la terminal, sustituye estos tres datos por los del usuario con permisos de instalación. El cliente solicita su contraseña.

```bash
(
  set -e
  db_install=(mysql -h HOST_MYSQL_DEL_PANEL -u CUENTA_USUARIO_INSTALADOR -p CUENTA_BASE_UAT)
  for sql in     001_initial     002_cr001_expand     003_ficha_sesion_origen     004_ficha_operativa     005_sede_datos_catalogo     002_calidad_sin_organizacion
  do
    "${db_install[@]}" < "database/$sql.sql"
  done

  php scripts/i02/importar-ubigeo.php     --file=database/ubigeo-referencia-usuario.csv     --sha256=8a3abc99898d2927d926536e4f31120b324e08e571111414846c6d2508cb650b     --fuente-tipo=usuario     --referencia=H-UBIGEO-2026-11-04     --apply

  "${db_install[@]}" < database/003_cr001_organizacion.sql
  "${db_install[@]}" < database/004_cr001_datos_sede.sql
)
```

El importador PHP usa la conexión de `backend/.env`. Si separaste los usuarios, ejecuta la importación con la cuenta que tenga escritura en la base UAT. Ante una carga parcial, revisa el último paso completado antes de repetir archivos. La expansión 002 es para una base nueva.

Después, aprovisiona cuentas en una terminal Bash. Ingresa claves nuevas y diferentes para ADMIN, REPORTES y el grupo de digitadores UAT. Guárdalas en un canal privado para los probadores autorizados.

```bash
(
  set -e
  read -rsp 'Clave temporal de digitadores UAT: ' PCD_UAT_DIGITADOR_PASSWORD; echo
  read -rsp 'Clave de ADMIN UAT: ' PCD_ADMIN_PASSWORD; echo
  read -rsp 'Clave de REPORTES UAT: ' PCD_REPORTES_PASSWORD; echo
  export PCD_UAT_DIGITADOR_PASSWORD PCD_ADMIN_PASSWORD PCD_REPORTES_PASSWORD
  php scripts/bootstrap-provision.php --mode=cr001-uat
)
```

El catálogo esperado es de 36 sedes y el aprovisionamiento inicial de 182 cuentas. Los datos de ubicación adicionales se cargan en 35 sedes. Para NAC-S021 se conserva CHIMBOTE hasta conciliar su identidad con SAN ISIDRO.

## 6. Validar antes de compartir el enlace

En el navegador, usando HTTPS y desde tu móvil o PC:

1. Abre `/api/v1/health` y comprueba que devuelve JSON. Abre `/api/v1/ready` y comprueba que la base aparece disponible.
2. Comprueba que `/backend/.env`, `/database/001_initial.sql` y `/scripts/bootstrap-provision.php` son inaccesibles desde el navegador.
3. Inicia sesión con una cuenta UAT. Confirma que el digitador está en su sede. Registra una Persona ficticia y luego una ficha de Líder GC. Revisa la confirmación por número de ficha y la consulta paginada.
4. Comprueba con otro digitador de la misma sede que las fichas ajenas aparecen en solo lectura. Prueba una anulación sobre una ficha GC de prueba y confirma que desaparece del listado activo.
5. Registra la versión probada y el resultado. Para compartir la UAT, envía solo la URL HTTPS a los probadores autorizados.

| Síntoma | Revisar |
|---|---|
| Carga la pantalla, pero `/api/v1/health` devuelve HTML o 404 | Archivo `.htaccess`, reglas activas y ruta privada en `pcd-api.php`. |
| `/api/v1/ready` devuelve 503 | Host, puerto, credenciales, nombre de la base y extensión `pdo_mysql`. |
| El inicio de sesión se pierde tras entrar | Certificado HTTPS, cookie Secure y funcionamiento de las sesiones PHP. |
| El catálogo de sedes aparece vacío | Orden de importación de UBIGEO, seed 003 y configuración `PCD_CR001_ENABLED=true`. |

## 7. Enlazar desde unobdata.com

La opción más simple es un botón o enlace a la URL HTTPS de la UAT. La aplicación se abre directamente en su propio dominio, por lo que el navegador llama a la API desde ese mismo origen. El enlace se puede crear sin cambiar el DNS de `unobdata.com`. Si se requiere un subdominio de la empresa, configúralo solo después de que el proveedor confirme que acepta ese dominio y te indique el registro DNS. Conserva los registros del sitio principal y del correo.

## 8. Mantener o retirar la UAT

Conserva el ZIP publicado y un respaldo de la base UAT. Antes de sustituir una versión, comprueba el respaldo y las migraciones nuevas. Para detener la prueba, retira el enlace y deshabilita el acceso a la instancia. No ejecutes `001_initial.sql` sobre una base que ya contiene fichas.

Para una instalación de producción, consulta el checklist de producción del repositorio y el dictamen incluido en `LEER-ANTES-DE-DESPLEGAR.md`. El paquete UAT no reemplaza la validación del hosting ni la autorización institucional.
