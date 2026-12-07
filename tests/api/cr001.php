<?php

declare(strict_types=1);

use Pcd\Database\Db;
use Pcd\Http\HttpException;
use Pcd\Service\AuthService;
use Pcd\Service\SedeService;
use Pcd\Service\ResumenAvanceService;

require dirname(__DIR__, 2) . '/backend/vendor/autoload.php';

function check(bool $condition, string $case): void
{
    if (!$condition) {
        throw new RuntimeException('CR-001: ' . $case);
    }
    echo 'PASS ' . $case . PHP_EOL;
}

function expectStatus(int $status, callable $action, string $case): void
{
    try {
        $action();
    } catch (HttpException $error) {
        check($error->status === $status, $case);
        return;
    }
    check(false, $case);
}

$pdo = Db::fromEnv()->pdo();
$auth = new AuthService($pdo);
$sedes = new SedeService($pdo);
$lim = (int) $pdo->query("SELECT id FROM organizacion WHERE codigo='LIM'")->fetchColumn();
$fixed = (int) $pdo->query("SELECT id FROM organizacion WHERE codigo='LIM-S001'")->fetchColumn();
$other = (int) $pdo->query("SELECT id FROM organizacion WHERE codigo='LIM-S002'")->fetchColumn();
$token = bin2hex(random_bytes(24));
$account = $auth->authenticate($lim, 'LIM-S001-DIG-01', (string) getenv('PCD_UAT_DIGITADOR_PASSWORD'), null, null);
$digitador = $auth->createSession($account['usuario'], $lim, $token, null, null);
check($digitador->sedeId === $fixed && $auth->current($token)->sedeId === $fixed, 'CR001-02 sede desde la cuenta');
expectStatus(403, fn () => $auth->changeSede($digitador, $other), 'CR001-03 cambio de sede denegado');

$payload = ['nombre_oficial' => 'Sede sintética CR-001', 'ubigeo_codigo' => '15'];
$key = 'cr001-' . bin2hex(random_bytes(12));
expectStatus(403, fn () => $sedes->create($digitador, $payload, $key, 'cr001-test'), 'CR001-07 alta denegada a DIGITADOR');
$account = $auth->authenticate($lim, 'REPORTES-NAC', (string) getenv('PCD_REPORTES_PASSWORD'), null, null);
$reportes = $auth->createSession($account['usuario'], $lim, bin2hex(random_bytes(24)), null, null);
expectStatus(403, fn () => $sedes->create($reportes, $payload, $key, 'cr001-test'), 'CR001-07 alta denegada a REPORTES');
$account = $auth->authenticate($lim, 'ADMIN-NAC', (string) getenv('PCD_ADMIN_PASSWORD'), null, null);
$admin = $auth->createSession($account['usuario'], $lim, bin2hex(random_bytes(24)), null, null);
check($auth->changeSede($admin, $other)->sedeId === $other, 'CR001-03 ADMIN conserva selector');

$created = $sedes->create($admin, $payload, $key, 'cr001-test');
$sedeId = (int) $created['body']['id'];
$count = $pdo->prepare("SELECT COUNT(*) FROM usuario WHERE sede_id=? AND perfil='DIGITADOR' AND activo=0");
$count->execute([$sedeId]);
check($created['status'] === 201 && count($created['body']['digitadores']) === 5
    && (int) $count->fetchColumn() === 5, 'CR001-04 cinco nuevas cuentas inactivas');
$audit = $pdo->prepare("SELECT COUNT(*) FROM auditoria_evento WHERE accion='SEDE_CREADA' AND recurso_id=?");
$audit->execute([$sedeId]);
check((int) $audit->fetchColumn() === 1, 'CR001-04 auditoría de alta');
check($created == $sedes->create($admin, $payload, $key, 'cr001-test-replay'), 'CR001-05 respuesta idempotente');
expectStatus(409, fn () => $sedes->create($admin, ['nombre_oficial' => 'Otra sede', 'ubigeo_codigo' => '15'], $key, 'cr001-test-conflict'), 'CR001-05 conflicto idempotente');

