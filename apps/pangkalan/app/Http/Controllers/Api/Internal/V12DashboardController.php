<?php

namespace App\Http\Controllers\Api\Internal;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\V12Bridge;
use App\Services\V12Snapshot;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class V12DashboardController extends Controller
{
    public function __invoke(Request $request, V12Bridge $bridge, V12Snapshot $snapshot): JsonResponse
    {
        if (! $bridge->enabled()) {
            return response()->json([
                'success' => false,
                'message' => 'Jembatan data V12 belum dikonfigurasi.',
            ], 503);
        }

        $identity = $bridge->verifyInternal($request);
        if ($identity === null) {
            return response()->json([
                'success' => false,
                'message' => 'Tanda tangan permintaan internal tidak valid.',
            ], 401);
        }

        if (! in_array($identity['role'], ['admin', 'petugas', 'warga'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Peran tidak dikenali.',
            ], 422);
        }

        $user = User::whereRaw('LOWER(email) = ?', [$identity['email']])->first();
        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'Akun pangkalan tidak ditemukan.',
            ], 404);
        }
        if ($user->role !== $identity['role']) {
            return response()->json([
                'success' => false,
                'message' => 'Peran akun tidak sinkron dengan sesi.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'data' => $snapshot->build($user),
        ]);
    }
}
