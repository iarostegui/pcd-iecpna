<?php

declare(strict_types=1);

// Si el DocumentRoot está separado del paquete, indica aquí la ruta privada absoluta.
$entrypoint = dirname(__DIR__) . '/backend/public/index.php';

if (!is_readable($entrypoint)) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":{"code":"api_unavailable","message":"API no disponible."}}';
    return;
}

require $entrypoint;
