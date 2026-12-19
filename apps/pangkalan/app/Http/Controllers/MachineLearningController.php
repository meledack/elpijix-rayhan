<?php

namespace App\Http\Controllers;

use App\Services\MachineLearning\MachineLearningClient;
use App\Services\MachineLearning\MachineLearningException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class MachineLearningController extends Controller
{
    public function index(Request $request, MachineLearningClient $ml): View
    {
        $insights = null;
        $error = null;

        try {
            $insights = $ml->insights($request->boolean('refresh'));
        } catch (MachineLearningException $e) {
            $error = $e->getMessage();
        }

        return view('machine_learning.index', [
            'insights' => $insights,
            'error' => $error,
            'mlUrl' => config('ml.base_url'),
            'mlEnabled' => $ml->enabled(),
        ]);
    }

    public function train(MachineLearningClient $ml): RedirectResponse
    {
        try {
            $result = $ml->train();

            return back()->with(
                'sukses',
                'Model ML berhasil dilatih ulang dalam '.($result['training_seconds'] ?? '-').' detik. '
                .'Mode data: '.strtoupper((string) ($result['data_mode'] ?? '-')).'.'
            );
        } catch (MachineLearningException $e) {
            return back()->with('gagal', $e->getMessage());
        }
    }
}
