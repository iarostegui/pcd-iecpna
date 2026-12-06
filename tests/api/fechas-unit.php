<?php

declare(strict_types=1);

use Pcd\Http\HttpException;
use Pcd\Support\CaptureDate;
use Pcd\Support\Validation;

$source = dirname(__DIR__, 2) . '/backend/src/';
foreach (['Http/HttpException', 'Support/Clock', 'Support/Validation', 'Support/CaptureDate'] as $class) {
    require $source . $class . '.php';
}

function equal(mixed $actual, mixed $expected): void
{
    if ($actual !== $expected) {
        throw new RuntimeException('Resultado inesperado: ' . var_export([$actual, $expected], true));
    }
}

function invalid(callable $call, string $field): void
{
    try {
        $call();
    } catch (HttpException $error) {
        equal($error->status, 422);
        equal($error->details['campo'], $field);
        return;
    }
    throw new RuntimeException('La fecha inválida no fue rechazada.');
}

$beforeMidnight = new DateTimeImmutable('2026-12-06T04:59:59Z');
$midnight = new DateTimeImmutable('2026-12-06T05:00:00Z');
equal(CaptureDate::yesterday($beforeMidnight), '2026-12-04');
$max = CaptureDate::yesterday($midnight);
equal($max, '2026-12-05');
foreach ([null, '', '1900-01-01', '2024-02-29', $max] as $accepted) {
    equal(CaptureDate::parse($accepted, 'fecha', $max), $accepted === '' ? null : $accepted);
}
foreach (['1899-12-31', '0226-06-02', '0026-06-02', '20266-06-02', '1900-02-29', '2026-02-31', '2026-12-06', '2026-12-07', 123] as $rejected) {
    invalid(static fn () => CaptureDate::parse($rejected, 'fecha', $max), 'fecha');
}
invalid(static fn () => CaptureDate::ordered('2000-01-01', '2000-01-02', 'fecha_condicion', 'Cronología'), 'fecha_condicion');
equal(Validation::optionalDate(['hasta' => '2026-12-06'], 'hasta')->format('Y-m-d'), '2026-12-06');
echo "Fechas de captura: 18 casos OK\n";
