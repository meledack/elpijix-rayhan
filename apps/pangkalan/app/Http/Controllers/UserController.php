<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Illuminate\View\View;

/**
 * Kelola akun staf (admin, kasir, petugas). Akun pelanggan dibuat lewat
 * registrasi mandiri sehingga tidak ditampilkan di sini.
 */
class UserController extends Controller
{
    private const STAFF_ROLES = ['admin', 'kasir', 'petugas'];

    public function index(Request $request): View
    {
        $q = trim($request->string('q')->toString());
        $role = $request->string('role')->toString();

        $users = User::query()
            ->whereIn('role', self::STAFF_ROLES)
            ->when($q !== '', fn ($query) => $query->where(function ($x) use ($q) {
                $x->where('name', 'like', "%{$q}%")
                    ->orWhere('email', 'like', "%{$q}%")
                    ->orWhere('telepon', 'like', "%{$q}%");
            }))
            ->when(in_array($role, self::STAFF_ROLES, true), fn ($query) => $query->where('role', $role))
            ->orderByRaw("FIELD(role, 'admin', 'kasir', 'petugas', 'pelanggan')")
            ->orderBy('name')
            ->paginate(12)
            ->withQueryString();

        return view('users.index', [
            'users' => $users,
            'q' => $q,
            'role' => $role,
            'totalStaff' => User::whereIn('role', self::STAFF_ROLES)->count(),
            'totalPelanggan' => User::where('role', 'pelanggan')->count(),
        ]);
    }

    public function create(): View
    {
        return view('users.form', [
            'user' => new User(['role' => 'petugas']),
            'mode' => 'create',
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validated($request);

        User::create($data);

        return redirect()
            ->route('pengguna.index')
            ->with('sukses', 'Akun staf "'.$data['name'].'" berhasil dibuat. Bagikan email dan password awal kepada yang bersangkutan.');
    }

    public function edit(User $user): View
    {
        abort_if($user->isPelanggan(), 404);

        return view('users.form', [
            'user' => $user,
            'mode' => 'edit',
        ]);
    }

    public function update(Request $request, User $user): RedirectResponse
    {
        abort_if($user->isPelanggan(), 404);

        $data = $this->validated($request, $user);

        if ($user->id === $request->user()->id && $data['role'] !== 'admin') {
            throw ValidationException::withMessages([
                'role' => 'Anda tidak dapat menurunkan peran akun yang sedang dipakai.',
            ]);
        }

        if ($user->isAdmin() && $data['role'] !== 'admin' && User::where('role', 'admin')->count() <= 1) {
            throw ValidationException::withMessages([
                'role' => 'Minimal harus ada satu administrator aktif.',
            ]);
        }

        $user->update($data);

        return redirect()
            ->route('pengguna.index')
            ->with('sukses', 'Akun "'.$user->name.'" berhasil diperbarui.');
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        abort_if($user->isPelanggan(), 404);

        if ($user->id === $request->user()->id) {
            return back()->with('gagal', 'Anda tidak dapat menghapus akun yang sedang dipakai.');
        }

        if ($user->isAdmin() && User::where('role', 'admin')->count() <= 1) {
            return back()->with('gagal', 'Akun administrator terakhir tidak boleh dihapus.');
        }

        $punyaData = $user->pesanan()->exists()
            || $user->transaksi()->exists()
            || $user->pengajuanStok()->exists()
            || $user->pelanggan()->exists();

        if ($punyaData) {
            return back()->with('gagal', 'Akun "'.$user->name.'" sudah memiliki data pesanan/transaksi sehingga tidak dapat dihapus. Ubah perannya atau biarkan sebagai arsip.');
        }

        $nama = $user->name;
        $user->delete();

        return redirect()
            ->route('pengguna.index')
            ->with('sukses', 'Akun "'.$nama.'" berhasil dihapus.');
    }

    /** Validasi form tambah/ubah staf. */
    private function validated(Request $request, ?User $user = null): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => [
                'required', 'email', 'max:180',
                Rule::unique('users', 'email')->ignore($user?->id),
            ],
            'role' => ['required', Rule::in(self::STAFF_ROLES)],
            'telepon' => ['nullable', 'string', 'max:20'],
            'alamat' => ['nullable', 'string', 'max:500'],
            'password' => [$user ? 'nullable' : 'required', 'string', 'min:8', 'confirmed'],
        ], [
            'email.unique' => 'Email tersebut sudah dipakai akun lain.',
            'password.min' => 'Password minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi password tidak sama.',
            'role.in' => 'Peran yang dipilih tidak valid.',
        ]);

        if (empty($data['password'])) {
            unset($data['password']);
        }

        return $data;
    }
}
