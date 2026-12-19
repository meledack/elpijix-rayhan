<?php

namespace App\Services\Ai;

use RuntimeException;

class AiException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly bool $rotatable = false,
        public readonly int $cooldownSeconds = 0,
        public readonly ?int $providerStatus = null,
        public readonly ?string $detail = null,
    ) {
        parent::__construct($message);
    }
}
