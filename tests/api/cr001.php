<?php

declare(strict_types=1);

use Pcd\Database\Db;
use Pcd\Http\HttpException;
use Pcd\Service\AuthService;
use Pcd\Service\SedeService;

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
check($created === $sedes->create($admin, $payload, $key, 'cr001-test-replay'), 'CR001-05 respuesta idempotente');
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
