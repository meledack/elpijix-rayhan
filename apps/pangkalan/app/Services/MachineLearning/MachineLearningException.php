<?php

namespace App\Services\MachineLearning;

use RuntimeException;

class MachineLearningException extends RuntimeException
{
    public function __construct(string $message, public readonly ?string $detail = null)
    {
        parent::__construct($message);
    }
}
