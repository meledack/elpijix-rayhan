<?php

namespace App\Http\Controllers;

use App\Models\Pelanggan;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class AuthController extends Controller
{
    /** Halaman login. */
    public function showLogin(): View
    {
        return view('auth.login', [
            'lokasi' => Setting::lokasi(),
            'hargaGas' => Setting::hargaGas3kg(),
        ]);
    }

    /** Proses login (email + password) dengan pembatasan percobaan. */
    public function login(Request $request): RedirectResponse
    {
        $kredensial = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $kunci = Str::lower($kredensial['email']).'|'.$request->ip();

        if (RateLimiter::tooManyAttempts($kunci, 5)) {
            $detik = RateLimiter::availableIn($kunci);

            throw ValidationException::withMessages([
                'email' => 'Terlalu banyak percobaan masuk. Silakan coba lagi dalam '.$detik.' detik.',
            ]);
        }

        if (! Auth::attempt($kredensial, $request->boolean('remember'))) {
            RateLimiter::hit($kunci, 60);

            throw ValidationException::withMessages([
                'email' => 'Email atau password yang dimasukkan salah.',
            ]);
        }

        RateLimiter::clear($kunci);
        $request->session()->regenerate();

        return redirect()->intended(Auth::user()->halamanAwal())
            ->with('sukses', 'Selamat datang, '.Auth::user()->name.'!');
    }

    /** Proses logout. */
    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login')->with('sukses', 'Anda telah keluar dari sistem.');
    }

    /** Daftar akun pelanggan. Akun staf hanya dibuat oleh administrator. */
    public function showRegister(): View
    {
        return view('auth.register', [
            'lokasi' => Setting::lokasi(),
            'hargaGas' => Setting::hargaGas3kg(),
        ]);
    }

    public function register(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:180', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'telepon' => ['required', 'string', 'max:20'],
            'alamat' => ['required', 'string', 'max:500'],
        ], [
            'password.min' => 'Password minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi password tidak sama.',
        ]);

        // Peran tidak lagi diambil dari input publik — cegah pendaftaran staf liar.
        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => $data['password'],
            'role' => 'pelanggan',
            'telepon' => $data['telepon'],
            'alamat' => $data['alamat'],
        ]);

        // Akun pelanggan langsung terhubung ke data pelanggan (untuk memesan sendiri).
        Pelanggan::create([
            'user_id' => $user->id,
            'kode_pelanggan' => Pelanggan::kodeBaru(),
            'nama' => $data['name'],
            'telepon' => $data['telepon'],
            'alamat' => $data['alamat'],
            'saldo' => 0,
            'status' => 'aktif',
        ]);

        Auth::attempt(['email' => $data['email'], 'password' => $data['password']]);
        $request->session()->regenerate();

        return redirect()->route('pesan.index')
            ->with('sukses', 'Registrasi berhasil. Selamat datang di E-LPG Rayhan!');
    }
}
