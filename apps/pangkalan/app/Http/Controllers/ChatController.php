<?php

namespace App\Http\Controllers;

use App\Models\AiChatMessage;
use App\Models\AiMemory;
use App\Services\Ai\AiException;
use App\Services\Ai\AiManager;
use App\Services\Ai\AiMemoryService;
use App\Services\Ai\AiSecurity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

class ChatController extends Controller
{
    public function index(Request $request, AiManager $ai, AiMemoryService $memories): View
    {
        $user = $request->user();

        return view('chat.index', [
            'history' => $this->historyForUi($user->id),
            'memories' => $memories->listFor($user),
            'status' => $ai->status('chat'),
        ]);
    }

    public function send(Request $request, AiManager $ai, AiMemoryService $memories, AiSecurity $security): JsonResponse
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:4000'],
        ]);

        $user = $request->user();
        $message = $security->cleanText($data['message'], 4000);

        if ($message === '') {
            return response()->json([
                'ok' => false,
                'message' => 'Pesan tidak boleh kosong.',
            ], 422);
        }

        // Permintaan kode/server/kredensial dan data internal aplikasi ditolak
        // sebelum provider AI dipanggil. Ini menghemat kuota sekaligus menutup
        // celah prompt injection, kebocoran data, dan eskalasi hak akses.
        $refusal = null;
        $guardLabel = null;

        if ($security->isExtractionAttempt($message)) {
            $refusal = $security->refusalMessage();
            $guardLabel = 'Pagar Keamanan';
        } elseif ($security->isDataRequest($message)) {
            $refusal = $security->dataRefusalMessage();
            $guardLabel = 'Pagar Data';
        }

        if ($refusal !== null) {
            [$userMessage, $assistantMessage] = DB::transaction(function () use ($user, $message, $refusal, $guardLabel) {
                $userMessage = AiChatMessage::create([
                    'user_id' => $user->id,
                    'role' => 'user',
                    'content' => $message,
                ]);

                $assistantMessage = AiChatMessage::create([
                    'user_id' => $user->id,
                    'role' => 'assistant',
                    'content' => $refusal,
                    'meta' => [
                        'key' => $guardLabel,
                        'model' => '-',
                        'blocked' => true,
                        'learned' => 0,
                    ],
                ]);

                return [$userMessage, $assistantMessage];
            });

            $this->trimHistory($user->id);

            return response()->json([
                'ok' => true,
                'reply' => $refusal,
                'meta' => [
                    'key' => $guardLabel,
                    'model' => '-',
                    'message_id' => $assistantMessage->id,
                    'blocked' => true,
                    'learned' => 0,
                ],
            ]);
        }

        $history = $this->conversationContext($user->id);
        $history[] = ['role' => 'user', 'content' => $message];

        $memoryContext = $memories->context($user);

        try {
            $result = $ai->chat('chat', $history, [
                'context' => $memoryContext['text'],
            ]);
        } catch (AiException $e) {
            return response()->json([
                'ok' => false,
                'message' => $e->getMessage(),
            ], 503);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'ok' => false,
                'message' => 'Chatbot sedang bermasalah. Coba lagi sebentar lagi.',
            ], 500);
        }

        $reply = $security->safeOutput(trim((string) $result['text']));

        // "Self learning": ambil fakta/preferensi baru dari pesan pengguna.
        $learned = $memories->learn($user, $message);
        $learnedIds = array_map(fn ($memory) => (int) $memory->id, $learned);
        $memoryIds = array_values(array_unique(array_merge($memoryContext['ids'], $learnedIds)));

        [$userMessage, $assistantMessage] = DB::transaction(function () use ($user, $message, $reply, $result, $learned, $memoryIds) {
            $userMessage = AiChatMessage::create([
                'user_id' => $user->id,
                'role' => 'user',
                'content' => $message,
            ]);

            $assistantMessage = AiChatMessage::create([
                'user_id' => $user->id,
                'role' => 'assistant',
                'content' => $reply,
                'meta' => [
                    'key' => $result['key'],
                    'model' => $result['model'],
                    'provider' => $result['provider'],
                    'memory_ids' => $memoryIds,
                    'learned' => count($learned),
                ],
            ]);

            return [$userMessage, $assistantMessage];
        });

        $this->trimHistory($user->id);

        return response()->json([
            'ok' => true,
            'reply' => $reply,
            'meta' => [
                'key' => $result['key'],
                'model' => $result['model'],
                'message_id' => $assistantMessage->id,
                'learned' => count($learned),
                'memory_ids' => $memoryIds,
            ],
        ]);
    }

    public function history(Request $request): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'history' => $this->historyForUi($request->user()->id),
        ]);
    }

    public function reset(Request $request): JsonResponse
    {
        $deleted = AiChatMessage::query()
            ->where('user_id', $request->user()->id)
            ->delete();

        return response()->json([
            'ok' => true,
            'deleted' => $deleted,
            'message' => 'Riwayat chat dibersihkan. Ingatan jangka panjang tetap disimpan.',
        ]);
    }

    public function memories(Request $request, AiMemoryService $memories): JsonResponse
    {
        return response()->json([
            'ok' => true,
            'memories' => $memories->listFor($request->user()),
            'limit' => max(1, (int) config('ai.memory.limit', 30)),
        ]);
    }

    public function forgetMemory(Request $request, AiMemory $memory, AiMemoryService $memories): JsonResponse
    {
        if (! $memories->forget($request->user(), $memory)) {
            return response()->json([
                'ok' => false,
                'message' => 'Ingatan tidak ditemukan.',
            ], 404);
        }

        return response()->json(['ok' => true]);
    }

    public function clearMemories(Request $request, AiMemoryService $memories): JsonResponse
    {
        $deleted = $memories->clear($request->user());

        return response()->json([
            'ok' => true,
            'deleted' => $deleted,
        ]);
    }

    public function feedback(Request $request, AiMemoryService $memories): JsonResponse
    {
        $data = $request->validate([
            'message_id' => ['required', 'integer'],
            'rating' => ['required', 'integer', 'in:-1,1'],
            'note' => ['nullable', 'string', 'max:300'],
        ]);

        $message = AiChatMessage::query()
            ->where('user_id', $request->user()->id)
            ->where('role', 'assistant')
            ->find($data['message_id']);

        if (! $message) {
            return response()->json([
                'ok' => false,
                'message' => 'Jawaban AI tidak ditemukan.',
            ], 404);
        }

        $memories->recordFeedback(
            $request->user(),
            $message,
            (int) $data['rating'],
            $data['note'] ?? null
        );

        return response()->json([
            'ok' => true,
            'message' => (int) $data['rating'] > 0
                ? 'Terima kasih! AI akan menguatkan ingatan yang terkait.'
                : 'Terima kasih! AI akan menurunkan bobot ingatan yang kurang tepat.',
        ]);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function historyForUi(int $userId): array
    {
        $limit = max(20, (int) config('ai.context.history_limit', 80));

        return AiChatMessage::query()
            ->with('feedback')
            ->where('user_id', $userId)
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values()
            ->map(fn (AiChatMessage $message) => [
                'id' => $message->id,
                'role' => $message->role,
                'content' => $message->content,
                'meta' => [
                    'key' => data_get($message->meta, 'key'),
                    'model' => data_get($message->meta, 'model'),
                    'blocked' => (bool) data_get($message->meta, 'blocked', false),
                ],
                'message_id' => $message->id,
                'feedback' => $message->feedback?->rating,
            ])
            ->all();
    }

    /**
     * @return array<int, array{role: string, content: string}>
     */
    private function conversationContext(int $userId): array
    {
        $maxMessages = max(2, (int) config('ai.context.max_messages', 16));

        return AiChatMessage::query()
            ->where('user_id', $userId)
            ->orderByDesc('id')
            ->limit($maxMessages - 1)
            ->get()
            ->reverse()
            ->values()
            ->map(fn (AiChatMessage $message) => [
                'role' => $message->role === 'assistant' ? 'assistant' : 'user',
                'content' => $message->content,
            ])
            ->all();
    }

    private function trimHistory(int $userId): void
    {
        $keep = max(20, (int) config('ai.context.history_limit', 80));

        $ids = AiChatMessage::query()
            ->where('user_id', $userId)
            ->orderByDesc('id')
            ->skip($keep)
            ->take(500)
            ->pluck('id');

        if ($ids->isNotEmpty()) {
            AiChatMessage::query()->whereIn('id', $ids)->delete();
        }
    }
}
