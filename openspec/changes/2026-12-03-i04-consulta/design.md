# Diseño

Reutilizar GET /personas de I02 y el cliente API autenticado. Filtrar fechas de digitación sobre ficha.created_at en UTC, con límite final inclusivo por día. Validar que sede y presbiterio combinados correspondan a la misma organización. La consulta general abarca los perfiles con sesión vigente. Autorización de lectura y de edición se aplican de forma independiente. La vista consulta usa el listado mínimo y puede abrir el detalle de la ficha. Sin cambios de esquema.

PATCH /fichas/{id} bloquea la fila Persona durante la validación de autoría y versión, reutiliza la validación de datos fuente, compara JSON canónico y registra la auditoría con autoría de sesión. El detalle habilita la corrección de observaciones cuando el servidor informa permiso.
