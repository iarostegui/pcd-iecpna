-- Fuente: Copia de LISTA EXACTA-2.docx, aprobada para actualizar el catálogo CR-001.
-- NAC-S021: la fuente dice SAN ISIDRO y PCD conserva CHIMBOTE. Pendiente de conciliación.
-- Requiere 005_sede_datos_catalogo y las sedes existentes. Ejecutar sin --force.
SET NAMES utf8mb4;
START TRANSACTION;

CREATE TEMPORARY TABLE pcd_datos_sede (
    codigo VARCHAR(50) PRIMARY KEY,
    presbiterio VARCHAR(50) NOT NULL,
    sede VARCHAR(200) NOT NULL,
    departamento VARCHAR(100) NOT NULL,
    provincia VARCHAR(100) NULL,
    distrito VARCHAR(100) NULL,
    direccion VARCHAR(300) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO pcd_datos_sede VALUES
    ('LIM-S001', 'LIM', 'LURIN', 'Lima', 'Lima', 'Lurín', 'Prolongación Jr. Unión Mz. C Lote  17'),
    ('LIM-S002', 'LIM', 'ALICIA ALARCON', 'Lima', 'Lima', 'S. M. de Porres', 'Jr Alicia Alarcón 376  S M Porres'),
    ('LIM-S003', 'LIM', 'SAN HILARION', 'Lima', 'Lima', 'S. J. de Lurigancho', 'Calle Los Asbestos 280 S J lurigancho'),
    ('LIM-S004', 'LIM', 'JUAN PABLO II', 'Lima', 'Lima', 'S. J. de Lurigancho', 'Mz.  N 9 - LOTE 5 AH Juan Pablo II'),
    ('LIM-S005', 'LIM', 'LOS CEDROS', 'Callao', 'Callao', 'Ventanilla', 'Mz. C1 – lote 3,4,5 1er sector AH. Los Cedros'),
    ('LIM-S006', 'LIM', 'PACHACAMAC', 'Lima', 'Lima', 'Pachacamac', 'Jr Olivos 380 Pachacamac'),
    ('LIM-S007', 'LIM', 'SANTA ELIZABETH 1', 'Lima', 'Lima', 'S. J. de Lurigancho', 'Av. Próceres de la Independencia # 2410'),
    ('LIM-S008', 'LIM', 'HUERTOS DE LURIN', 'Lima', 'Lima', 'Lurín', 'Antigua Panam. Sur km.32.50 Paradero Pozo'),
    ('LIM-S009', 'LIM', 'GUAYABO', 'Lima', 'Lima', 'Pachacamac', 'Mz S lote 1. Av. San Juan – Centro Poblado Guayabo'),
    ('LIM-S010', 'LIM', 'LOS ANGELES', 'Lima', 'Lima', 'Pachacamac', 'Mz A- lt- 20 – Urb. Los Angeles'),
    ('LIM-S011', 'LIM', 'CUCUYA', 'Lima', 'Lima', 'Pachacamac', 'Villa Jardín s/n Refer. 1 cuadra de Paradero 190'),
    ('LIM-S012', 'LIM', 'SANTUARIO', 'Lima', 'Lima', 'S. M. de Porres', 'Av. Central 198 S M de Porres'),
    ('LIM-S013', 'LIM', 'SANTA ELIZABETH 2', 'Lima', 'Lima', 'S. J. de Lurigancho', 'Jr Marte 2525 Urb. Santa Elizabeth'),
    ('LIM-S014', 'LIM', 'LOS OLIVOS', 'Lima', 'Lima', 'S. M. de Porres', 'Urb. Hijos de Taurija Mz. D – LT.15'),
    ('LIM-S015', 'LIM', 'CALLAO', 'Callao', 'Callao', 'Callao', 'Calle Sexta N 242 Urb. Chacaritas'),
    ('LIM-S016', 'LIM', 'LOS INDUSTRIALES', 'Lima', 'Lima', 'S. J. de Lurigancho', 'Av. Las Maquinarias Mz. Ct3 lt. 3 - Jicamarca'),
    ('LIM-S017', 'LIM', 'PUENTE LURIN', 'Lima', 'Lima', 'Pachacamac', 'Valle las Palmas Mz. H3 lt. 3 – AH. Julio C. Tello'),
    ('NAC-S018', 'NAC', 'ANCHORCO', 'Cajamarca', 'Celendín', NULL, 's/n'),
    ('NAC-S019', 'NAC', 'HUALCARA', 'Lima', 'Lima', 'San Vicente', 'Mz. E -LT. 4 Y 10 -AH. Nuevo Hualcará'),
    ('NAC-S020', 'NAC', 'ICA', 'Ica', 'Ica', 'Ica', 'Mz. G lt. 13 AH. Santa Rosa de Lima'),
    ('NAC-S022', 'NAC', 'ANDAMARCA', 'Ayacucho', 'Lucanas', 'Carmen Salcedo', 'Jr Grau – Mz. 47 , lt. 2 - Andamarca.'),
    ('LAL-S023', 'LAL', 'MIGUEL GRAU', 'La Libertad', 'Trujillo', 'El Porvenir', 'Jr Capirona 2201'),
    ('LAL-S024', 'LAL', 'KUMAMOTO', 'La Libertad', 'Trujillo', 'El Porvenir', 'Mz. F Lt. 4 AH. Kumamoto'),
    ('LAL-S025', 'LAL', 'VICTOR RAÚL 2', 'La Libertad', 'Trujillo', 'El Porvenir', 'Víctor Raúl II Etapa – Mz. 2 lt.7 y 8.'),
    ('LAL-S026', 'LAL', 'VICTOR RAÚL 3', 'La Libertad', 'Trujillo', 'El Porvenir', 'Víctor Raúl III Etapa - Mz. L lte. 32 y 33'),
    ('LAL-S027', 'LAL', 'SAN PABLO', 'La Libertad', 'Trujillo', 'La Esperanza', 'Calle San Pablo 689 – (pasaje La Esperanza)'),
    ('LAL-S028', 'LAL', 'SANTA VERÓNICA', 'La Libertad', 'Trujillo', 'La Esperanza', 'Jr. Los Laureles n 715 – Urb. Sta. Verónica'),
    ('LAL-S029', 'LAL', 'EL MILAGRO', 'La Libertad', 'Trujillo', 'Huanchaco', 'Mz. 18 LT.20 Jr. Alfonso Ugarte'),
    ('LAL-S030', 'LAL', 'PESQUEDA', 'La Libertad', 'Trujillo', 'Pesqueda', 'Mz. 21 lote 4 pasaje José Carlos Marietegui'),
    ('LAL-S031', 'LAL', 'SANTO DOMINGO', 'La Libertad', 'Trujillo', 'Laredo', 'Calle Ricardo Palma s/n.'),
    ('LAL-S032', 'LAL', 'VIRU', 'La Libertad', 'Virú', 'Virú', 'Víctor Raúl Mz, I lote 1'),
    ('LAL-S033', 'LAL', 'HUALASGOSDAY', 'La Libertad', 'Sánchez Carrión', 'Sanagorán', NULL),
    ('LAL-S034', 'LAL', 'ADAUMAS', 'La Libertad', 'Sánchez Carrión', 'Huamachuco', NULL),
    ('LAL-S035', 'LAL', 'EL OLIVO', 'La Libertad', 'Sánchez Carrión', 'Huamachuco', NULL),
    ('LAL-S036', 'LAL', 'MALLAN', 'La Libertad', 'Sánchez Carrión', 'Huamachuco', NULL);

-- Si falta una sede o cambió su identidad, abortar antes de actualizar.
CREATE TEMPORARY TABLE pcd_guardia_sedes (valido TINYINT PRIMARY KEY) ENGINE=InnoDB;
INSERT INTO pcd_guardia_sedes VALUES (0);
INSERT INTO pcd_guardia_sedes
SELECT COUNT(*) = 35
FROM pcd_datos_sede d
JOIN organizacion s ON s.codigo = d.codigo AND s.tipo = 'SEDE'
    AND BINARY s.nombre = BINARY d.sede
JOIN organizacion p ON p.id = s.padre_id AND p.tipo = 'PRESBITERIO' AND p.codigo = d.presbiterio;

UPDATE organizacion s
JOIN pcd_datos_sede d ON d.codigo = s.codigo AND s.tipo = 'SEDE' AND BINARY s.nombre = BINARY d.sede
JOIN organizacion p ON p.id = s.padre_id AND p.codigo = d.presbiterio AND p.tipo = 'PRESBITERIO'
SET s.departamento_catalogo = d.departamento, s.provincia_catalogo = d.provincia,
    s.distrito_catalogo = d.distrito, s.direccion_catalogo = d.direccion
WHERE NOT ((BINARY s.departamento_catalogo <=> BINARY d.departamento) AND (BINARY s.provincia_catalogo <=> BINARY d.provincia)
    AND (BINARY s.distrito_catalogo <=> BINARY d.distrito) AND (BINARY s.direccion_catalogo <=> BINARY d.direccion));

DROP TEMPORARY TABLE pcd_guardia_sedes, pcd_datos_sede;
COMMIT;
