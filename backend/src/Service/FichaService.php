<?php

declare(strict_types=1);

namespace Pcd\Service;

use DateTimeImmutable;
use DateTimeZone;
use Pcd\Http\HttpException;
use Pcd\Repository\AuditoriaRepository;
use Pcd\Support\Clock;
use Pcd\Support\Ip;
use Pcd\Support\Json;
use Pcd\Support\Validation;
use PDO;
use PDOException;
use Throwable;

final class FichaService
{
    private const PERSONA_FIELDS = [
        'tipo_documento', 'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno',
        'sexo_codigo', 'estado_civil_codigo', 'telefono', 'correo', 'direccion', 'ubigeo_dpto_codigo',
        'ubigeo_prov_codigo', 'ubigeo_dist_codigo', 'condicion_codigo', 'fecha_nacimiento',
        'fecha_condicion', 'es_lider_gc_intencion',
    ];
    private const GROUP_FIELDS = [
        'grupo_ya_existe', 'nombre', 'tipo_gc', 'estado_gc', 'fecha_inicio', 'capacidad',
        'cantidad_integrantes_aprox', 'direccion_lugar', 'referencia', 'es_matrimonios',
    ];

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function list(SessionContext $context, array $filters, bool $search): array
    {
        $page = isset($filters['pagina']) ? Validation::requiredInt($filters, 'pagina') : 1;
        if ($page > 100000) {
            throw Validation::invalid('pagina', 'Página fuera de rango.');
        }
        $where = ['f.anulada_at IS NULL'];
        $parameters = [];
        if ($context->perfil === 'DIGITADOR') {
            $where[] = 'f.sede_id = ?';
            $parameters[] = $context->sedeId;
        }
        $lima = new DateTimeZone('America/Lima');
        $utc = new DateTimeZone('UTC');
        if (!$search) {
            $today = Clock::now()->setTimezone($lima)->setTime(0, 0);
            $where[] = 'f.created_by = ? AND f.created_at >= ? AND f.created_at < ?';
            array_push($parameters, $context->usuarioId, Clock::sql($today->setTimezone($utc)),
                Clock::sql($today->modify('+1 day')->setTimezone($utc)));
        } else {
            $start = Validation::optionalDate($filters, 'desde');
            $end = Validation::optionalDate($filters, 'hasta');
            if ($start !== null && $end !== null && $start > $end) {
                throw Validation::invalid('hasta', 'La fecha final debe ser igual o posterior a la inicial.');
            }
            if ($start !== null) {
                $where[] = 'f.created_at >= ?';
                $parameters[] = Clock::sql((new DateTimeImmutable($start->format('Y-m-d'), $lima))->setTimezone($utc));
            }
            if ($end !== null) {
                $where[] = 'f.created_at < ?';
                $parameters[] = Clock::sql((new DateTimeImmutable($end->format('Y-m-d'), $lima))->modify('+1 day')->setTimezone($utc));
            }
            if (isset($filters['ficha_id'])) {
                $where[] = 'f.id = ?';
                $parameters[] = Validation::requiredInt($filters, 'ficha_id');
            }
            if (isset($filters['tipo_ficha'])) {
                $where[] = 'f.tipo_ficha = ?';
                $parameters[] = Validation::requiredEnum($filters, 'tipo_ficha', ['PERSONA', 'GC']);
            }
            $dni = Validation::optionalString($filters, 'dni', 8);
            if ($dni !== null) {
                if (preg_match('/^[0-9]{8}$/D', $dni) !== 1) {
                    throw Validation::invalid('dni', 'Ingresa los ocho dígitos del DNI.');
                }
                $where[] = "p.tipo_documento = 'DNI' AND (p.numero_documento_norm = ? OR p.numero_documento_norm LIKE ?)";
                array_push($parameters, $dni, $dni . '.%');
            }
            $name = Validation::optionalString($filters, 'nombre', 300);
            if ($name !== null) {
                $where[] = "CONCAT_WS(' ', " . implode(', ', array_map(
                    static fn (string $field) => "COALESCE(JSON_VALUE(f.persona_capturada_json, '$.$field'), p.$field)",
                    ['nombres', 'apellido_paterno', 'apellido_materno']
                )) . ") LIKE ? ESCAPE '!'";
                $parameters[] = '%' . strtr($name, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
            }
        }
        $from = 'FROM ficha f JOIN persona p ON p.id = f.persona_id WHERE ' . implode(' AND ', $where);
        $count = $this->pdo->prepare("SELECT COUNT(*) $from");
        $count->execute($parameters);
        $size = 25;
        $offset = ($page - 1) * $size;
        $stmt = $this->pdo->prepare("SELECT f.id, f.sede_id, f.created_by, f.tipo_ficha, f.created_at,
            f.persona_capturada_json, p.tipo_documento, p.numero_documento, p.nombres, p.apellido_paterno, p.apellido_materno
            $from ORDER BY f.created_at DESC, f.id DESC LIMIT $size OFFSET $offset");
        $stmt->execute($parameters);
        $items = array_map(function (array $row) use ($context): array {
            $person = array_replace($row, Json::decodeObject($row['persona_capturada_json']) ?? []);
            return $this->summary($context, $row) + array_intersect_key($person, array_flip(
                ['tipo_documento', 'numero_documento', 'nombres', 'apellido_paterno', 'apellido_materno']
            ));
        }, $stmt->fetchAll());
        return ['pagina' => $page, 'tamano' => $size, 'total' => (int) $count->fetchColumn(), 'items' => $items];
    }

    public function detail(SessionContext $context, int $id): array
    {
        $row = $this->find($context, $id);
        $person = $this->personalData($row);
        if ($row['tipo_ficha'] === 'GC') {
            $data = $this->group($id);
        } else {
            $source = Json::decodeObject($row['datos_fuente_json']) ?? [];
            $data = array_intersect_key($source, array_flip(['conyuge', 'responsabilidades']));
        }
        return $this->summary($context, $row) + [
            'version' => (int) $row['version'], 'persona_id' => (int) $row['persona_id'],
            'persona' => $person, 'datos' => $data + array_intersect_key($row, array_flip([
                'observaciones', 'numero_ficha', 'fecha_papel', 'responsable_papel', 'control_papel',
            ])),
        ];
    }

    public function modify(SessionContext $context, int $id, array $payload, string $requestId, bool $annul): array
    {
        $this->pdo->beginTransaction();
        try {
            $row = $this->find($context, $id, true);
            if (!$this->canEdit($context, $row) || ($annul && $row['tipo_ficha'] !== 'GC')) {
                throw new HttpException(403, 'forbidden', 'No puedes cambiar esta ficha.');
            }
            if (Validation::requiredInt($payload, 'version') !== (int) $row['version']) {
                throw new HttpException(409, 'version_conflict', 'La ficha cambió. Vuelve a abrirla.');
            }
            unset($payload['version']);
            $before = $after = [];
            if ($annul) {
                $this->pdo->prepare('UPDATE ficha SET anulada_at = CURRENT_TIMESTAMP(6), updated_by = ?, version = version + 1 WHERE id = ?')
                    ->execute([$context->usuarioId, $id]);
                $before = ['estado' => 'ACTIVA'];
                $after = ['estado' => 'ANULADA'];
            } elseif ($row['tipo_ficha'] === 'GC') {
                [$before, $after] = $this->editGroup($context, $id, $row, $payload);
            } else {
                [$before, $after] = $this->editPerson($context, $id, $row, $payload);
            }
            if ($after !== []) {
                (new AuditoriaRepository($this->pdo))->record($requestId, $context->sesionId, $context->usuarioId,
                    $context->usuarioCodigo, $context->perfil, $annul ? 'FICHA_ANULADA' : 'FICHA_MODIFICADA',
                    'FICHA', $id, Ip::fromGlobals(), $before, $after);
            }
            $result = $annul ? ['ficha_id' => $id, 'estado' => 'ANULADA'] : $this->detail($context, $id);
            $this->pdo->commit();
            return $result;
        } catch (Throwable $failure) {
            $this->pdo->rollBack();
            if ($failure instanceof PDOException && in_array((int) ($failure->errorInfo[1] ?? 0), [1062, 1213], true)) {
                throw new HttpException(409, 'concurrent_change', 'Hubo un cambio simultáneo. Vuelve a verificar y guarda otra vez.');
            }
            throw $failure;
        }
    }

    private function editPerson(SessionContext $context, int $id, array $row, array $payload): array
    {
        $person = $this->personalData($row);
        $source = Json::decodeObject($row['datos_fuente_json']) ?? [];
        // Los campos históricos que ya no se capturan se conservan.
        foreach (['conyuge', 'responsabilidades'] as $section) {
            $nested = $source[$section] ?? [];
            $removed = array_intersect_key($nested, array_flip(['nombre_sede_pastoreada', 'region_presbitero']));
            if ($removed !== [] && is_array($payload[$section] ?? [])) {
                $payload[$section] = ($payload[$section] ?? []) + $removed;
            }
        }
        $service = new PersonaService($this->pdo);
        if (($payload['tipo_documento'] ?? null) === 'DNI' && $context->sedeId !== null) {
            $document = $payload['numero_documento'] ?? null;
            if (is_string($document) && $document === $person['numero_documento']) {
                $document = substr($document, 0, 8);
            }
            $service->dniMatches($context, ['numero_documento' => $document]);
        }
        $data = $service->prepareFichaCorrection($payload, $person + $row, $context->usuarioId);
        $updatedPerson = array_replace(array_fill_keys(self::PERSONA_FIELDS, null), $data['persona']);
        $notes = $data['ficha']['observaciones'] ?? null;
        $before = $after = [];
        $this->diff($person, $updatedPerson, $before, $after);
        $this->diff(['datos_fuente' => $source ?: null, 'observaciones' => $row['observaciones']],
            ['datos_fuente' => Json::decodeObject($data['datos_fuente']), 'observaciones' => $notes], $before, $after);
        if ($after !== []) {
            $this->pdo->prepare('UPDATE ficha SET persona_id = ?, persona_capturada_json = ?, datos_fuente_json = ?,
                observaciones = ?, updated_by = ?, version = version + 1 WHERE id = ?')
                ->execute([$data['persona_id'], Json::encode($updatedPerson), $data['datos_fuente'], $notes, $context->usuarioId, $id]);
        }
        return [$before, $after];
    }

    private function editGroup(SessionContext $context, int $id, array $row, array $payload): array
    {
        $personId = Validation::requiredInt($payload, 'persona_id');
        $service = new GrupoService($this->pdo);
        $sameLeader = $personId === (int) $row['persona_id']
            && ($payload['tipo_documento'] ?? null) === $row['tipo_documento']
            && ($payload['numero_documento'] ?? null) === $row['numero_documento'];
        if (!$sameLeader && (int) $service->identifyLeader($payload, $context)['id'] !== $personId) {
            throw new HttpException(409, 'identity_conflict', 'El documento no coincide con el líder verificado.');
        }
        unset($payload['persona_id'], $payload['tipo_documento'], $payload['numero_documento']);
        [$ficha, $group] = $service->validate($payload);
        if ($group['grupo_ya_existe'] === true) {
            $service->existingGroups($context, $group['nombre']);
        }
        $before = $after = [];
        $this->diff($this->group($id) + ['observaciones' => $row['observaciones'], 'persona_id' => (int) $row['persona_id']],
            $group + ['observaciones' => $ficha['observaciones'], 'persona_id' => $personId], $before, $after);
        if ($after !== []) {
            $set = implode(', ', array_map(static fn (string $key) => "$key = ?", self::GROUP_FIELDS));
            $this->pdo->prepare("UPDATE grupo_crecer SET $set WHERE ficha_id = ?")->execute([...array_values($group), $id]);
            $this->pdo->prepare('UPDATE ficha SET persona_id = ?, observaciones = ?, updated_by = ?, version = version + 1 WHERE id = ?')
                ->execute([$personId, $ficha['observaciones'], $context->usuarioId, $id]);
        }
        return [$before, $after];
    }

    private function find(SessionContext $context, int $id, bool $lock = false): array
    {
        $sql = $lock ? ' FOR UPDATE' : '';
        $fields = implode(', ', array_map(static fn (string $field) => "p.$field", self::PERSONA_FIELDS));
        $stmt = $this->pdo->prepare("SELECT f.*, $fields FROM ficha f JOIN persona p ON p.id = f.persona_id
            WHERE f.id = ? AND f.anulada_at IS NULL $sql");
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if ($row === false || ($context->perfil === 'DIGITADOR' && $context->sedeId !== (int) $row['sede_id'])) {
            throw new HttpException(404, 'not_found', 'Ficha no encontrada.');
        }
        return $row;
    }

    private function personalData(array $row): array
    {
        return array_replace(array_intersect_key($row, array_flip(self::PERSONA_FIELDS)),
            Json::decodeObject($row['persona_capturada_json']) ?? []);
    }

    private function group(int $id): array
    {
        $fields = implode(', ', self::GROUP_FIELDS);
        $stmt = $this->pdo->prepare("SELECT $fields FROM grupo_crecer WHERE ficha_id = ?");
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if ($row === false) {
            throw new HttpException(404, 'not_found', 'La ficha no tiene datos de Grupo Crecer.');
        }
        return $row;
    }

    private function canEdit(SessionContext $context, array $row): bool
    {
        return $context->perfil === 'ADMIN' || ($context->perfil === 'DIGITADOR'
            && $context->usuarioId === (int) $row['created_by'] && $context->sedeId === (int) $row['sede_id']);
    }

    private function summary(SessionContext $context, array $row): array
    {
        $canEdit = $this->canEdit($context, $row);
        return ['ficha_id' => (int) $row['id'], 'tipo_ficha' => $row['tipo_ficha'],
            'created_at' => Clock::iso($row['created_at']),
            'puede_editar' => $canEdit, 'puede_anular' => $canEdit && $row['tipo_ficha'] === 'GC'];
    }

    private function diff(array $previous, array $current, array &$before, array &$after): void
    {
        foreach ($current as $field => $value) {
            if (Json::canonical($previous[$field] ?? null) !== Json::canonical($value)) {
                $before[$field] = $previous[$field] ?? null;
                $after[$field] = $value;
            }
        }
    }
}
