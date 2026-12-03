# Diagnóstico y seguimiento PCD

Línea base `8d7ad23d62b1ab09bb42c99875512c00187dc563`, rama main. I00/P01 integrados. I01 integra login, sesión, contexto y sedes. I02 integra captura y anexado de Persona/Ficha, lectura mínima y UBIGEO. El router PHP carece de rutas de Grupo Crecer, edición PATCH y administración/reportes completos. Existen diferencias con el índice OpenSpec, que todavía presentaba I02 como borrador con H-24 pendiente. Las decisiones vigentes aprueban H-24 para Persona.

[GitHub Actions 41917262667](https://github.com/iarostegui/pcd-iecpna/actions/runs/41917262667) concluyó con éxito para la línea base. Incluye jobs backend MySQL 8/PHPUnit/HTTP, frontend Vitest/build y documentación. `npm ci` y `npm test` se ejecutaron localmente con éxito para el SDD y prototipo. Las pruebas PHP y MySQL no se reprodujeron en este entorno.

| Código | Fase e iteración | Actividad y dependencia | Estado | Evidencia y archivos | Commit o PR | Resultado | Bloqueo y próxima acción |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PCD-00 | 0 / I00–I02 | Auditar árbol, rutas y CI de main | VALIDADO | App.php, AGENTS.md, contrato V4.1 y Actions 41917262667 | 8d7ad23 | CI exitoso y validaciones estáticas locales exitosas | Reproducir runtime y verificar hosting en I06 |
| PCD-01 | 1 / CR-001 | Registrar delta y catálogo | IMPLEMENTADO | proposal.md, design.md, spec.md, sedes-iniciales.csv | Este cambio | 36 sedes y códigos validados contra catálogo versionado | Confirmar geografía de 31 sedes |
| PCD-02 | 1 / CR-001 | Construir migración, aprovisionamiento, roles, API y UX | PENDIENTE | CR001-01 a CR001-09 | — | Pendiente | Preparar migración y regresión I01/I02 con MySQL 8 |
| PCD-03 | 2 / I03 | Construir Líder Grupo Crecer | REQUIERE APROBACIÓN | decisiones-pendientes.md | — | Pendiente | E1-D02, H-23 y ficha impresa de referencia |
| PCD-04 | 3 / I04 | Consulta y edición | PENDIENTE | plan-implementacion.md | — | Pendiente | Implementar permisos, concurrencia y auditoría |
| PCD-05 | 4 / I05 | Administración y reportes | PENDIENTE | plan-implementacion.md | — | Pendiente | Completar interfaces y métricas aprobadas |
| PCD-06 | 5 / I06 | Validar integración, seguridad, carga y restore | PENDIENTE | checklist-produccion.md | — | Pendiente | Ejecutar con datos sintéticos |
| PCD-07 | 6 / I06 | Desplegar y aceptar UAT en cPanel | BLOQUEADO | checklist-produccion.md | — | Pendiente | Confirmar entorno UAT aislado, acceso y aceptación |
| PCD-08 | 7 / I06 | Desplegar producción | REQUIERE APROBACIÓN | Etapa 4 / H-40 | — | Pendiente | Cierre de hallazgos, aceptación UAT y autorización expresa |
