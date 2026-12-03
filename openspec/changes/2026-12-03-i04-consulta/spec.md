# Escenarios de consulta I04

- **CA-77/97 (lectura):** Dado un usuario autenticado y fichas en diferentes presbiterios, cuando consulta sin filtros, recibe la página general sin datos de geolocalización.
- **CA-78:** Dada una sede y su presbiterio, cuando se filtra por uno o ambos, las fichas corresponden al filtro. Ante una combinación incompatible se recibe 422.
- **ALC-07:** Dadas fichas registradas antes, dentro y después del intervalo consultado, cuando se ingresan fechas válidas, solo se muestran las fichas del intervalo. Una fecha imposible o un rango invertido devuelve 422.
- **CA-98 (lectura):** Dada una ficha de otro autor/presbiterio, un digitador autenticado puede consultar el detalle conforme a H-12.
