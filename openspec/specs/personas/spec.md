# PCD V4 — Personas y fichas

## PER-01 — Transcripción de Persona
MUST representar los campos y orden del [Excel original](../../../docs/01-analisis/fuentes/inventario-excel-original.md), tecla Enter/Tab y número impreso opcional, como prototipo vigente PCD V2.3.

## PER-02 — Incompletos
MUST guardar fichas sin campos críticos o sin número impreso; integridad técnica de usuario/presbiterio/sede no es desactivable. La definición de una ficha completamente vacía sigue pendiente **H-24**.

## PER-03 — Identidad documental H-13
MUST usar solo tipo y número. DNI confiable con 8 dígitos, C.E. confiable después de validación oficial aplicable, clave única nullable sin perder ceros. OTRO y documentos inciertos: coincidencia posible, no fusionar automáticamente. E1-D01 **APROBADA**: cuando existe Persona con identidad documental coincidente de otro presbiterio, conservar el mismo ID de Persona y adjuntar nueva ficha fuente sin sobrescribir atributos ni autor de fichas previas.
### Scenario
GIVEN DNI 00123456 y otra ficha mismo tipo/valor WHEN valida identidad THEN reconoce coincidencia documental y conserva dos fichas fuente sin sobrescritura silenciosa.

## PER-04 — Edición
MUST distinguir **consulta general** de **escritura**. DIGITADOR consulta dentro de funcionalidades permitidas y solo puede modificar fichas creadas por él. ADMIN puede corregir y queda como actor, autor original inmutable. REPORTES no edita.
### Scenario
GIVEN FICHA registrada por DIG-01 WHEN DIG-02 la consulta y trata PATCH THEN la lectura está permitida en Consulta autorizada y PATCH devuelve 403.

## PER-05 — Líder GC
MUST activar flujo GC después de persistir Persona, o desde Consulta. No cambiar Persona por registrar GC.

## PER-06 — Idempotencia
MUST retornar resultado anterior si se repite `Idempotency-Key` con mismo payload; 409 si payload difiere; transacción atomiza identidad y ficha; **el alta no genera evento de auditoría**, solo creador/fecha en ficha.

## PER-07 — Fuente estructurada
MUST conservar cada `ficha.datos_fuente_json`, incluyendo cónyuge y responsabilidades del papel sin tablas independientes; JSON validado contra estructura conocida, sin SQL arbitrario.

## PER-08 — Fechas reales
MUST rechazar 31/02/1998 (también en PHP), o permitir dejar fecha vacía y guardar incompleto. Solo DATE real o NULL.

## PER-09 — Fidelidad documental
MUST NOT afirmar detección automática de error de transcripción JUANA/Juan, JU4N4; cada presbiterio revisa papel manualmente fuera de PCD, corrige mediante edición auditada.

**BD:** persona, ficha, organizacion, catalogo, ubigeo, auditoria_evento, idempotencia.

## PER-10 — Diferenciar creación y modificación
MUST registrar `ficha.created_at` y `created_by` en INSERT de ficha, sin insertar `auditoria_evento` en esa operación. PATCH genera evento solo con los campos efectivamente diferentes, valores antes/después; si no cambia valor, no hay evento.
## PER-11 — JSON fuente sin claves arbitrarias
MUST validar `ficha.datos_fuente_json` contra [JSON Schema de Persona](../../../docs/03-base-datos/esquemas-json/ficha-persona.schema.json) y [GC](../../../docs/03-base-datos/esquemas-json/ficha-gc.schema.json) según tipo de ficha; `schema_version=1.0`, permitir NULL cuando no hay secciones, rechazar propiedades extra.


## Captura interactiva con DNI coincidente

Dado un DNI de ocho dígitos, cuando se verifica desde el formulario de alta autenticado, el sistema MUST buscar el número base y las variantes con sufijo. Si encuentra fichas de la sede activa, MUST mostrar número, nombres y apellidos, fecha de registro y código del digitador y permitir abrir cada ficha o continuar con un registro nuevo. Para otras sedes solo MUST devolver un indicador de coincidencia.

Cuando se confirma un alta independiente con DNI coincidente, el backend MUST asignar en la misma transacción el siguiente sufijo numérico `.n` y conservar la unicidad. La forma base se usa si es el primer registro. Un reintento idempotente MUST devolver el alta original. La consulta por DNI MUST incluir las variantes del número base. El alta y anexo de integraciones existentes conservan el contrato anterior de reutilización documental.

## Consulta operativa y corrección de fichas

El listado inicial MUST mostrar fichas propias del día en la hora de Lima, de más reciente a más antigua. La búsqueda MUST limitar al digitador a su sede activa y permitir consultar fichas de otros digitadores en solo lectura. La ficha MUST mostrar su entidad, número digital, fecha de registro y datos guardados.

Solo el autor digitador de la sede activa puede editar su ficha. Una corrección MUST conservar autor, sesión original, correlativo y fecha de alta. Los datos modificados MUST afectar únicamente la ficha objetivo, sin modificar datos personales compartidos. Si cambia el DNI, el servidor MUST volver a comprobar el número y asignar el sufijo correlativo según corresponda. El registro y corrección MUST verificar el DNI desde el formulario antes de guardar.
