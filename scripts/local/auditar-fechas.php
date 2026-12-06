<?php

declare(strict_types=1);

use Pcd\Database\Db;
use Pcd\Http\HttpException;
use Pcd\Support\CaptureDate;
use Pcd\Support\Json;

if (PHP_SAPI !== 'cli') {
    exit(1);
}
require dirname(__DIR__, 2) . '/backend/vendor/autoload.php';

$db = Db::fromEnv()->pdo();
$db->setAttribute(PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
$cutoff = CaptureDate::yesterday();
fputcsv(STDOUT, ['origen', 'id', 'campo', 'observacion'], ',', '"', '');

function inspect(array $dates, string $source, int $id, string $cutoff): void
{
    $valid = [];
    foreach ($dates as $field => $value) {
        try {
            $valid[$field] = CaptureDate::parse($value, $field, $cutoff);
        } catch (HttpException $error) {
            fputcsv(STDOUT, [$source, $id, $field, $error->getMessage()], ',', '"', '');
        }
    }
    $birth = $valid['fecha_nacimiento'] ?? null;
    foreach (['fecha_papel', 'fecha_condicion', 'responsabilidades.fecha_desde', 'responsabilidades.otra_fecha_desde'] as $field) {
        try {
            CaptureDate::ordered($valid[$field] ?? null, $birth, $field, 'Fecha anterior al nacimiento.');
        } catch (HttpException $error) {
            fputcsv(STDOUT, [$source, $id, $field, $error->getMessage()], ',', '"', '');
        }
    }
}

foreach ($db->query('SELECT id, fecha_nacimiento, fecha_condicion FROM persona') as $row) {
    inspect(['fecha_nacimiento' => $row['fecha_nacimiento'], 'fecha_condicion' => $row['fecha_condicion']], 'persona', $row['id'], $cutoff);
}

$sql = 'SELECT f.id, f.tipo_ficha, f.fecha_papel, f.persona_capturada_json, f.datos_fuente_json,
              p.fecha_nacimiento, p.fecha_condicion, g.fecha_inicio
        FROM ficha f JOIN persona p ON p.id = f.persona_id
        LEFT JOIN grupo_crecer g ON g.ficha_id = f.id';
foreach ($db->query($sql) as $row) {
    $dates = ['fecha_papel' => $row['fecha_papel']];
    if ($row['tipo_ficha'] === 'PERSONA') {
        $snapshot = Json::decodeObject($row['persona_capturada_json']) ?? [];
        $person = array_replace($row, $snapshot);
        $source = Json::decodeObject($row['datos_fuente_json']) ?? [];
        $dates += [
            'fecha_nacimiento' => $person['fecha_nacimiento'],
            'fecha_condicion' => $person['fecha_condicion'],
            'responsabilidades.fecha_desde' => $source['responsabilidades']['fecha_desde'] ?? null,
            'responsabilidades.otra_fecha_desde' => $source['responsabilidades']['otra_fecha_desde'] ?? null,
        ];
    } else {
        $dates['fecha_inicio'] = $row['fecha_inicio'];
    }
    inspect($dates, 'ficha', $row['id'], $cutoff);
}
