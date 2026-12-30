<?php
declare(strict_types=1);
namespace SSC;

final class AppError extends \RuntimeException
{
    public function __construct(string $message, public readonly int $status = 422, public readonly array $details = [])
    {
        parent::__construct($message);
    }
}
