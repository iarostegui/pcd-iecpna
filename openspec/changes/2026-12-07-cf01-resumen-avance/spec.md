# Escenarios

- Dado ADMIN o REPORTES con sesión, cuando consulta CF-01, entonces recibe agregados y puede filtrar por presbiterio y sede. DIGITADOR recibe 403 y una sesión ausente recibe 401.
- Dada una Persona con varias fichas vinculadas en una sede, cuando se consulta el volumen, entonces se cuenta una Persona. Un líder GC de esa Persona es un indicador del mismo universo.
- Dadas sedes sin registro y sedes cuya última actividad ocurrió hace 13 y 14 días de Lima, cuando se consulta el ranking, sus estados son respectivamente No empieza, Registrando y Paralizada.
- Dado un alcance filtrado, al consultar tarjetas, tablas y gráficos, estos usan las mismas sedes y las mismas fechas de corte. Resultados sin datos muestran ceros y mensajes accesibles.
