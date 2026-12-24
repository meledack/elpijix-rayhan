<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use RuntimeException;

class V12Bridge
{
    public function secret(): string
    {
        return trim((string) config('services.elpijix_bridge.secret', ''));
    }

    public function enabled(): bool
    {
        return $this->secret() !== '';
    }

    public function ttl(): int
    {
        return max(30, (int) config('services.elpijix_bridge.ttl', 300));
    }

    public function issueToken(User $user, ?int $ttl = null): string
    {
        $secret = $this->secret();
        if ($secret === '') {
            throw new RuntimeException('ELPIJI_BRIDGE_SECRET belum diatur.');
        }

        $now = time();
        $payload = [
            'sub' => strtolower((string) $user->email),
            'name' => (string) $user->name,
            'role' => (string) $user->role,
            'iat' => $now,
            'exp' => $now + ($ttl ?? $this->ttl()),
        ];
        $encoded = self::base64UrlEncode(
            json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '{}'
        );
        $signature = self::base64UrlEncode(hash_hmac('sha256', $encoded, $secret, true));

        return $encoded.'.'.$signature;
    }

    /**
     * @return array{sub: string, name?: string, role: string, iat?: int, exp: int}|null
     */
    public function verifyToken(string $token, int $leeway = 15): ?array
    {
        $secret = $this->secret();
        if ($secret === '') {
            return null;
        }

        $parts = explode('.', $token);
        if (count($parts) !== 2) {
            return null;
        }
        [$encoded, $signature] = $parts;
        $expected = self::base64UrlEncode(hash_hmac('sha256', $encoded, $secret, true));
        if (! hash_equals($expected, $signature)) {
            return null;
        }

        $json = self::base64UrlDecode($encoded);
        if ($json === false) {
            return null;
        }
        $payload = json_decode($json, true);
        if (! is_array($payload)) {
            return null;
        }
        if (! isset($payload['exp'], $payload['sub'], $payload['role'])) {
            return null;
        }
        if ((int) $payload['exp'] < time() - $leeway) {
            return null;
        }

        return $payload;
    }

    public function signInternal(string $email, string $role, int $timestamp): string
    {
        $secret = $this->secret();
        if ($secret === '') {
            return '';
        }

        return hash_hmac('sha256', $timestamp.'.'.strtolower($email).'.'.$role, $secret);
    }

    /**
     * @return array{email: string, role: string}|null
     */
    public function verifyInternal(Request $request): ?array
    {
        $secret = $this->secret();
        if ($secret === '') {
            return null;
        }

        $email = strtolower(trim((string) $request->header('X-Elpijix-Email', '')));
        $role = trim((string) $request->header('X-Elpijix-Role', ''));
        $timestamp = trim((string) $request->header('X-Elpijix-Timestamp', ''));
        $signature = trim((string) $request->header('X-Elpijix-Signature', ''));

        if ($email === '' || $role === '' || $signature === '' || ! ctype_digit($timestamp)) {
            return null;
        }
        if (abs(time() - (int) $timestamp) > 120) {
            return null;
        }

        $expected = $this->signInternal($email, $role, (int) $timestamp);
        if ($expected === '' || ! hash_equals($expected, $signature)) {
            return null;
        }

        return ['email' => $email, 'role' => $role];
    }

    public static function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    public static function base64UrlDecode(string $value): string|false
    {
        $padded = strtr($value, '-_', '+/');
        $padded .= str_repeat('=', (4 - strlen($padded) % 4) % 4);

        return base64_decode($padded, true);
    }
}
