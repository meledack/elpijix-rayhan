<?php

namespace App\Http\Controllers\Api\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class HealthController extends ApiController
{
    public function __invoke(): JsonResponse
    {
        $database = 'ok';

        try {
            DB::select('select 1');
        } catch (\Throwable $error) {
            $database = 'error';
        }

        return $this->ok([
            'status' => $database === 'ok' ? 'ok' : 'degraded',
            'app' => 'E-LPG Rayhan',
            'api_version' => 'v1',
            'laravel' => app()->version(),
            'php' => PHP_VERSION,
            'database' => $database,
            'sanctum' => class_exists(\Laravel\Sanctum\Sanctum::class),
            'time' => now()->toIso8601String(),
        ], 'Status API.');
    }
}
