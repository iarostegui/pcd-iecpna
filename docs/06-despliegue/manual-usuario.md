# Manual de usuario para validación local de PCD

Usa cuentas y fichas sintéticas en la aplicación local. Los pasos corresponden a las funciones de captura, consulta y avance disponibles en las ramas de validación.

## Ingresar y capturar como digitador

1. Selecciona el presbiterio e ingresa con el código y la clave asignados. Verifica la sede fija en **Contexto operativo**.
2. En **Ficha Persona**, transcribe la ficha de papel ficticia. Ingresa los nombres y los dos apellidos, tipo y número de documento y teléfono. El número de la ficha impresa es opcional.
3. Guarda y verifica el número de registro. Ante una fecha imposible, corrige el dato o deja el campo opcional vacío.
4. Para **Ficha Líder de Grupo Crecer**, busca por tipo y número de documento. Si la Persona aún no existe, registra primero su ficha Persona.
5. Si el grupo ya existe, verifica el grupo y su líder antes de guardar. Completa la capacidad y el número aproximado de integrantes cuando la ficha indique esos datos.
6. La solicitud de ubicación es opcional y se presenta una vez por sesión. Puedes continuar aunque la deniegues.

## Consultar y corregir una ficha

En **Consulta de fichas Persona**, presiona **Consultar** para ver resultados o filtra por presbiterio, sede, digitador y fechas de digitación. Puedes buscar por tipo y número de documento, por nombre o apellidos, o por el número impreso de la ficha. Los criterios se combinan con los filtros elegidos. Usa **Anterior** y **Siguiente** para navegar. Selecciona **Ver ficha** para consultar su versión, fecha en papel y observaciones.

En una ficha que te pertenece, usa **Corregir observaciones** y guarda. ADMIN puede corregir observaciones con su propia cuenta y el registro conserva el autor original. Si otro usuario actualizó la ficha durante la edición, vuelve a abrir el detalle y revisa la última versión antes de guardar.

## Ver avance como ADMIN o REPORTES

Selecciona los filtros de **Avance por presbiterio y sede** y pulsa **Consultar avance**. Para cada sede con movimientos se muestran altas de Persona, altas de GC, correcciones, la última alta y el código de su digitador. Las correcciones se atribuyen al usuario que las ejecutó. Las fechas y horas operativas del informe se expresan en UTC.

## Crear una sede como ADMIN

Desde el selector de contexto, elige el presbiterio y abre **Crear sede**. Indica el nombre y un UBIGEO del catálogo. Al confirmar, verifica que la sede aparezca en el presbiterio elegido. La creación aprovisiona cinco cuentas inicialmente inactivas. La administración de su activación es parte del trabajo pendiente de I05.
