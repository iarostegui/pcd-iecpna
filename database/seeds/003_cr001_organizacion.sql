-- Catálogo CR-001 para instalación nueva con 001, 002_cr001_expand y UBIGEO.
-- Ejecutar antes del aprovisionamiento y en vez del bloque de organización
-- del seed histórico de I02. Usar el cliente mysql sin --force.
-- Una instalación histórica requiere inventario y transición independiente.
SET NAMES utf8mb4;
START TRANSACTION;

CREATE TEMPORARY TABLE cr001_presbiterios (
  codigo VARCHAR(50) PRIMARY KEY,
  nombre VARCHAR(200) NOT NULL,
  nombre_norm VARCHAR(200) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO cr001_presbiterios VALUES
  ('LIM', 'Lima', 'LIMA'),
  ('LAL', 'La Libertad', 'LA LIBERTAD'),
  ('NAC', 'Nacional', 'NACIONAL');

CREATE TEMPORARY TABLE cr001_sedes (
  presbiterio_codigo VARCHAR(50) NOT NULL,
  codigo VARCHAR(50) PRIMARY KEY,
  nombre VARCHAR(200) NOT NULL,
  nombre_norm VARCHAR(200) NOT NULL,
  ubigeo_codigo VARCHAR(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO cr001_sedes VALUES
  ('LIM', 'LIM-S001', 'LURIN', 'LURIN', '15'),
  ('LIM', 'LIM-S002', 'ALICIA ALARCON', 'ALICIA ALARCON', '15'),
  ('LIM', 'LIM-S003', 'SAN HILARION', 'SAN HILARION', '15'),
  ('LIM', 'LIM-S004', 'JUAN PABLO II', 'JUAN PABLO II', '15'),
  ('LIM', 'LIM-S005', 'LOS CEDROS', 'LOS CEDROS', '15'),
  ('LIM', 'LIM-S006', 'PACHACAMAC', 'PACHACAMAC', '15'),
  ('LIM', 'LIM-S007', 'SANTA ELIZABETH 1', 'SANTA ELIZABETH 1', '15'),
  ('LIM', 'LIM-S008', 'HUERTOS DE LURIN', 'HUERTOS DE LURIN', '15'),
  ('LIM', 'LIM-S009', 'GUAYABO', 'GUAYABO', '15'),
  ('LIM', 'LIM-S010', 'LOS ANGELES', 'LOS ANGELES', '15'),
  ('LIM', 'LIM-S011', 'CUCUYA', 'CUCUYA', '15'),
  ('LIM', 'LIM-S012', 'SANTUARIO', 'SANTUARIO', '15'),
  ('LIM', 'LIM-S013', 'SANTA ELIZABETH 2', 'SANTA ELIZABETH 2', '15'),
  ('LIM', 'LIM-S014', 'LOS OLIVOS', 'LOS OLIVOS', '15'),
  ('LIM', 'LIM-S015', 'CALLAO', 'CALLAO', '07'),
  ('LIM', 'LIM-S016', 'LOS INDUSTRIALES', 'LOS INDUSTRIALES', '15'),
  ('LIM', 'LIM-S017', 'PUENTE LURIN', 'PUENTE LURIN', '15'),
  ('NAC', 'NAC-S018', 'ANCHORCO', 'ANCHORCO', '06'),
  ('NAC', 'NAC-S019', 'HUALCARA', 'HUALCARA', '1505'),
  ('NAC', 'NAC-S020', 'ICA', 'ICA', '11'),
  ('NAC', 'NAC-S021', 'CHIMBOTE', 'CHIMBOTE', '02'),
  ('NAC', 'NAC-S022', 'ANDAMARCA', 'ANDAMARCA', '05'),
  ('LAL', 'LAL-S023', 'MIGUEL GRAU', 'MIGUEL GRAU', '13'),
  ('LAL', 'LAL-S024', 'KUMAMOTO', 'KUMAMOTO', '13'),
  ('LAL', 'LAL-S025', 'VICTOR RAÚL 2', 'VICTOR RAUL 2', '13'),
  ('LAL', 'LAL-S026', 'VICTOR RAÚL 3', 'VICTOR RAUL 3', '13'),
  ('LAL', 'LAL-S027', 'SAN PABLO', 'SAN PABLO', '13'),
  ('LAL', 'LAL-S028', 'SANTA VERÓNICA', 'SANTA VERONICA', '13'),
  ('LAL', 'LAL-S029', 'EL MILAGRO', 'EL MILAGRO', '13'),
  ('LAL', 'LAL-S030', 'PESQUEDA', 'PESQUEDA', '13'),
  ('LAL', 'LAL-S031', 'SANTO DOMINGO', 'SANTO DOMINGO', '13'),
  ('LAL', 'LAL-S032', 'VIRU', 'VIRU', '13'),
  ('LAL', 'LAL-S033', 'HUALASGOSDAY', 'HUALASGOSDAY', '13'),
  ('LAL', 'LAL-S034', 'ADAUMAS', 'ADAUMAS', '13'),
  ('LAL', 'LAL-S035', 'EL OLIVO', 'EL OLIVO', '13'),
  ('LAL', 'LAL-S036', 'MALLAN', 'MALLAN', '13');

CREATE TEMPORARY TABLE cr001_precondicion (
  valido TINYINT PRIMARY KEY
) ENGINE=InnoDB;
INSERT INTO cr001_precondicion VALUES (0);

-- Rechazar catálogos ajenos o registros alterados. Las coincidencias exactas
-- permiten reejecutar tras una instalación satisfactoria sin crear duplicados.
-- Un catálogo inesperado produce 0 y aborta por clave primaria duplicada.
INSERT INTO cr001_precondicion
SELECT NOT EXISTS (
  SELECT 1
  FROM organizacion o
  LEFT JOIN organizacion padre ON padre.id = o.padre_id
  LEFT JOIN cr001_presbiterios p ON p.codigo = o.codigo
  LEFT JOIN cr001_sedes s ON s.codigo = o.codigo
  WHERE o.activo <> 1 OR CASE o.tipo
    WHEN 'PRESBITERIO' THEN
      p.codigo IS NULL OR o.nombre <> p.nombre OR o.nombre_norm <> p.nombre_norm
      OR o.ubigeo_codigo IS NOT NULL
    WHEN 'SEDE' THEN
      s.codigo IS NULL OR NOT (padre.codigo <=> s.presbiterio_codigo)
      OR o.nombre <> s.nombre OR o.nombre_norm <> s.nombre_norm
      OR NOT (o.ubigeo_codigo <=> s.ubigeo_codigo)
  END
);

INSERT INTO organizacion (tipo, codigo, nombre, nombre_norm)
SELECT 'PRESBITERIO', p.codigo, p.nombre, p.nombre_norm
FROM cr001_presbiterios p
LEFT JOIN organizacion o ON o.codigo = p.codigo
WHERE o.id IS NULL;

INSERT INTO organizacion (tipo, padre_id, codigo, nombre, nombre_norm, ubigeo_codigo)
SELECT 'SEDE', padre.id, s.codigo, s.nombre, s.nombre_norm, s.ubigeo_codigo
FROM cr001_sedes s
JOIN organizacion padre ON padre.codigo = s.presbiterio_codigo AND padre.tipo = 'PRESBITERIO'
LEFT JOIN organizacion o ON o.codigo = s.codigo
WHERE o.id IS NULL;

DROP TEMPORARY TABLE cr001_precondicion, cr001_sedes, cr001_presbiterios;
COMMIT;
