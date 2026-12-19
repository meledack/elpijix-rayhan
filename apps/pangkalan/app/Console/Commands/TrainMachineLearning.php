<?php

namespace App\Console\Commands;

use App\Services\MachineLearning\MachineLearningClient;
use App\Services\MachineLearning\MachineLearningException;
use Illuminate\Console\Command;

class TrainMachineLearning extends Command
{
    protected $signature = 'ml:train';

    protected $description = 'Latih ulang seluruh model Machine Learning E-LPG Rayhan';

    public function handle(MachineLearningClient $ml): int
    {
        $this->components->info('Menghubungi layanan ML...');

        try {
            $result = $ml->train();
        } catch (MachineLearningException $e) {
            $this->components->error($e->getMessage());

            return self::FAILURE;
        }

        $this->components->info('Model ML berhasil dilatih ulang.');
        $this->table(
            ['Metrik', 'Nilai'],
            [
                ['Mode data', strtoupper((string) ($result['data_mode'] ?? '-'))],
                ['Durasi', ($result['training_seconds'] ?? '-').' detik'],
                ['Forecast', ($result['summary']['forecast_method'] ?? '-').' · total '.($result['summary']['forecast_total'] ?? '-')],
                ['Segmentasi', $result['summary']['segments'] ?? '-'],
                ['Churn', $result['summary']['churn'] ?? '-'],
                ['Anomali', $result['summary']['anomalies'] ?? '-'],
                ['Risiko stok', json_encode($result['summary']['stock_risk'] ?? [], JSON_UNESCAPED_UNICODE)],
            ]
        );

        return self::SUCCESS;
    }
}
