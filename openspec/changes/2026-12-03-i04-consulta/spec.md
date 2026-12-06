# Escenarios de consulta I04

- **CA-77/97 (lectura):** Dado un usuario autenticado y fichas en diferentes presbiterios, cuando consulta sin filtros, recibe la página general sin datos de geolocalización.
- **CA-78:** Dada una sede y su presbiterio, cuando se filtra por uno o ambos, las fichas corresponden al filtro. Ante una combinación incompatible se recibe 422.
- **ALC-07:** Dadas fichas registradas antes, dentro y después del intervalo consultado, cuando se ingresan fechas válidas, solo se muestran las fichas del intervalo. Una fecha imposible o un rango invertido devuelve 422.
- **CA-98 (lectura):** Dada una ficha de otro autor/presbiterio, un digitador autenticado puede consultar el detalle conforme a H-12.

## Edición de ficha Persona

- **CA-54:** Dada una ficha Persona propia, DIGITADOR puede corregir su fuente u observaciones con la versión vigente, conservando la Persona vinculada y el autor original.
- **CA-98:** Dada una ficha ajena accesible en consulta, DIGITADOR recibe 403 si intenta cambiarla. ADMIN puede editar y REPORTES solo lee.
- **PER-10:** Ante cambios efectivos se incrementa una versión y se auditan campos diferentes en la misma transacción. Reenviar los mismos datos con versión actual conserva la versión. Una versión obsoleta devuelve 409.
- **REP-04:** Con perfil REPORTES, la consulta operacional nominativa de personas, fichas y verificación para captura de grupos devuelve 403. Los permisos de los informes nacionales se aplican en I05.
- **ALC-07 (búsqueda):** Dado un usuario habilitado para consulta operacional, al buscar por documento, nombre o número impreso, obtiene solo coincidencias que también cumplen los demás filtros de la petición. Un documento incompleto devuelve 422 y REPORTES recibe 403.
