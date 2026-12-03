<?php

declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);

if ($path === '/api/v1' || (is_string($path) && str_starts_with($path, '/api/v1/'))) {
    require __DIR__ . '/backend/public/index.php';
    return true;
}

return false;
