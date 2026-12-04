# Provisionamiento inicial sin secretos
- Cada presbiterio registrado debe tener exactamente seis cuentas de digitación iniciales `<PREFIJO>-DIG-01..06`. Prefijos/códigos de presbiterio se generan a partir de catálogo confirmado.
- Crear un ADMIN nacional y REPORTES nacional con **contraseñas propias distintas** de la común de digitadores (diseño de mitigación H-03, riesgo residual E2-D03 pendiente de aceptación).
- **Contraseña real compartida se suministra en instalación, jamás versionada en Git, jamás en claro en SQL.**
- El instalador PHP toma `PCD_INITIAL_PASSWORD` de configuración protegida, deriva hash seguro para cada usuario y descarta el secreto de memoria tan pronto como sea posible. **No obligar cambio en primer ingreso** según acuerdo.
- No usar ejemplos `1234` del prototipo productivamente.
- Catálogo inicial: solo presbiterios y sedes verificados; los 48 nombres no están disponibles. Las ocho sedes de Lima del documento de Consejo Directivo son indicios por homologar, no semillas definitivas.
- Registrar campaña activa con código estable; semillas idempotentes, sin tocar registros existentes.

## E2: SQL de inicialización confirmado con prototipo
[002_catalogos_calidad.sql](002_catalogos_calidad.sql) define SOLO dominios y parámetros de criticidad de campos comprobados en fichas y en el JS de PCD V2.2. No contiene catálogo oficial de sedes/ubigeo ni usuarios reales. Se ejecuta **después** de `database/migrations/001_initial.sql` en BD **de prueba**.

**No sobrescribir** decisiones ADMIN: utiliza `INSERT IGNORE` para no restablecer `catalogo.config_json.es_critico` al re-ejecutar semillas. Los códigos ubigeo siguen pendientes DP-06 y no se inventan. Ninguna contraseña se versiona.

**V4:** [002_catalogos_calidad.sql](002_catalogos_calidad.sql) carga dominios pequeños + criticidad a la tabla **catalogo**. No existen `catalogo_valor` ni `campo_critico` como tablas; UBIGEO oficial se incorpora en I02 desde fuente INEI. No incluir usuarios reales ni credenciales en semillas.

## CR-001 — Instalación inicial de organización

[003_cr001_organizacion.sql](003_cr001_organizacion.sql) instala LIM, LAL, NAC y las 36 sedes con su código UBIGEO confirmado. Requiere el esquema 001, la expansión 002 y los códigos geográficos importados. Para una instalación nueva, separar del seed 002 su bloque inicial de organización histórica y ejecutar solo los catálogos de calidad. El instalador CR-001 rechaza una organización anterior o divergente y admite reejecución sobre sus propios registros. Se requiere validar esa carga en MySQL antes de usarla y completar el nuevo aprovisionamiento por sede. Aplicar en una base histórica requiere un procedimiento específico.


## Datos de ubicación de sedes CR-001

[004_cr001_datos_sede.sql](004_cr001_datos_sede.sql) aplica la información declarada en **Copia de LISTA EXACTA-2.docx** a las 35 sedes cuya identidad coincide con PCD. Requiere la migración 005 y el catálogo CR-001. La carga conserva identificadores, nombres, UBIGEO operativo y referencias manuales. Los valores de ubicación del documento se guardan como texto, con NULL para celdas sin información.

NAC-S021 queda pendiente. PCD identifica esa sede como CHIMBOTE y el documento presenta SAN ISIDRO en la misma posición. Las direcciones de HUALASGOSDAY, ADAUMAS, EL OLIVO y MALLAN siguen sin informar. ANCHORCO conserva el distrito vacío y la dirección declarada «s/n».

Para preparar una transferencia, exportar las cuatro columnas `*_catalogo` junto con los códigos de sede y presbiterio. Conciliar antes los nombres geográficos con el catálogo oficial que utilice el sistema de destino.
