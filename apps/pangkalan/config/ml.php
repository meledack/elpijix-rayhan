<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Layanan Machine Learning
    |--------------------------------------------------------------------------
    |
    | Service Python (FastAPI + NumPy) berjalan terpisah dari Laravel.
    | Nilai token harus sama dengan ML_SERVICE_TOKEN di .env service ML.
    |
    */

    'enabled' => (bool) env('ML_SERVICE_ENABLED', true),

    'base_url' => rtrim((string) env('ML_SERVICE_URL', 'http://127.0.0.1:8100'), '/'),

    'token' => (string) env('ML_SERVICE_TOKEN', ''),

    'timeout' => (int) env('ML_SERVICE_TIMEOUT', 90),

    'connect_timeout' => (int) env('ML_SERVICE_CONNECT_TIMEOUT', 5),

    'cache_ttl' => (int) env('ML_CACHE_TTL', 300),

];
