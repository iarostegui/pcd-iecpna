-- Ampliación aditiva. Los registros históricos conservan NULL.
SET @pcd_ficha_sesion_sql = IF(
    EXISTS (
        SELECT 1 FROM information_schema.referential_constraints
        WHERE constraint_schema = DATABASE()
          AND table_name = 'ficha'
          AND constraint_name = 'fk_ficha_sesion_origen'
    ),
    'SELECT 1',
    'ALTER TABLE ficha
        ADD COLUMN sesion_origen_id BIGINT UNSIGNED NULL,
        ADD CONSTRAINT fk_ficha_sesion_origen
            FOREIGN KEY (sesion_origen_id) REFERENCES sesion(id) ON DELETE RESTRICT'
);
PREPARE pcd_ficha_sesion_stmt FROM @pcd_ficha_sesion_sql;
EXECUTE pcd_ficha_sesion_stmt;
DEALLOCATE PREPARE pcd_ficha_sesion_stmt;
