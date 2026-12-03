<?php

declare(strict_types=1);

namespace Pcd\Service;

use Pcd\Support\Validation;
use PDO;

final class AvanceService
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function summary(array $query): array
    {
        foreach (['incompleta', 'posible_duplicado'] as $qualityFilter) {
            if (array_key_exists($qualityFilter, $query)) {
                throw Validation::invalid($qualityFilter, 'El filtro de calidad requiere el informe de calidad.');
            }
        }
        $start = Validation::optionalDate($query, 'desde');
        $end = Validation::optionalDate($query, 'hasta');
        if ($start !== null && $end !== null && $start > $end) {
            throw Validation::invalid('hasta', 'La fecha final debe ser igual o posterior a la inicial.');
        }

        $clauses = [];
        $params = [];
        foreach (['presbiterio_id', 'sede_id', 'digitador_id'] as $filter) {
            if (isset($query[$filter])) {
                $column = $filter === 'digitador_id' ? 'actor_id' : $filter;
                $clauses[] = "$column = ?";
                $params[] = Validation::requiredInt($query, $filter);
            }
        }
        if ($start !== null) {
            $clauses[] = 'ocurrio_en >= ?';
            $params[] = $start->format('Y-m-d');
        }
        if ($end !== null) {
            $clauses[] = 'ocurrio_en <= ?';
            $params[] = $end->format('Y-m-d') . ' 23:59:59.999999';
        }
        $where = $clauses === [] ? '1 = 1' : implode(' AND ', $clauses);

        $statement = $this->pdo->prepare(
            "WITH movimientos AS (
                SELECT f.presbiterio_id, f.sede_id, f.id, f.tipo_ficha, f.created_by AS actor_id,
                       u.codigo AS actor_codigo, f.created_at AS ocurrio_en, 0 AS es_correccion
                  FROM ficha f JOIN usuario u ON u.id = f.created_by
                UNION ALL
                SELECT f.presbiterio_id, f.sede_id, a.id, f.tipo_ficha, a.usuario_id,
                       a.actor_codigo, a.created_at, 1
                  FROM auditoria_evento a JOIN ficha f ON f.id = a.recurso_id
                 WHERE a.recurso_tipo = 'FICHA' AND a.accion = 'FICHA_MODIFICADA'
            ), ordenados AS (
                SELECT movimientos.*,
                       ROW_NUMBER() OVER (PARTITION BY sede_id, es_correccion ORDER BY ocurrio_en DESC, id DESC) AS orden
                  FROM movimientos WHERE $where
            )
            SELECT m.presbiterio_id, p.nombre AS presbiterio, m.sede_id, s.nombre AS sede,
                   SUM(m.es_correccion = 0 AND m.tipo_ficha = 'PERSONA') AS altas_persona,
                   SUM(m.es_correccion = 0 AND m.tipo_ficha = 'GC') AS altas_gc,
                   SUM(m.es_correccion = 1) AS correcciones,
                   MAX(CASE WHEN m.es_correccion = 0 AND m.orden = 1 THEN m.ocurrio_en END) AS ultima_alta,
                   MAX(CASE WHEN m.es_correccion = 0 AND m.orden = 1 THEN m.actor_codigo END) AS ultimo_digitador,
                   MAX(CASE WHEN m.es_correccion = 1 AND m.orden = 1 THEN m.ocurrio_en END) AS ultima_correccion,
                   MAX(CASE WHEN m.es_correccion = 1 AND m.orden = 1 THEN m.actor_codigo END) AS ultimo_editor
              FROM ordenados m JOIN organizacion p ON p.id = m.presbiterio_id JOIN organizacion s ON s.id = m.sede_id
             GROUP BY m.presbiterio_id, p.nombre, m.sede_id, s.nombre
             ORDER BY p.nombre, s.nombre, m.sede_id"
        );
        $statement->execute($params);
        $rows = $statement->fetchAll(PDO::FETCH_ASSOC);
        foreach ($rows as &$row) {
            foreach (['presbiterio_id', 'sede_id', 'altas_persona', 'altas_gc', 'correcciones'] as $column) {
                $row[$column] = (int) $row[$column];
            }
        }
        unset($row);
        return ['filas' => $rows, 'fuente_ediciones' => 'auditoria_evento por actor'];
    }
}
