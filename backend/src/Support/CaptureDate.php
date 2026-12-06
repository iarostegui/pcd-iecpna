<?php

declare(strict_types=1);

namespace Pcd\Support;

use DateTimeImmutable;
use DateTimeZone;

final class CaptureDate
{
    public const MINIMUM = '1900-01-01';

    public static function yesterday(?DateTimeImmutable $now = null): string
    {
        return ($now ?? Clock::now())->setTimezone(new DateTimeZone('America/Lima'))
            ->modify('-1 day')->format('Y-m-d');
    }

    public static function parse(mixed $value, string $field, ?string $maximum = null): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (!is_string($value) || preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D', $value, $parts) !== 1) {
            throw Validation::invalid($field, 'Indique una fecha con cuatro dígitos de año (AAAA-MM-DD).');
        }
        if (!checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])) {
            throw Validation::invalid($field, 'Indique una fecha que exista en el calendario.');
        }
        if ($value < self::MINIMUM) {
            throw Validation::invalid($field, 'La fecha debe ser igual o posterior al 01/01/1900.');
        }
        if ($value > ($maximum ?? self::yesterday())) {
            throw Validation::invalid($field, 'La fecha debe ser de ayer o anterior (hora de Lima).');
        }
        return $value;
    }

    public static function ordered(?string $value, ?string $earliest, string $field, string $message): void
    {
        if ($value !== null && $earliest !== null && $value < $earliest) {
            throw Validation::invalid($field, $message);
        }
    }
}
