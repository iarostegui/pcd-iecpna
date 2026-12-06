<?php

declare(strict_types=1);

namespace Pcd\Service;

use Pcd\Http\HttpException;
use Pcd\Repository\AuditoriaRepository;
use Pcd\Repository\IdempotenciaRepository;
use Pcd\Support\Ip;
use Pcd\Support\Json;
use Pcd\Support\Validation;
use PDO;
use PDOException;
use Throwable;

/**
 * Captura Persona/Ficha sin alterar el consolidado documental existente.
 * Exclusivamente datos sintéticos hasta GO institucional H-40.
 */
final class PersonaService
{
    private readonly IdempotenciaRepository $idem;

    public function __construct(private readonly PDO $pdo)
    {
        $this->idem = new IdempotenciaRepository($pdo);
    }

    /** @param array<string,mixed> $payload
     * @return array{status:int,body:array<string,mixed>}
     */
    public function create(SessionContext $context, array $payload, ?string $idempotencyKey, ?int $attachPersonaId = null, int $attempt = 0, bool $independentDni = false): array
    {
        if ($context->perfil === 'REPORTES') {
            throw new HttpException(403, 'forbidden', 'El perfil REPORTES no puede registrar fichas.');
        }
        if ($context->sedeId === null) {
            throw new HttpException(422, 'sede_required', 'Seleccione una sede antes de capturar.');
        }
        if ($idempotencyKey === null || preg_match('/^[A-Za-z0-9._:-]{8,110}$/D', trim($idempotencyKey)) !== 1) {
            throw new HttpException(400, 'idempotency_key_required', 'Se requiere Idempotency-Key válida.');
        }
        $key = trim($idempotencyKey);
        $sourceFichaId = $independentDni && array_key_exists('ficha_vinculo_id', $payload)
            ? Validation::requiredInt($payload, 'ficha_vinculo_id') : null;
        $capture = $sourceFichaId === null ? $payload : array_diff_key($payload, ['ficha_vinculo_id' => true]);
        $data = PersonaInputValidator::normalize($capture);
        $hash = Json::hashPayload(['operation' => $attachPersonaId === null ? 'create' : 'attach:' . $attachPersonaId, 'data' => $data]);
        if ($independentDni) {
            $operation = $sourceFichaId === null ? 'registro' : 'registro:vinculo:' . $sourceFichaId;
            $hash = Json::hashPayload(['operation' => $operation, 'data' => $data]);
        }
        $this->assertSede($context);
        $this->assertUbigeos($data['persona']);

        $this->pdo->beginTransaction();
        try {
            $old = $this->idem->find($context->usuarioId, $key);
            if ($old !== null) {
                $result = $this->replay($old, $hash);
                $this->pdo->commit();
                return $result;
            }

            $reused = false;
            if ($attachPersonaId !== null) {
                $personaId = $this->resolveAttach($attachPersonaId, $data);
                $reused = true;
            } elseif ($sourceFichaId !== null) {
                $match = $this->resolveLocalDniLink($context, $sourceFichaId, $data);
                $personaId = (int) $match['id'];
                $data['persona']['numero_documento'] = $match['numero_documento'];
                $reused = true;
            } elseif ($independentDni && ($data['persona']['tipo_documento'] ?? null) === 'DNI') {
                $document = $this->allocateDni($data['numero_norm']);
                $data['persona']['numero_documento'] = $document;
                $data['persona']['numero_documento_norm'] = $document;
                $personaId = $this->insertPersona($data['persona'], 'DNI:' . $document, $context->usuarioId);
                if ($document !== $data['numero_norm']) {
                    $data['advertencias'][] = 'DNI registrado como ' . $document . ' para revisión de coincidencias.';
                }
            } elseif ($data['clave_identidad'] !== null) {
                $found = $this->findByIdentity($data['clave_identidad']);
                if ($found !== null) {
                    $personaId = (int) $found['id'];
                    $reused = true;
                } else {
                    try {
                        $personaId = $this->insertPersona($data['persona'], $data['clave_identidad'], $context->usuarioId);
                    } catch (PDOException $e) {
                        if ((string) $e->getCode() !== '23000') {
                            throw $e;
                        }
                        // Carrera de inserción: el índice UNIQUE arbitra la identidad.
                        $winner = $this->findByIdentity($data['clave_identidad']);
                        if ($winner === null) {
                            throw $e;
                        }
                        $personaId = (int) $winner['id'];
                        $reused = true;
                    }
                }
            } else {
                // OTRO, CE no ratificado o sin documento: sin fusión automática.
                $personaId = $this->insertPersona($data['persona'], null, $context->usuarioId);
            }

            $captured = $independentDni ? $data['persona'] : null;
            if ($captured !== null) {
                unset($captured['numero_documento_norm']);
            }
            $fichaId = $this->insertFicha($personaId, $context, $data, $captured);
            $body = [
                'ficha_id' => $fichaId,
                'persona_id' => $personaId,
                'persona_reutilizada' => $reused,
                'advertencias' => $data['advertencias'],
            ];
            $this->idem->store($context->usuarioId, $key, $hash, 201, Json::encode($body));
            $this->pdo->commit();
            return ['status' => 201, 'body' => $body];
        } catch (PDOException $e) {
            $this->rollback();
            // InnoDB puede detectar un deadlock entre dos capturas de DNI aún
            // inexistente. Reintentar tras rollback abre una instantánea nueva.
            // Máximo dos reintentos, sin cambiar clave/payload ni crear dobles altas.
            if (((string) $e->getCode() === '40001' || (int) ($e->errorInfo[1] ?? 0) === 1213
                    || ($independentDni && (int) ($e->errorInfo[1] ?? 0) === 1062))
                && $attempt < 2) {
                usleep(20000 * ($attempt + 1));
                return $this->create($context, $payload, $idempotencyKey, $attachPersonaId, $attempt + 1, $independentDni);
            }
            if ((string) $e->getCode() === '23000') {
                // Clave idempotente disputada; releer después del rollback para
                // evitar una instantánea de lectura anterior a la otra transacción.
                $old = $this->idem->find($context->usuarioId, $key);
                if ($old !== null) {
                    return $this->replay($old, $hash);
                }
                throw new HttpException(409, 'constraint_conflict', 'Conflicto de integridad; reintente la operación.');
            }
            throw $e;
        } catch (Throwable $e) {
            $this->rollback();
            throw $e;
        }
    }

