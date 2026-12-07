<?php

declare(strict_types=1);

namespace Pcd\Service;

use DateTimeImmutable;
use DateTimeZone;
use PDO;
use Pcd\Config\Env;

final class ResumenAvanceService
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function summary(?DateTimeImmutable $now = null): array
    {
        $lima = new DateTimeZone('America/Lima');
        $day = ($now ?? new DateTimeImmutable('now', $lima))->setTimezone($lima)->setTime(0, 0);
        $today = $day->format('Y-m-d');
        $start = $day->modify('-13 days')->format('Y-m-d');
        $week = $day->modify('-6 days')->format('Y-m-d');

        $assignedSite = Env::bool('PCD_CR001_ENABLED', false) ? 'u.sede_id' : 'NULL';

        $query = $this->pdo->prepare(
            "WITH corte AS (
                SELECT CAST(? AS DATE) AS hoy, CAST(? AS DATE) AS inicio, CAST(? AS DATE) AS semana
            ), capturas AS (
                SELECT f.id, f.sede_id, f.persona_id, f.tipo_ficha, f.created_by, f.sesion_origen_id, DATE(CONVERT_TZ(f.created_at, '+00:00', '-05:00')) AS dia
                  FROM ficha f CROSS JOIN corte
                 WHERE f.anulada_at IS NULL
                   AND f.created_at < CONVERT_TZ(DATE_ADD(corte.hoy, INTERVAL 1 DAY), '-05:00', '+00:00')
            ), personas AS (
                SELECT sede_id, persona_id, MIN(dia) AS primera, MAX(dia) AS ultima
                  FROM capturas WHERE tipo_ficha = 'PERSONA' GROUP BY sede_id, persona_id
            ), lideres AS (
                SELECT c.sede_id, c.persona_id, MIN(c.dia) AS primera, MAX(c.dia) AS ultima
                  FROM capturas c JOIN grupo_crecer g ON g.ficha_id = c.id
                  JOIN personas p ON p.sede_id = c.sede_id AND p.persona_id = c.persona_id
                 WHERE c.tipo_ficha = 'GC' GROUP BY c.sede_id, c.persona_id
            ), altas AS (
                SELECT sede_id, primera AS dia, 1 AS persona, 0 AS lider FROM personas
                UNION ALL
                SELECT sede_id, primera, 0, 1 FROM lideres
            ), serie AS (
                SELECT sede_id, dia, SUM(persona) AS personas, SUM(lider) AS lideres
                  FROM altas CROSS JOIN corte WHERE dia >= corte.inicio GROUP BY sede_id, dia
            ), series AS (
                SELECT sede_id, JSON_OBJECTAGG(dia, JSON_ARRAY(personas, lideres)) AS dias
                  FROM serie GROUP BY sede_id
            ), total_personas AS (
                SELECT sede_id, COUNT(*) AS personas, MIN(primera) AS primera_persona, MAX(ultima) AS ultima_persona
                  FROM personas GROUP BY sede_id
            ), total_lideres AS (
                SELECT sede_id, COUNT(*) AS lideres, MAX(ultima) AS ultimo_lider
                  FROM lideres GROUP BY sede_id
            ), actividad AS (
                SELECT c.sede_id,
                       COUNT(DISTINCT CASE WHEN c.tipo_ficha = 'PERSONA' THEN c.dia END) AS dias_actividad,
                       COUNT(DISTINCT CASE WHEN c.tipo_ficha = 'PERSONA' AND c.dia = corte.hoy THEN c.id END) > 0 AS participa_hoy,
                       COUNT(DISTINCT CASE WHEN u.perfil = 'DIGITADOR' AND c.dia = corte.hoy THEN u.id END) AS digitadores_hoy,
                       COUNT(DISTINCT CASE WHEN u.perfil = 'DIGITADOR' AND c.dia >= corte.semana THEN u.id END) AS digitadores_semana,
                       COUNT(DISTINCT CASE WHEN c.tipo_ficha = 'PERSONA' AND COALESCE(se.geo_estado, '') <> 'OK'
                             THEN c.persona_id END) AS sin_geo
                  FROM capturas c JOIN usuario u ON u.id = c.created_by
                  LEFT JOIN sesion se ON se.id = c.sesion_origen_id CROSS JOIN corte
                 GROUP BY c.sede_id
            ), cuentas AS (
                SELECT $assignedSite AS sede_id, COUNT(*) AS asignados,
                       SUM(NOT EXISTS (SELECT 1 FROM capturas c WHERE c.created_by = u.id AND c.sede_id = $assignedSite)) AS nunca
                  FROM usuario u WHERE u.activo = 1 AND u.perfil = 'DIGITADOR' AND $assignedSite IS NOT NULL
                 GROUP BY $assignedSite
            ), bases_dni AS (
                SELECT p.sede_id, LEFT(i.numero_documento_norm, 8) AS base_dni
                  FROM personas p JOIN persona i ON i.id = p.persona_id
                 WHERE i.tipo_documento = 'DNI' AND i.numero_documento_norm REGEXP '^[0-9]{8}([.][0-9]+)?$'
                 GROUP BY p.sede_id, LEFT(i.numero_documento_norm, 8) HAVING COUNT(*) > 1
            ), calidad AS (
                SELECT sede_id, COUNT(*) AS dni_duplicados FROM bases_dni GROUP BY sede_id
            )
            SELECT s.id AS sede_id, s.nombre AS sede, p.id AS presbiterio_id, p.nombre AS presbiterio,
                   p.codigo AS presbiterio_codigo, COALESCE(tp.personas, 0) AS personas,
                   COALESCE(tl.lideres, 0) AS lideres, tp.primera_persona, tp.ultima_persona, tl.ultimo_lider,
                   COALESCE(a.dias_actividad, 0) AS dias_actividad, COALESCE(a.participa_hoy, 0) AS participa_hoy,
                   COALESCE(a.digitadores_hoy, 0) AS digitadores_hoy,
                   COALESCE(a.digitadores_semana, 0) AS digitadores_semana,
                   COALESCE(a.sin_geo, 0) AS sin_geo,
                   COALESCE(u.asignados, 0) AS asignados, COALESCE(u.nunca, 0) AS nunca,
                   COALESCE(c.dni_duplicados, 0) AS dni_duplicados, se.dias
              FROM organizacion s JOIN organizacion p ON p.id = s.padre_id AND p.tipo = 'PRESBITERIO'
              LEFT JOIN total_personas tp ON tp.sede_id = s.id
              LEFT JOIN total_lideres tl ON tl.sede_id = s.id
              LEFT JOIN actividad a ON a.sede_id = s.id
              LEFT JOIN cuentas u ON u.sede_id = s.id
              LEFT JOIN calidad c ON c.sede_id = s.id
              LEFT JOIN series se ON se.sede_id = s.id
             WHERE s.tipo = 'SEDE' AND s.activo = 1 AND p.activo = 1
             ORDER BY p.nombre, s.nombre, s.id"
        );
        $query->execute([$today, $start, $week]);
        $rows = $query->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$row) {
            foreach (['sede_id', 'presbiterio_id', 'personas', 'lideres', 'dias_actividad', 'participa_hoy',
                'digitadores_hoy', 'digitadores_semana', 'sin_geo', 'asignados', 'nunca', 'dni_duplicados'] as $key) {
                $row[$key] = (int) $row[$key];
            }
            $row['dias'] = $row['dias'] === null ? (object) [] : json_decode($row['dias'], false, 512, JSON_THROW_ON_ERROR);
        }
        unset($row);

        return ['hoy' => $today, 'filas' => $rows];
    }
}
