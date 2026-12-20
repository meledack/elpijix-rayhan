<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Batasi akses halaman berdasar peran pengguna (admin / petugas / warga).
 * Contoh penggunaan: ->middleware('role:admin') atau ->middleware('role:petugas,warga').
 *
 * Aturan penolakan:
 * - Request JSON/AJAX dan halaman dasbor per peran (`/dashboard/{role}`) ditolak tegas 403.
 * - Halaman web lain diarahkan ke dasbor peran pengguna dengan pesan `gagal`
 *   (kecuali tujuan sama dengan halaman saat ini, agar tidak terjadi redirect berulang).
 */
class RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user) {
            return redirect()->route('login');
        }

        if ($roles !== [] && ! in_array($user->role, $roles, true)) {
            $pesan = 'Maaf, halaman ini hanya untuk peran: '.implode(', ', $roles).'.';

            if ($request->expectsJson() || $request->routeIs('dashboard.*')) {
                abort(403, $pesan);
            }

            $tujuan = $user->halamanAwal();

            // Cegah redirect berulang bila halaman awal pun tidak berhak.
            if ($request->fullUrl() === $tujuan) {
                abort(403, $pesan);
            }

            return redirect()->to($tujuan)
                ->with('gagal', 'Halaman tersebut tidak tersedia untuk peran "'.$user->role.'".');
        }

        return $next($request);
    }
}