$pdo->exec("CREATE TRIGGER cr001_reject_user BEFORE INSERT ON usuario FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Fallo sintético'");
try {
    try {
        $sedes->create($admin, ['nombre_oficial' => 'Sede de reversión', 'ubigeo_codigo' => '15'], $key . '-rollback', 'cr001-test-rollback');
        check(false, 'CR001-06 se esperaba el fallo sintético');
    } catch (PDOException $error) {
        check($error->getCode() === '45000', 'CR001-06 se detectó el fallo de alta');
    }
} finally {
    $pdo->exec('DROP TRIGGER cr001_reject_user');
}
check((int) $pdo->query("SELECT COUNT(*) FROM organizacion WHERE nombre='Sede de reversión'")->fetchColumn() === 0, 'CR001-06 alta revertida');

$pdo->exec('UPDATE usuario SET sede_id=' . $other . ' WHERE id=' . $digitador->usuarioId);
expectStatus(401, fn () => $auth->current($token), 'CR001-03 sesión revocada tras reasignación');

$account = $auth->authenticate($lim, 'LIM-S001-DIG-02', (string) getenv('PCD_UAT_DIGITADOR_PASSWORD'), null, null);
$otherDigitador = $auth->createSession($account['usuario'], $lim, bin2hex(random_bytes(24)), null, null);
$persona = new Pcd\Service\PersonaService($pdo);
$document = ['tipo_documento' => 'DNI', 'numero_documento' => '00000041'];
$identity = ['nombres' => 'Líder sintético', 'apellido_paterno' => 'Prueba', 'apellido_materno' => 'UAT', 'telefono' => '999000001'];
$person = $persona->create($otherDigitador, $document + $identity, $key . '-person');
$homonym = $persona->create($otherDigitador, ['numero_documento' => '00000042'] + $document + $identity, $key . '-homonym');
$personId = $person['body']['persona_id'];
$groups = new Pcd\Service\GrupoService($pdo);
check((int) $groups->identifyLeader($document)['id'] === $personId, 'I03-01 la identidad distingue homónimos');
expectStatus(404, fn () => $groups->identifyLeader(['numero_documento' => '00000043'] + $document), 'I03-02 requiere Persona previa');
$digitador = $auth->createSession(
    $auth->authenticate($lim, 'LIM-S001-DIG-03', (string) getenv('PCD_UAT_DIGITADOR_PASSWORD'), null, null)['usuario'],
    $lim, bin2hex(random_bytes(24)), null, null,
);
$gc = $document + ['nombre' => 'Grupo sintético', 'capacidad' => 12, 'cantidad_integrantes_aprox' => 4, 'grupo_ya_existe' => false];
expectStatus(409, fn () => $groups->create($digitador, $homonym['body']['persona_id'], $gc, $key . '-wrong'), 'I03-01 no vincula al homónimo');
$before = $persona->detail($otherDigitador, $personId);
$todayLima = (new DateTimeImmutable('today', new DateTimeZone('America/Lima')))->format('Y-m-d');
expectStatus(422, fn () => $groups->create($digitador, $personId, $gc + ['fecha_inicio' => $todayLima], $key . '-date'),
    'FECHA-GC-01 rechaza hoy en Lima');
expectStatus(422, fn () => $groups->create($digitador, $personId, $gc + ['fecha_papel' => '0226-06-02'], $key . '-paper-date'),
    'FECHA-GC-02 rechaza año fuera del rango');
