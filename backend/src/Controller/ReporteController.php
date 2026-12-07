<?php

declare(strict_types=1);

namespace Pcd\Controller;

use Pcd\Database\Db;
use Pcd\Http\HttpException;
use Pcd\Http\Middleware\AuthMiddleware;
use Pcd\Http\Request;
use Pcd\Http\Response;
use Pcd\Service\AvanceService;
use Pcd\Service\ResumenAvanceService;

final class ReporteController
{
    public static function avance(Request $request): void
    {
        self::requireReportAccess();
        $service = new AvanceService(Db::fromEnv()->pdo());
        Response::json($request, 200, $service->summary($request->query));
    }

    public static function resumenAvance(Request $request): void
    {
        self::requireReportAccess();
        $service = new ResumenAvanceService(Db::fromEnv()->pdo());
        Response::json($request, 200, $service->summary());
    }

    private static function requireReportAccess(): void
    {
        $context = AuthMiddleware::requireSession();
        if (!in_array($context->perfil, ['ADMIN', 'REPORTES'], true)) {
            throw new HttpException(403, 'forbidden', 'El informe nacional requiere ADMIN o REPORTES.');
        }
    }
}