    /** @return array<string,mixed> */
    public function detail(SessionContext $context, int $personaId): array
    {
        $stmt = $this->pdo->prepare('SELECT id, tipo_documento, numero_documento, nombres, apellido_paterno,
            apellido_materno, fecha_nacimiento, sexo_codigo, estado_civil_codigo, telefono,
            correo, direccion, version FROM persona WHERE id = ?');
        $stmt->execute([$personaId]);
        $persona = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($persona === false) {
            throw new HttpException(404, 'not_found', 'Persona no encontrada.');
        }
        $stmt = $this->pdo->prepare("SELECT id AS ficha_id, tipo_ficha, presbiterio_id, sede_id,
            created_by, version, fecha_papel, observaciones, control_papel, datos_fuente_json
            FROM ficha WHERE persona_id = ? AND tipo_ficha = 'PERSONA' ORDER BY id DESC");
        $stmt->execute([$personaId]);
        $fichas = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $fichas[] = $this->fichaDto($row, $context);
        }
        return ['persona' => $persona, 'fichas' => $fichas];
    }

    /** @return array<string,mixed> */
    public function ficha(SessionContext $context, int $fichaId): array
    {
        $stmt = $this->pdo->prepare("SELECT id AS ficha_id, tipo_ficha, presbiterio_id, sede_id,
            created_by, version, fecha_papel, observaciones, control_papel, datos_fuente_json
            FROM ficha WHERE id = ? AND tipo_ficha = 'PERSONA'");
        $stmt->execute([$fichaId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row === false) {
            throw new HttpException(404, 'not_found', 'Ficha no encontrada.');
        }
        return $this->fichaDto($row, $context);
    }

    /** @return array<string,mixed> */
    public function updateFicha(SessionContext $context, int $id, array $payload, string $requestId): array
    {
        $this->pdo->beginTransaction();
        try {
            $query = $this->pdo->prepare(
                "SELECT f.created_by, f.sede_id, f.version, f.observaciones, f.datos_fuente_json,
                        f.persona_capturada_json, p.fecha_nacimiento
                   FROM ficha f JOIN persona p ON p.id = f.persona_id
                   WHERE f.id = ? AND f.tipo_ficha = 'PERSONA' FOR UPDATE"
            );
            $query->execute([$id]);
            $row = $query->fetch(PDO::FETCH_ASSOC);
            if ($row === false) {
                throw new HttpException(404, 'not_found', 'Ficha no encontrada.');
            }
            if (!$this->mayEditFicha($context, (int) $row['created_by'])
                || ($context->perfil === 'DIGITADOR' && $context->sedeId !== (int) $row['sede_id'])) {
                throw new HttpException(403, 'forbidden', 'No tiene permiso para modificar esta ficha.');
            }
            if (Validation::requiredInt($payload, 'version') !== (int) $row['version']) {
                throw new HttpException(409, 'version_conflict', 'La ficha cambió. Consulte su última versión.');
            }
            if (!array_key_exists('datos_fuente', $payload)
                || array_diff(array_keys($payload), ['version', 'datos_fuente', 'observaciones']) !== []) {
                throw Validation::invalid('datos_fuente', 'Indique la fuente y solo los campos editables de la ficha.');
            }

            $snapshot = Json::decodeObject($row['persona_capturada_json']) ?? [];
            $person = array_replace($row, $snapshot);
            $source = PersonaInputValidator::normalizeSource($payload['datos_fuente'], $person['fecha_nacimiento']);
            $observations = array_key_exists('observaciones', $payload)
                ? Validation::optionalString($payload, 'observaciones', PersonaInputValidator::FICHA['observaciones'])
                : $row['observaciones'];
            $previous = [
                'datos_fuente' => Json::decodeObject($row['datos_fuente_json']),
                'observaciones' => $row['observaciones'],
            ];
            $current = [
                'datos_fuente' => Json::decodeObject($source),
                'observaciones' => $observations,
            ];
            $before = $after = [];
            foreach ($current as $key => $value) {
                if (Json::canonical($previous[$key]) !== Json::canonical($value)) {
                    $before[$key] = $previous[$key];
                    $after[$key] = $value;
                }
            }
            if ($after !== []) {
                $update = $this->pdo->prepare(
                    'UPDATE ficha SET datos_fuente_json = ?, observaciones = ?, updated_by = ?, version = version + 1 WHERE id = ?'
                );
                $update->execute([$source, $observations, $context->usuarioId, $id]);
                (new AuditoriaRepository($this->pdo))->record(
                    $requestId, $context->sesionId, $context->usuarioId, $context->usuarioCodigo, $context->perfil,
                    'FICHA_MODIFICADA', 'FICHA', $id, Ip::fromGlobals(), $before, $after,
                );
            }

            $result = $this->ficha($context, $id);
            $this->pdo->commit();
            return $result;
        } catch (Throwable $error) {
            $this->rollback();
            throw $error;
        }
    }

    /** @return array<string,mixed> */
    public function list(SessionContext $context, array $query, array $search = []): array
    {
        $page = isset($query['pagina']) ? Validation::requiredInt($query, 'pagina') : 1;
        $size = isset($query['tamano']) ? Validation::requiredInt($query, 'tamano') : 25;
        if ($size > 50 || $page > 100000) {
            throw Validation::invalid('tamano', 'Paginación fuera del rango permitido.');
        }
        $where = "f.tipo_ficha = 'PERSONA'";
        $params = [];
        foreach (['presbiterio_id' => 'f.presbiterio_id', 'sede_id' => 'f.sede_id',
                   'digitador_id' => 'f.created_by'] as $key => $column) {
            if (isset($query[$key])) {
                $where .= ' AND ' . $column . ' = ?';
                $params[] = Validation::requiredInt($query, $key);
            }
        }
        if (isset($query['presbiterio_id'], $query['sede_id'])) {
            $parent = $this->pdo->prepare("SELECT padre_id FROM organizacion WHERE id = ? AND tipo = 'SEDE'");
            $parent->execute([Validation::requiredInt($query, 'sede_id')]);
            if ((int) $parent->fetchColumn() !== Validation::requiredInt($query, 'presbiterio_id')) {
                throw Validation::invalid('sede_id', 'La sede no pertenece al presbiterio indicado.');
            }
        }
        $desde = Validation::optionalDate($query, 'desde');
        $hasta = Validation::optionalDate($query, 'hasta');
        if ($desde !== null && $hasta !== null && $desde > $hasta) {
            throw Validation::invalid('hasta', 'La fecha final debe ser igual o posterior a la inicial.');
        }
        if ($desde !== null) {
            $where .= ' AND f.created_at >= ?';
            $params[] = $desde->format('Y-m-d');
        }
        if ($hasta !== null) {
            $where .= ' AND f.created_at <= ?';
            $params[] = $hasta->format('Y-m-d') . ' 23:59:59.999999';
        }
        $documentType = Validation::optionalString($search, 'tipo_documento', 4);
        $document = Validation::optionalString($search, 'numero_documento', 60);
        if ($documentType !== null || $document !== null) {
            $type = Validation::requiredEnum($search, 'tipo_documento', ['DNI', 'CE', 'OTRO']);
            $params[] = $type;
            $number = Validation::requiredString($search, 'numero_documento', 1, 60);
            $normalized = mb_strtoupper(preg_replace('/\s+/u', '', $number) ?? $number, 'UTF-8');
            $where .= ' AND p.tipo_documento = ?';
            if ($type === 'DNI' && preg_match('/^[0-9]{8}(?:\.[0-9]+)?$/D', $normalized) === 1) {
                $base = substr($normalized, 0, 8);
                $where .= ' AND (p.numero_documento_norm = ? OR p.numero_documento_norm LIKE ?)';
                array_push($params, $base, $base . '.%');
            } else {
                $where .= ' AND BINARY p.numero_documento_norm = BINARY ?';
                $params[] = $normalized;
            }
        }
        $name = Validation::optionalString($search, 'nombre', 300);
        if ($name !== null) {
            $where .= " AND CONCAT_WS(' ', p.nombres, p.apellido_paterno, p.apellido_materno) LIKE ? ESCAPE '!'";
            $params[] = '%' . strtr($name, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
        }
        $paperNumber = Validation::optionalString($search, 'numero_ficha', 50);
        if ($paperNumber !== null) {
            $where .= ' AND f.numero_ficha = ?';
            $params[] = $paperNumber;
        }
        $from = 'FROM ficha f JOIN persona p ON p.id = f.persona_id';
        $count = $this->pdo->prepare("SELECT COUNT(*) $from WHERE $where");
        $count->execute($params);
        $total = (int) $count->fetchColumn();
        $offset = ($page - 1) * $size;
        $sql = "SELECT p.id, p.tipo_documento, p.numero_documento,
            p.nombres, p.apellido_paterno, p.apellido_materno, f.id AS ficha_id,
            f.presbiterio_id, f.sede_id, f.created_by, f.created_at
            $from WHERE $where ORDER BY f.id DESC LIMIT $size OFFSET $offset";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        return ['pagina' => $page, 'tamano' => $size, 'total' => $total,
            'items' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
    }

    public function dniMatches(SessionContext $ctx, array $input): array
    {
        if ($ctx->sedeId === null) {
            throw new HttpException(422, 'sede_required', 'Se requiere una sede de captura.');
        }
        $dni = Validation::requiredString($input, 'numero_documento', 8, 8);
        if (preg_match('/^[0-9]{8}$/D', $dni) !== 1) {
            throw Validation::invalid('numero_documento', 'El DNI debe contener exactamente ocho dígitos.');
        }
        $match = "p.tipo_documento = 'DNI' AND (p.numero_documento_norm = ? OR p.numero_documento_norm LIKE ?)";
        $params = [$dni, $dni . '.%', $ctx->sedeId];
        $local = $this->pdo->prepare("SELECT f.id AS ficha_id, p.numero_documento,
                COALESCE(JSON_VALUE(f.persona_capturada_json, '$.nombres'), p.nombres) AS nombres,
                COALESCE(JSON_VALUE(f.persona_capturada_json, '$.apellido_paterno'), p.apellido_paterno) AS apellido_paterno,
                COALESCE(JSON_VALUE(f.persona_capturada_json, '$.apellido_materno'), p.apellido_materno) AS apellido_materno,
                f.created_at, u.codigo AS digitador
            FROM persona p JOIN ficha f ON f.persona_id = p.id
                JOIN usuario u ON u.id = f.created_by
            WHERE $match AND f.sede_id = ? AND f.tipo_ficha = 'PERSONA' AND f.anulada_at IS NULL
            ORDER BY f.id DESC");
        $local->execute($params);
        $outside = $this->pdo->prepare("SELECT EXISTS(SELECT 1 FROM persona p
            JOIN ficha f ON f.persona_id = p.id
            WHERE $match AND f.sede_id <> ? AND f.tipo_ficha = 'PERSONA' AND f.anulada_at IS NULL)");
        $outside->execute($params);
        return ['local' => $local->fetchAll(PDO::FETCH_ASSOC), 'otra_sede' => (bool) $outside->fetchColumn()];
    }

    public function prepareFichaCorrection(array $input, array $previous, int $author): array
    {
        $sameDocument = ($input['tipo_documento'] ?? null) === $previous['tipo_documento']
            && ($input['numero_documento'] ?? null) === $previous['numero_documento'];
        if ($sameDocument && $previous['tipo_documento'] === 'DNI') {
            $input['numero_documento'] = substr($previous['numero_documento'], 0, 8);
        }
        $data = PersonaInputValidator::normalize($input);
        $this->assertUbigeos($data['persona']);
        $personaId = (int) $previous['persona_id'];
        if (!$sameDocument) {
            if ($data['clave_identidad'] !== null) {
                $document = $this->allocateDni($data['numero_norm']);
                $data['persona']['numero_documento'] = $document;
                $data['persona']['numero_documento_norm'] = $document;
                $data['clave_identidad'] = 'DNI:' . $document;
            }
            $personaId = $this->insertPersona($data['persona'], $data['clave_identidad'], $author);
        } elseif ($previous['tipo_documento'] === 'DNI') {
            $data['persona']['numero_documento'] = $previous['numero_documento'];
        }
        $data['persona_id'] = $personaId;
        unset($data['persona']['numero_documento_norm']);
        return $data;
    }

    private function allocateDni(string $base): string
    {
        $stmt = $this->pdo->prepare('SELECT clave_identidad FROM persona
            WHERE clave_identidad = ? OR clave_identidad LIKE ? FOR UPDATE');
        $key = 'DNI:' . $base;
        $stmt->execute([$key, $key . '.%']);
        $identities = $stmt->fetchAll(PDO::FETCH_COLUMN);
        if ($identities === []) {
            return $base;
        }
        $highest = 0;
        foreach ($identities as $identity) {
            $highest = max($highest, (int) substr($identity, strlen($key) + 1));
        }
        return $base . '.' . ($highest + 1);
    }

    private function resolveLocalDniLink(SessionContext $context, int $fichaId, array $data): array
    {
        if (($data['persona']['tipo_documento'] ?? null) !== 'DNI') {
            throw Validation::invalid('ficha_vinculo_id', 'La vinculación requiere un DNI verificado.');
        }
        $stmt = $this->pdo->prepare("SELECT p.id, p.numero_documento FROM ficha f
            JOIN persona p ON p.id = f.persona_id
            WHERE f.id = ? AND f.sede_id = ? AND f.presbiterio_id = ?
                AND f.tipo_ficha = 'PERSONA' AND f.anulada_at IS NULL AND p.tipo_documento = 'DNI'
                AND (p.numero_documento_norm = ? OR p.numero_documento_norm LIKE ?) FOR UPDATE");
        $base = $data['numero_norm'];
        $stmt->execute([$fichaId, $context->sedeId, $context->presbiterioId, $base, $base . '.%']);
        $match = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($match === false) {
            throw new HttpException(409, 'identity_conflict', 'La ficha seleccionada ya no coincide. Vuelve a verificar el DNI.');
        }
        return $match;
    }

    private function resolveAttach(int $id, array $data): int
    {
        if ($data['clave_identidad'] === null) {
            throw new HttpException(422, 'identity_required', 'Adjuntar ficha por ID exige identidad documental confiable concordante.');
        }
        $stmt = $this->pdo->prepare('SELECT id, clave_identidad FROM persona WHERE id = ? FOR UPDATE');
        $stmt->execute([$id]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row === false) {
            throw new HttpException(404, 'not_found', 'Persona no encontrada.');
        }
        if (!hash_equals((string) ($row['clave_identidad'] ?? ''), $data['clave_identidad'])) {
            throw new HttpException(409, 'identity_conflict', 'Documento incompatible con la Persona indicada.');
        }
        return $id;
    }

    private function findByIdentity(string $key): ?array
    {
        $stmt = $this->pdo->prepare('SELECT id FROM persona WHERE clave_identidad = ? LIMIT 1 FOR UPDATE');
        $stmt->execute([$key]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result === false ? null : $result;
    }

    private function insertPersona(array $persona, ?string $key, int $userId): int
    {
        $persona['clave_identidad'] = $key;
        $persona['created_by'] = $userId;
        $names = array_keys($persona);
        $sql = 'INSERT INTO persona (' . implode(', ', $names) . ') VALUES ('
            . implode(', ', array_fill(0, count($names), '?')) . ')';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute(array_values($persona));
        return (int) $this->pdo->lastInsertId();
    }

    private function insertFicha(int $personaId, SessionContext $ctx, array $data, ?array $captured): int
    {
        $f = $data['ficha'];
        $stmt = $this->pdo->prepare(
            "INSERT INTO ficha (persona_id, presbiterio_id, sede_id, tipo_ficha,
                numero_ficha, fecha_papel, responsable_papel, observaciones, control_papel,
                datos_fuente_json, created_by, sesion_origen_id, persona_capturada_json)
             VALUES (?, ?, ?, 'PERSONA', ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        );
        $stmt->execute([
            $personaId, $ctx->presbiterioId, $ctx->sedeId,
            $f['numero_ficha'] ?? null, $f['fecha_papel'] ?? null,
            $f['responsable_papel'] ?? null, $f['observaciones'] ?? null,
            $f['control_papel'] ?? null, $data['datos_fuente'], $ctx->usuarioId, $ctx->sesionId, $captured === null ? null : Json::encode($captured),
        ]);
        return (int) $this->pdo->lastInsertId();
    }

    private function assertSede(SessionContext $ctx): void
    {
        $stmt = $this->pdo->prepare("SELECT 1 FROM organizacion WHERE id = ? AND padre_id = ?
            AND tipo = 'SEDE' AND activo = 1 LIMIT 1");
        $stmt->execute([$ctx->sedeId, $ctx->presbiterioId]);
        if ($stmt->fetchColumn() === false) {
            throw new HttpException(403, 'invalid_context', 'La sede no pertenece al contexto activo.');
        }
    }

    private function assertUbigeos(array $persona): void
    {
        $previous = null;
        foreach (['ubigeo_dpto_codigo' => ['DEPARTAMENTO', 2],
                   'ubigeo_prov_codigo' => ['PROVINCIA', 4],
                   'ubigeo_dist_codigo' => ['DISTRITO', 6]] as $field => [$tipo, $len]) {
            $code = $persona[$field] ?? null;
            if ($code === null) {
                if ($previous !== null) {
                    // Los hijos se validan únicamente si el padre también existe.
                    $previous = null;
                }
                continue;
            }
            if (!is_string($code) || preg_match('/^[0-9]{' . $len . '}$/D', $code) !== 1) {
                throw Validation::invalid($field, 'Código ubigeo inválido.');
            }
            if ($tipo !== 'DEPARTAMENTO' && $previous === null) {
                throw Validation::invalid($field, 'Seleccione primero el ubigeo padre.');
            }
            $stmt = $this->pdo->prepare('SELECT padre_codigo FROM ubigeo WHERE codigo = ? AND tipo = ? AND activo = 1');
            $stmt->execute([$code, $tipo]);
            $parent = $stmt->fetchColumn();
            if ($parent === false || ($tipo !== 'DEPARTAMENTO' && (string) $parent !== $previous)) {
                throw Validation::invalid($field, 'Ubigeo inexistente o jerarquía incompatible.');
            }
            $previous = $code;
        }
    }

    /** @return array{status:int,body:array<string,mixed>} */
    private function replay(array $row, string $hash): array
    {
        if (!hash_equals((string) $row['payload_hash'], $hash)) {
            throw new HttpException(409, 'idempotency_conflict', 'La clave ya se utilizó para otra operación.');
        }
        $body = Json::decodeObject($row['response_json'] === null ? null : (string) $row['response_json']);
        if ($body === null || (int) $row['response_status'] !== 201) {
            throw new HttpException(409, 'idempotency_pending', 'Operación en curso o respuesta incompleta.');
        }
        return ['status' => 201, 'body' => $body];
    }

    /** @return array<string,mixed> */
    private function fichaDto(array $row, SessionContext $ctx): array
    {
        return [
            'ficha_id' => (int) $row['ficha_id'], 'tipo_ficha' => $row['tipo_ficha'],
            'presbiterio_id' => (int) $row['presbiterio_id'],
            'sede_id' => (int) $row['sede_id'],
            'created_by' => (int) $row['created_by'],
            'version' => (int) $row['version'],
            'fecha_papel' => $row['fecha_papel'],
            'observaciones' => $row['observaciones'],
            'control_papel' => $row['control_papel'],
            'datos_fuente' => Json::decodeObject($row['datos_fuente_json'] === null ? null : (string) $row['datos_fuente_json']),
            'puede_editar' => $this->mayEditFicha($ctx, (int) $row['created_by']),
        ];
    }

    private function mayEditFicha(SessionContext $context, int $author): bool
    {
        return $context->perfil === 'ADMIN' || ($context->perfil === 'DIGITADOR' && $context->usuarioId === $author);
    }

    private function rollback(): void
    {
        if ($this->pdo->inTransaction()) {
            $this->pdo->rollBack();
        }
    }
}
