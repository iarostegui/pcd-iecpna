-- Las fichas existentes permanecen activas y conservan los datos consolidados.
SET @pcd_sql = IF(
    EXISTS (SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'ficha' AND column_name = 'anulada_at'),
    'SELECT 1',
    'ALTER TABLE ficha ADD COLUMN anulada_at DATETIME(6) NULL, ADD COLUMN persona_capturada_json JSON NULL'
);
PREPARE pcd_stmt FROM @pcd_sql;
EXECUTE pcd_stmt;
DEALLOCATE PREPARE pcd_stmt;
