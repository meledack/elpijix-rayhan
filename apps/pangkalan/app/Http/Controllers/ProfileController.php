<?php

namespace App\Http\Controllers;

use App\Models\Pelanggan;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

class ProfileController extends Controller
{
    /** Halaman profil pengguna yang sedang login. */
    public function edit(Request $request): View
    {
        return view('profile.edit', [
            'user' => $request->user(),
        ]);
    }

    /** Simpan data profil. */
    public function update(Request $request): RedirectResponse
    {
        $user = $request->user();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:180', Rule::unique('users', 'email')->ignore($user->id)],
            'telepon' => ['nullable', 'string', 'max:20'],
            'alamat' => ['nullable', 'string', 'max:500'],
        ], [
            'email.unique' => 'Email tersebut sudah dipakai akun lain.',
        ]);

        $user->update($data);

        // Data pelanggan mengikuti profil agar alamat antar default selalu akurat.
        if ($user->isPelanggan()) {
            Pelanggan::where('user_id', $user->id)->update([
                'nama' => $data['name'],
                'telepon' => $data['telepon'] ?? null,
                'alamat' => $data['alamat'] ?? null,
            ]);
        }

        return redirect()
            ->route('profile.edit')
            ->with('sukses', 'Profil berhasil diperbarui.');
    }

    /** Ganti password dengan verifikasi password lama. */
    public function updatePassword(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'password_lama' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'password.min' => 'Password baru minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi password baru tidak sama.',
        ]);

        if (! Hash::check($data['password_lama'], $request->user()->password)) {
            throw ValidationException::withMessages([
                'password_lama' => 'Password lama tidak sesuai.',
            ]);
        }

        $request->user()->update([
            'password' => $data['password'],
        ]);

        return redirect()
            ->route('profile.edit')
            ->with('sukses', 'Password berhasil diganti. Gunakan password baru saat masuk berikutnya.');
    }
}
