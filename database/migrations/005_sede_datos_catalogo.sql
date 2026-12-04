-- Datos declarados por el padrón. UBIGEO operativo y referencias manuales se conservan.
SET @pcd_sql = IF(
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE()
        AND table_name = 'organizacion' AND column_name = 'direccion_catalogo'),
    'SELECT 1',
    'ALTER TABLE organizacion
        ADD COLUMN departamento_catalogo VARCHAR(100) NULL,
        ADD COLUMN provincia_catalogo VARCHAR(100) NULL,
        ADD COLUMN distrito_catalogo VARCHAR(100) NULL,
        ADD COLUMN direccion_catalogo VARCHAR(300) NULL'
);
PREPARE pcd_stmt FROM @pcd_sql;
EXECUTE pcd_stmt;
DEALLOCATE PREPARE pcd_stmt;
