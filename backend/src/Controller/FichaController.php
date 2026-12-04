<?php

declare(strict_types=1);

namespace Pcd\Controller;

use Pcd\Database\Db;
use Pcd\Http\Middleware\AuthMiddleware;
use Pcd\Http\Request;
use Pcd\Http\Response;
use Pcd\Service\FichaService;
use Pcd\Support\Validation;

final class FichaController
{
    public static function today(Request $request): void
    {
        $context = AuthMiddleware::requireOperationalSession();
        Response::json($request, 200, (new FichaService(Db::fromEnv()->pdo()))->list($context, $request->query, false));
    }

    public static function search(Request $request): void
    {
        $context = AuthMiddleware::requireOperationalSession();
        AuthMiddleware::requireCsrf($request);
        Response::json($request, 200, (new FichaService(Db::fromEnv()->pdo()))->list($context, $request->json(), true));
    }

    public static function detail(Request $request, array $params): void
    {
        $context = AuthMiddleware::requireOperationalSession();
        $id = Validation::requiredInt($params, 'id');
        Response::json($request, 200, (new FichaService(Db::fromEnv()->pdo()))->detail($context, $id));
    }

    public static function update(Request $request, array $params): void
    {
        self::modify($request, $params, false);
    }

    public static function annul(Request $request, array $params): void
    {
        self::modify($request, $params, true);
    }

    private static function modify(Request $request, array $params, bool $annul): void
    {
        $context = AuthMiddleware::requireOperationalSession();
        AuthMiddleware::requireCsrf($request);
        $id = Validation::requiredInt($params, 'id');
        Response::json($request, 200, (new FichaService(Db::fromEnv()->pdo()))
            ->modify($context, $id, $request->json(), $request->requestId, $annul));
    }
}