$saved = $groups->create($digitador, $personId, $gc, $key . '-gc');
check($before === $persona->detail($otherDigitador, $personId), 'I03-03 conserva Persona ajena');
$stmt = $pdo->prepare('SELECT capacidad, cantidad_integrantes_aprox, f.sede_id, f.created_by, f.sesion_origen_id
    FROM grupo_crecer g JOIN ficha f ON f.id=g.ficha_id WHERE g.id=?');
$stmt->execute([$saved['grupo_id']]);
$record = $stmt->fetch();
check((int) $record['capacidad'] === 12 && (int) $record['cantidad_integrantes_aprox'] === 4, 'I03-05 conserva ambos conteos');
check((int) $record['sede_id'] === $fixed && (int) $record['created_by'] === $digitador->usuarioId, 'I03-06 sede y actor de la sesión');
check((int) $record['sesion_origen_id'] === $digitador->sesionId, 'I03-AUD sesión exacta del alta GC');
$match = $groups->existingGroups($digitador, 'Grupo sintético');
check(count($match) === 1 && (int) $match[0]['lider_persona_id'] === $personId
    && $match[0]['lider_nombre'] === 'Líder sintético Prueba UAT', 'I03-04 muestra grupo y líder');
check($groups->create($digitador, $personId, $gc, $key . '-gc') == $saved, 'I03 reintento idempotente');

$summary = (new ResumenAvanceService($pdo))->summary();
$sites = array_column($summary['filas'], null, 'sede_id');
check(($sites[$fixed]['personas'] ?? null) === 2 && ($sites[$fixed]['lideres'] ?? null) === 1
    && ($sites[$fixed]['dias']->{$summary['hoy']} ?? null) === [2, 1]
    && ($sites[$fixed]['digitadores_hoy'] ?? null) === 2
    && ($sites[$sedeId]['personas'] ?? null) === 0 && ($sites[$sedeId]['asignados'] ?? null) === 5,
    'CF01 CR-001 cuenta Personas y líderes por sede e incluye sedes sin actividad');

$operation = new Pcd\Service\FichaService($pdo);
$fichaGc = $saved['ficha_id'];
$fichaPerson = $person['body']['ficha_id'];
$today = $operation->list($digitador, [], false);
check(array_column($today['items'], 'ficha_id') === [$fichaGc], 'CONSULTA-01 solo fichas propias de hoy');
$search = $operation->list($digitador, ['dni' => '00000041'], true);
check(count($search['items']) === 2 && !$operation->detail($digitador, $fichaPerson)['puede_editar'],
    'CONSULTA-02 fichas ajenas de la sede en solo lectura');
expectStatus(403, fn () => $operation->modify($digitador, $fichaPerson, ['version' => 1], $key . '-denied', false),
    'CONSULTA-03 bloquea edición ajena en el servidor');
expectStatus(403, fn () => $operation->modify($otherDigitador, $fichaGc, ['version' => 1], $key . '-denied-gc', true),
    'CONSULTA-04 bloquea anulación ajena');

$sibling = $persona->create($otherDigitador, $document + $identity, $key . '-shared-person')['body'];
$corrected = $operation->modify($otherDigitador, $fichaPerson, ['version' => 1, 'numero_documento' => '00000042']
    + $document + $identity, $key . '-correct-person', false);
check($corrected['persona']['numero_documento'] === '00000042.1'
    && $operation->detail($digitador, $fichaGc)['persona_id'] === $personId
    && $operation->detail($digitador, $fichaGc)['persona']['numero_documento'] === '00000041'
    && $operation->detail($otherDigitador, $sibling['ficha_id'])['persona']['numero_documento'] === '00000041',
    'CONSULTA-05 corrige DNI solo en la ficha editada y deja intactas las demás fichas');
$edited = $operation->modify($digitador, $fichaGc,
    ['version' => 1, 'persona_id' => $personId, 'observaciones' => 'Corrección sintética'] + $gc,
    $key . '-edit-gc', false);
check($edited['version'] === 2 && $edited['datos']['observaciones'] === 'Corrección sintética',
    'CONSULTA-06 edita GC con su líder original');
expectStatus(409, fn () => $operation->modify($digitador, $fichaGc, ['version' => 1], $key . '-stale', true),
    'CONSULTA-07 la anulación valida la versión');
$changedLeader = $operation->modify($digitador, $fichaGc,
    ['version' => 2, 'persona_id' => $homonym['body']['persona_id'], 'numero_documento' => '00000042'] + $gc,
    $key . '-change-leader', false);
check($changedLeader['persona_id'] === $homonym['body']['persona_id'] && $changedLeader['version'] === 3
    && $operation->detail($otherDigitador, $homonym['body']['ficha_id'])['version'] === 1,
    'CONSULTA-07B cambia el vínculo sin modificar la ficha del nuevo líder');
$operation->modify($digitador, $fichaGc, ['version' => 3], $key . '-annul', true);
check($operation->list($digitador, [], false)['items'] === [] && $groups->existingGroups($digitador, 'Grupo sintético') === [],
    'CONSULTA-08 la ficha anulada sale de la consulta y de coincidencias');
$stmt = $pdo->prepare("SELECT f.anulada_at, a.usuario_id, a.sesion_id
    FROM ficha f JOIN auditoria_evento a ON a.recurso_id = f.id AND a.recurso_tipo = 'FICHA'
    WHERE f.id = ? AND a.accion = 'FICHA_ANULADA'");
$stmt->execute([$fichaGc]);
$annulled = $stmt->fetch();
check($annulled && $annulled['anulada_at'] && (int) $annulled['usuario_id'] === $digitador->usuarioId
    && (int) $annulled['sesion_id'] === $digitador->sesionId, 'CONSULTA-09 conserva fila y auditoría de anulación');
