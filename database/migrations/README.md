# Migraciones de la base PCD

[↑ database](../README.md) · [↑ Índice principal](../../README.md)

| Archivo | Alcance | Estado |
|---|---|---|
| [005_sede_datos_catalogo.sql](005_sede_datos_catalogo.sql) | Añade provincia, distrito, departamento y dirección declarados por el padrón. | Aditiva y reejecutable. |
| [004_ficha_operativa.sql](004_ficha_operativa.sql) | Estado de anulación y datos personales particulares de cada ficha. | Ampliación aditiva, reejecutable. |
| [003_ficha_sesion_origen.sql](003_ficha_sesion_origen.sql) | Vincula las nuevas fichas con la sesión de alta. Reejecutable. Las fichas anteriores conservan NULL. | Validar en MySQL antes de actualizar. |
| [002_cr001_expand.sql](002_cr001_expand.sql) | Añade UBIGEO de sede y asignación fija de sede por usuario durante la transición CR-001. | Pendiente de prueba MySQL. |
| [001_initial.sql](001_initial.sql) | Esquema inicial propuesto de PCD: presbiterios, sedes, usuarios, sesiones, Personas, fichas, GC, criticidad, auditoría e idempotencia. | **Pendiente de ejecución y pruebas en MySQL/MariaDB**. |

**Reglas de mantenimiento:** no editar silenciosamente migraciones ya aplicadas en un entorno real; versionar las siguientes como `002_*.sql`, `003_*.sql`, etc. Documentar precondiciones, cambios, validación y rollback cuando corresponda. Mantener [modelo lógico/físico](../../docs/03-base-datos/README.md) y [casos de prueba](../../docs/05-pruebas/README.md) alineados.

No incluir credenciales, información real de miembros ni datos de ubicación de usuarios en scripts versionados.

## E2 — Compatibilidad de constraints
`001_initial.sql` ahora incorpora `CHECK` y FK compuestas en la relación ficha/Persona/GC, revocación de sesiones, catálogo, identidad normalizada y calidad derivada. Se requiere **prueba de creación en versión exacta MySQL/MariaDB del hosting** antes de aprobar I00/I01; no se ha ejecutado. Para nuevos entornos ya desplegados no se aplica un `ALTER` implícito: migración futura separada tras inspección del estado real.

**ÚNICO ESQUEMA INICIAL V4:** [001_initial.sql](001_initial.sql) sustituye la propuesta anterior de 17 tablas por **11**. La migración inicial es SOLO para una BD nueva y aún requiere prueba en el motor cPanel. Una BD existente necesita procedimiento de transición y respaldo, no un RE-RUN del archivo.


## CR-001 — Expansión del esquema

Verificar que ambas tablas existan con el esquema 001 y tomar un respaldo antes de aplicar 002. MySQL aplica cada ALTER de forma independiente. Si se confirma el primero y falla el segundo, comprobar columnas y restricciones con SHOW CREATE TABLE, corregir la causa y ejecutar únicamente el ALTER pendiente. Validar las FK con referencias existentes e inexistentes sobre una base sintética. La FK compuesta protege la relación con el presbiterio padre y la comprobación evita saltarla por presbiterio nulo cuando se informa sede.

Antes de cargar asignaciones, el rollback consiste en retirar primero los CHECK y las FK de 002 y después sus columnas. Si ya se cargaron datos, conservarlos en un respaldo o mantener la expansión al revertir el código. La regularización, las restricciones para registros activos y el cambio de catálogo se aplicarán en una revisión posterior.
