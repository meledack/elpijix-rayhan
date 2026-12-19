<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\Auth\LoginRequest;
use App\Http\Requests\Api\V1\Auth\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\Pelanggan;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class AuthController extends ApiController
{
    /** Registrasi akun pelanggan baru + token API. */
    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();

        $user = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'role' => 'pelanggan',
                'telepon' => $data['telepon'],
                'alamat' => $data['alamat'],
            ]);

            Pelanggan::create([
                'user_id' => $user->id,
                'kode_pelanggan' => Pelanggan::kodeBaru(),
                'nama' => $data['name'],
                'telepon' => $data['telepon'],
                'alamat' => $data['alamat'],
                'saldo' => 0,
                'status' => 'aktif',
            ]);

            return $user;
        });

        $token = $user->createToken($data['device_name'] ?? 'api-token')->plainTextToken;

        return $this->created([
            'user' => new UserResource($user),
            'token' => $token,
            'token_type' => 'Bearer',
        ], 'Registrasi berhasil.');
    }

    /** Login dan terbitkan token Sanctum. */
    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return $this->error('Email atau password yang dimasukkan salah.', 401);
        }

        $token = $user->createToken($data['device_name'] ?? 'api-token')->plainTextToken;

        return $this->ok([
            'user' => new UserResource($user),
            'token' => $token,
            'token_type' => 'Bearer',
        ], 'Login berhasil.');
    }

    /** Profil pengguna yang sedang login. */
    public function me(Request $request): JsonResponse
    {
        return $this->ok(new UserResource($request->user()), 'Profil pengguna.');
    }

    /** Cabut token yang sedang dipakai. */
    public function logout(Request $request): JsonResponse
    {
        $token = $request->user()->currentAccessToken();

        if ($token && method_exists($token, 'delete')) {
            $token->delete();
        }

        return $this->ok(null, 'Logout berhasil. Token telah dicabut.');
    }

    /** Cabut semua token pengguna. */
    public function logoutAll(Request $request): JsonResponse
    {
        $request->user()->tokens()->delete();

        return $this->ok(null, 'Semua token pengguna telah dicabut.');
    }
}
