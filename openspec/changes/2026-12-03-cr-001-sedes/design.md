# Diseño CR-001

## Datos y transición

Añadir `organizacion.ubigeo_codigo` con FK a `ubigeo.codigo` y `usuario.sede_id` con integridad respecto al presbiterio padre. Verificar por tipo que el destino es una sede. Una sede activa requiere UBIGEO y un DIGITADOR activo requiere sede válida. ADMIN y REPORTES conservan alcance nacional. Aplicar el cambio en dos fases, primero columnas compatibles y después regularización y restricciones. Inventariar referencias y coincidencias antes de desactivar catálogos y cuentas anteriores, conservar IDs y revocar sesiones cuyos permisos cambien. Toda coincidencia ambigua requiere decisión antes de migrar.

## API, sesión y UX

Reutilizar autenticación, catálogos y controles CSRF. El login DIGITADOR fija el contexto desde su cuenta y rechaza asignación ausente o inactiva. Toda escritura de fichas valida la sede efectiva contra la asignación vigente. Rechazar cambios de sede por DIGITADOR y conservar el selector ADMIN. Retirar del flujo DIGITADOR el selector y el formulario de alta. Mostrar sede asignada como dato de sesión. La consulta nacional sigue las reglas de lectura aprobadas.

## Alta y cuentas

Incluir UBIGEO válido en el cuerpo de alta y en el hash idempotente junto con el presbiterio efectivo. Autorizar al ADMIN en backend. Insertar sede, cinco cuentas, auditoría y respuesta idempotente en la misma transacción. Usar restricciones únicas de sede y de código de cuenta. Reintentar una clave ya completada devuelve la respuesta original, mientras un cuerpo distinto produce 409. Ante colisión concurrente, recuperar la respuesta persistida después de revertir la transacción perdedora.

Para sedes iniciales se propone el código `<presbiterio>-S<orden fuente de tres dígitos>`. Para altas posteriores se reservará un prefijo distinto con identidad persistente de sede. Los cinco usuarios usan el sufijo `-DIG-01` a `-DIG-05` y caben en usuario.codigo VARCHAR(80). Aprovisionar credenciales individuales mediante el flujo administrativo seguro, manteniendo las cuentas inhabilitadas hasta que se entregue y active la credencial. Excluir secretos de auditoría, respuesta idempotente, exportaciones y Git.

## Delta físico de la expansión 002

```mermaid
erDiagram
    ORGANIZACION |o--o{ ORGANIZACION : agrupa
    UBIGEO |o--o{ ORGANIZACION : ubica
    ORGANIZACION |o--o{ USUARIO : asigna
    ORGANIZACION {
        bigint id PK
        bigint padre_id FK
        varchar ubigeo_codigo FK
    }
    UBIGEO {
        varchar codigo PK
    }
    USUARIO {
        bigint id PK
        bigint presbiterio_id FK
        bigint sede_id FK
    }
```

| Campo | Tipo | Nulabilidad en 002 | Integridad |
| --- | --- | --- | --- |
| `organizacion.ubigeo_codigo` | VARCHAR(6) | Permite NULL | FK a `ubigeo.codigo`; admite la jerarquía de 2, 4 o 6 caracteres del catálogo. |
| `usuario.sede_id` | BIGINT UNSIGNED | Permite NULL | FK compuesta `(sede_id, presbiterio_id)` a `organizacion(id, padre_id)`; un valor exige perfil DIGITADOR y presbiterio. |

La etapa de corte debe hacer cumplir la presencia de UBIGEO para sedes activas y de sede para digitadores activos. Las cuentas nacionales mantienen sede nula.
