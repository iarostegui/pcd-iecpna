# Diseño
Grid fluido con tamaños según el campo. La API aplica una fecha de corte civil de Lima. El navegador valida fechas nativas y conserva el formulario ante errores. Auditoría histórica de solo lectura.

La captura de Persona (ALC-03 y ALC-07) reutiliza la búsqueda de coincidencias por los ocho dígitos base. El vínculo explícito envía el ID de ficha coincidente a la misma ruta de registro. El backend comprueba sede, presbiterio, vigencia y DNI en la transacción. La identidad permanece en el consolidado original y el snapshot conserva los datos de la nueva captura.
