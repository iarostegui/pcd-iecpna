# Diagnóstico y seguimiento PCD

Línea base `8d7ad23d62b1ab09bb42c99875512c00187dc563`, rama main. I00/P01 integrados. I01 integra login, sesión, contexto y sedes. I02 integra captura y anexado de Persona/Ficha, lectura mínima y UBIGEO. El router PHP carece de rutas de Grupo Crecer, edición PATCH y administración/reportes completos. Existen diferencias con el índice OpenSpec, que todavía presentaba I02 como borrador con H-24 pendiente. Las decisiones vigentes aprueban H-24 para Persona.

[GitHub Actions 41917262667](https://github.com/iarostegui/pcd-iecpna/actions/runs/41917262667) concluyó con éxito para la línea base. Incluye jobs backend MySQL 8/PHPUnit/HTTP, frontend Vitest/build y documentación. `npm ci` y `npm test` se ejecutaron localmente con éxito para el SDD y prototipo. Las pruebas PHP y MySQL no se reprodujeron en este entorno.

| Código | Fase e iteración | Actividad y dependencia | Estado | Evidencia y archivos | Commit o PR | Resultado | Bloqueo y próxima acción |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PCD-00 | 0 / I00–I02 | Auditar árbol, rutas y CI de main | VALIDADO | App.php, AGENTS.md, contrato V4.1 y Actions 41917262667 | 8d7ad23 | CI exitoso, validaciones estáticas, 13 pruebas frontend y build locales exitosos | Reproducir runtime y verificar hosting en I06 |
| PCD-01 | 1 / CR-001 | Registrar delta y catálogo | IMPLEMENTADO | proposal.md, design.md, spec.md, sedes-iniciales.csv | Este cambio | 36 sedes y códigos validados contra catálogo versionado | Geografía confirmada por el propietario |
| PCD-02A | 1 / CR-001 | Expansión SQL, carga de organización y aprovisionamiento para instalación UAT nueva | VALIDADO | 002_cr001_expand.sql, 003_cr001_organizacion.sql, bootstrap-provision.php | [PR #9](https://github.com/iarostegui/pcd-iecpna/pull/9) | [MySQL 8 en CI 47135459896](https://github.com/iarostegui/pcd-iecpna/actions/runs/47135459896): carga y aprovisionamiento idempotentes, 182 cuentas y cinco digitadores por sede | Solo base aislada. Ejecutar con catálogo geográfico cargado y modo cr001-uat |
| PCD-02B | 1 / CR-001 | Completar transición de bases existentes, sesión fija, alta ADMIN, API y UX | PENDIENTE | CR001-02 a CR001-09 | — | Pendiente | Inventariar registros existentes, implementar permisos y ejecutar regresión |
| PCD-03 | 2 / I03 | Construir Líder Grupo Crecer | REQUIERE APROBACIÓN | decisiones-pendientes.md | — | Pendiente | E1-D02: mostrar el Grupo Crecer y su líder para verificación al indicar que ya existe. H-23: buscar el DNI de la ficha y usar el registro correspondiente en caso de homonimia; pendiente precisar los casos de coincidencia de DNI en una misma sede y DNI ausente. Falta la ficha impresa de referencia. |
| PCD-04 | 3 / I04 | Consulta y edición | PENDIENTE | plan-implementacion.md | — | Pendiente | Implementar permisos, concurrencia y auditoría |
| PCD-05 | 4 / I05 | Administración y reportes | PENDIENTE | plan-implementacion.md | — | Pendiente | Completar interfaces y métricas aprobadas |
| PCD-06 | 5 / I06 | Validar integración, seguridad, carga y restore | PENDIENTE | checklist-produccion.md | — | Pendiente | Ejecutar con datos sintéticos |
| PCD-07 | 6 / I06 | Desplegar y aceptar UAT en cPanel | BLOQUEADO | checklist-produccion.md | — | Pendiente | Confirmar entorno UAT aislado, acceso y aceptación |
| PCD-08 | 7 / I06 | Desplegar producción | REQUIERE APROBACIÓN | Etapa 4 / H-40 | — | Pendiente | Cierre de hallazgos, aceptación UAT y autorización expresa |
