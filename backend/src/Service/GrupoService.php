<?php

declare(strict_types=1);

namespace Pcd\Service;

use Pcd\Http\HttpException;
use Pcd\Repository\IdempotenciaRepository;
use Pcd\Support\Json;
use Pcd\Support\Validation;
use PDO;
use PDOException;
use Throwable;

final class GrupoService
{
    private readonly IdempotenciaRepository $idempotencia;

    public function __construct(private readonly PDO $pdo)
    {
        $this->idempotencia = new IdempotenciaRepository($pdo);
    }

    public function identifyLeader(array $input, ?SessionContext $context = null): array
    {
        $tipo = Validation::requiredEnum($input, 'tipo_documento', ['DNI', 'CE', 'OTRO']);
        $numero = Validation::requiredString($input, 'numero_documento', 1, 60);
        $norm = mb_strtoupper(preg_replace('/\s+/u', '', $numero) ?? $numero, 'UTF-8');
        $scope = $context === null || $context->perfil === 'ADMIN' ? '' : ' AND f.sede_id = ?';
        $params = $scope === '' ? [$tipo, $norm] : [$tipo, $norm, $context->sedeId];
        $stmt = $this->pdo->prepare("SELECT p.id, p.nombres, p.apellido_paterno, p.apellido_materno
             FROM persona p WHERE p.tipo_documento = ? AND BINARY p.numero_documento_norm = BINARY ?
               AND EXISTS (SELECT 1 FROM ficha f WHERE f.persona_id = p.id AND f.tipo_ficha = 'PERSONA' $scope)
             ORDER BY p.id LIMIT 2");
        $stmt->execute($params);
        $people = $stmt->fetchAll();
        if (count($people) > 1) {
            throw new HttpException(409, 'ambiguous_document', 'Hay más de una Persona con ese documento. Verifique el registro antes de vincular.');
        }
        if ($people === []) {
            throw new HttpException(404, 'leader_not_found', 'Registre primero la Ficha de Persona del líder.');
        }

        return $people[0];
    }

    public function existingGroups(SessionContext $ctx, string $name): array
    {
        $stmt = $this->pdo->prepare("SELECT g.id AS grupo_id, g.nombre, g.estado_gc, f.persona_id AS lider_persona_id,
            CONCAT_WS(' ', p.nombres, p.apellido_paterno, p.apellido_materno) AS lider_nombre
            FROM grupo_crecer g JOIN ficha f ON f.id = g.ficha_id
            JOIN persona p ON p.id = f.persona_id
            WHERE f.sede_id = ? AND g.nombre = ? AND f.anulada_at IS NULL
            ORDER BY f.id DESC LIMIT 25");
        $stmt->execute([$ctx->sedeId, $name]);

        return $stmt->fetchAll();
    }

    public function create(SessionContext $ctx, int $personId, array $input, ?string $key): array
    {
        if ($ctx->perfil === 'REPORTES') {
            throw new HttpException(403, 'forbidden', 'El perfil REPORTES es de solo lectura.');
        }
        if ($ctx->sedeId === null) {
            throw new HttpException(422, 'sede_required', 'Se requiere una sede de captura.');
        }
        if ($key === null || !preg_match('/^[A-Za-z0-9._:-]{8,110}$/D', $key)) {
            throw new HttpException(400, 'idempotency_key_required', 'Se requiere Idempotency-Key válida.');
        }

        $leader = $this->identifyLeader($input, $ctx);
        if ((int) $leader['id'] !== $personId) {
            throw new HttpException(409, 'identity_conflict', 'El documento no corresponde a la Persona indicada.');
        }
        unset($input['tipo_documento'], $input['numero_documento']);
        [$ficha, $grupo] = $this->validate($input);
        if ($grupo['grupo_ya_existe'] === true) {
            $this->existingGroups($ctx, $grupo['nombre']);
        }
        $hash = Json::hashPayload(['operation' => 'gc', 'person' => $personId, 'sede' => $ctx->sedeId, 'ficha' => $ficha, 'grupo' => $grupo]);
        $previous = $this->idempotencia->find($ctx->usuarioId, $key);
        if ($previous !== null) {
            return $this->replay($previous, $hash);
        }

        $this->pdo->beginTransaction();
        try {
            $person = $this->pdo->prepare("SELECT 1 FROM ficha WHERE persona_id = ? AND tipo_ficha = 'PERSONA' LIMIT 1");
            $person->execute([$personId]);
            if ($person->fetchColumn() === false) {
                throw new HttpException(404, 'leader_not_found', 'Registre primero la Ficha de Persona del líder.');
            }

            $stmt = $this->pdo->prepare("INSERT INTO ficha
                (persona_id, presbiterio_id, sede_id, tipo_ficha, numero_ficha, fecha_papel, responsable_papel, observaciones, created_by, sesion_origen_id)
                SELECT ?, ?, id, 'GC', ?, ?, ?, ?, ?, ?
                FROM organizacion WHERE id = ? AND padre_id = ? AND activo = 1 AND tipo = 'SEDE'");
            $stmt->execute([$personId, $ctx->presbiterioId, ...array_values($ficha), $ctx->usuarioId, $ctx->sesionId, $ctx->sedeId, $ctx->presbiterioId]);
            if ($stmt->rowCount() !== 1) {
                throw new HttpException(403, 'invalid_context', 'La sede no pertenece al contexto activo.');
            }
            $fichaId = (int) $this->pdo->lastInsertId();
            $stmt = $this->pdo->prepare('INSERT INTO grupo_crecer
                (ficha_id, grupo_ya_existe, nombre, tipo_gc, estado_gc, fecha_inicio, capacidad,
                 cantidad_integrantes_aprox, direccion_lugar, referencia, es_matrimonios)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
            $stmt->execute([$fichaId, ...array_values($grupo)]);

            $result = [
                'grupo_id' => (int) $this->pdo->lastInsertId(),
                'ficha_id' => $fichaId,
                'lider_persona_id' => $personId,
                'nombre' => $grupo['nombre'],
                'cantidad_integrantes_aprox' => $grupo['cantidad_integrantes_aprox'],
                'version_ficha' => 1,
            ];
            $this->idempotencia->store($ctx->usuarioId, $key, $hash, 201, Json::encode($result));
            $this->pdo->commit();

            return $result;
        } catch (Throwable $error) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            if ($error instanceof PDOException && $error->getCode() === '23000') {
                $winner = $this->idempotencia->find($ctx->usuarioId, $key);
                if ($winner !== null) {
                    return $this->replay($winner, $hash);
                }
            }
            throw $error;
        }
    }

    public function validate(array $input): array
    {
        $ficha = [
            'numero_ficha' => Validation::optionalString($input, 'numero_ficha', 50),
            'fecha_papel' => $this->date($input, 'fecha_papel'),
            'responsable_papel' => Validation::optionalString($input, 'responsable_papel', 180),
            'observaciones' => Validation::optionalString($input, 'observaciones', 8000),
        ];
        $grupo = [
            'grupo_ya_existe' => $this->bool($input, 'grupo_ya_existe'),
            'nombre' => Validation::optionalString($input, 'nombre', 220),
            'tipo_gc' => isset($input['tipo_gc']) ? Validation::requiredEnum($input, 'tipo_gc', ['VARONES', 'MUJERES', 'MATRIMONIOS', 'MIXTO']) : null,
            'estado_gc' => isset($input['estado_gc']) ? Validation::requiredEnum($input, 'estado_gc', ['ACTIVO', 'EN_BAJA', 'DADO_BAJA']) : null,
            'fecha_inicio' => $this->date($input, 'fecha_inicio'),
            'capacidad' => $this->count($input, 'capacidad'),
            'cantidad_integrantes_aprox' => $this->count($input, 'cantidad_integrantes_aprox'),
            'direccion_lugar' => Validation::optionalString($input, 'direccion_lugar', 500),
            'referencia' => Validation::optionalString($input, 'referencia', 350),
            'es_matrimonios' => $this->bool($input, 'es_matrimonios'),
        ];
        if ($grupo['grupo_ya_existe'] === true && $grupo['nombre'] === null) {
            throw Validation::invalid('nombre', 'Ingresa el nombre para verificar el grupo existente.');
        }
        foreach (array_diff_key($input, $ficha, $grupo) as $field => $_) {
            throw Validation::invalid((string) $field, 'Propiedad de GCInput no reconocida.');
        }

        return [$ficha, $grupo];
    }

    private function date(array $input, string $field): ?string
    {
        $value = Validation::optionalString($input, $field, 10);
        if ($value !== null && (!preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D', $value, $parts)
            || (int) $parts[1] < 1000 || !checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]))) {
            throw Validation::invalid($field, 'Fecha inválida.');
        }
        return $value;
    }

    private function count(array $input, string $field): ?int
    {
        $value = $input[$field] ?? null;
        if ($value !== null && (!is_int($value) || $value < 0 || $value > 4294967295)) {
            throw Validation::invalid($field, 'Indique un entero no negativo dentro del rango admitido.');
        }
        return $value;
    }

    private function bool(array $input, string $field): ?int
    {
        $value = $input[$field] ?? null;
        if ($value !== null && !is_bool($value)) {
            throw Validation::invalid($field, 'Indique un valor booleano.');
        }
        return $value === null ? null : (int) $value;
    }

    private function replay(array $row, string $hash): array
    {
        if (!hash_equals((string) $row['payload_hash'], $hash)) {
            throw new HttpException(409, 'idempotency_conflict', 'La clave ya se usó con otro contenido.');
        }

        return Json::decodeObject((string) $row['response_json'])
            ?? throw new HttpException(500, 'internal_error', 'La respuesta idempotente no es válida.');
    }
}
