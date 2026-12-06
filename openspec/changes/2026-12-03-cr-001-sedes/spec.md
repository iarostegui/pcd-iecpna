# Escenarios CR-001

| ID | Given | When | Then |
| --- | --- | --- | --- |
| CR001-01 | Instalación con catálogo geográfico validado | Se carga el catálogo inicial dos veces | Se obtienen LIM 17, LAL 14 y NAC 5, cinco digitadores por sede, 180 digitadores y dos cuentas nacionales, sin duplicados |
| CR001-02 | Un DIGITADOR vigente con una sede | Inicia sesión y guarda una ficha | La sede se deriva de la cuenta y queda en la ficha |
| CR001-03 | Un DIGITADOR autenticado | Intenta cambiar sede/presbiterio o enviar una sede ajena al guardar | Se rechaza la operación y no se modifica el contexto ni se guarda una ficha ajena |
| CR001-04 | Un ADMIN con contexto válido y UBIGEO existente | Crea una nueva sede | Se confirman una sede, cinco cuentas y un evento auditable de forma atómica |
| CR001-05 | Una solicitud de alta ya completada | Se repite la clave con el mismo cuerpo o con otro | El mismo cuerpo retorna el resultado previo y un cuerpo distinto retorna 409 |
| CR001-06 | Alta en curso | Falla una inserción o dos solicitudes concurrentes compiten por la misma sede | Se revierte la operación fallida y solo se conserva el juego completo de la ganadora |
| CR001-07 | Un DIGITADOR o REPORTES autenticado | Intenta crear una sede | Se devuelve 403 y no se aprovisiona ninguna cuenta |
| CR001-08 | Fichas históricas y cuentas anteriores | Se aplica la transición | Se conservan fichas, referencias y autores originales |
| CR001-09 | Un usuario con acceso nacional de lectura | Consulta una sede distinta e intenta editar sin permiso de autoría | Conserva el acceso de lectura aprobado y se rechaza la edición sin permiso |
