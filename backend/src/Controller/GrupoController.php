<?php

declare(strict_types=1);

namespace Pcd\Controller;

use Pcd\Database\Db;
use Pcd\Http\Middleware\AuthMiddleware;
use Pcd\Http\Request;
use Pcd\Http\Response;
use Pcd\Service\GrupoService;
use Pcd\Support\Validation;

final class GrupoController
{
    public static function identifyLeader(Request $request): void
    {
        $context = AuthMiddleware::requireOperationalSession();
        AuthMiddleware::requireCsrf($request);
        $data = (new GrupoService(Db::fromEnv()->pdo()))->identifyLeader($request->json(), $context);
        Response::json($request, 200, $data);
    }

    public static function existingGroups(Request $request): void
    {
        $context = AuthMiddleware::requireOperationalSession();
        $name = Validation::requiredString($request->query, 'nombre', 1, 220);
        $data = (new GrupoService(Db::fromEnv()->pdo()))->existingGroups($context, $name);
        Response::json($request, 200, $data);
    }

    public static function create(Request $request, array $params): void
    {
        $context = AuthMiddleware::requireSessionAndCsrf($request);
        $id = Validation::requiredInt($params, 'id');
        $data = (new GrupoService(Db::fromEnv()->pdo()))->create(
            $context, $id, $request->json(), $request->header('idempotency-key')
        );
        Response::json($request, 201, $data);
    }
}
