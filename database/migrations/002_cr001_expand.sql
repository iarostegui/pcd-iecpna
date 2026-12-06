-- CR-001, expansión previa a regularización.
-- Aplicar primero en un clon de prueba con 001_initial.sql ya aplicado.
-- MySQL confirma cada ALTER por separado. El operador debe comprobar
-- el estado de ambas tablas antes de reanudar una ejecución interrumpida.
-- Las columnas permanecen anulables durante la transición. Esta expansión
-- no cambia registros, catálogos vigentes, cuentas, permisos ni sesiones.

ALTER TABLE organizacion
  ADD COLUMN ubigeo_codigo VARCHAR(6) NULL AFTER referencia,
  ADD CONSTRAINT fk_org_ubigeo
    FOREIGN KEY (ubigeo_codigo) REFERENCES ubigeo (codigo);

ALTER TABLE usuario
  ADD COLUMN sede_id BIGINT UNSIGNED NULL AFTER presbiterio_id,
  ADD CONSTRAINT fk_usuario_sede_presb
    FOREIGN KEY (sede_id, presbiterio_id)
    REFERENCES organizacion (id, padre_id),
  ADD CONSTRAINT chk_usuario_sede_contexto CHECK (
    sede_id IS NULL OR (perfil = 'DIGITADOR' AND presbiterio_id IS NOT NULL)
  );
