<?php

namespace App\Http\Controllers;

use App\Models\Message;
use App\Models\Notifikasi;
use App\Models\Pelanggan;
use App\Models\Pesanan;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\View\View;

/** Live chat pelanggan <-> petugas + notifikasi database (lonceng). */
class KomunikasiController extends Controller
{

    public function index(Request $request): View
    {
        $user = Auth::user();
        $me = $user->id;
        $isStaf = $user->isPetugas();

        $semua = Message::with(['pengirim', 'penerima', 'pesanan'])
            ->where(function ($q) use ($me) {
                $q->where('user_id', $me)->orWhere('receiver_id', $me);
            })
            ->orderByDesc('created_at')
            ->get();

        $lawanMap = [];
        foreach ($semua as $m) {
            $lawan = ($m->user_id === $me) ? $m->receiver_id : $m->user_id;
            if (blank($lawan) || $lawan === $me) {
                continue;
            }
            if (! isset($lawanMap[$lawan])) {
                $lawangUser = ($m->user_id === $me) ? $m->penerima : $m->pengirim;
                $lawanMap[$lawan] = [
                    'user' => $lawangUser,
                    'terakhir' => $m->created_at,
                    'unread' => 0,
                ];
            }
            if ($m->created_at > $lawanMap[$lawan]['terakhir']) {
                $lawanMap[$lawan]['terakhir'] = $m->created_at;
            }
            if ($m->receiver_id === $me && ! $m->dibaca) {
                $lawanMap[$lawan]['unread']++;
            }
        }

        uasort($lawanMap, fn ($a, $b) => $b['terakhir']->cmp($a['terakhir']));

        $pelangganList = User::where('role', 'warga')
            ->orderBy('name')
            ->get();

        $pilihan = $request->integer('user');
        if (blank($pilihan) || ! isset($lawanMap[$pilihan])) {
            $pilihan = array_key_first($lawanMap) ?? null;
        }

        $messages = collect();
        $selectedUser = null;
        if ($pilihan) {
            $selectedUser = User::find($pilihan);
            $messages = Message::with('pengirim')
                ->where(function ($q) use ($me, $pilihan) {
                    $q->where('user_id', $me)->where('receiver_id', $pilihan)
                        ->orWhere('user_id', $pilihan)->where('receiver_id', $me);
                })
                ->orderBy('created_at')
                ->get();

            Message::where('user_id', $pilihan)
                ->where('receiver_id', $me)
                ->where('dibaca', false)
                ->update(['dibaca' => true, 'dibaca_pada' => now()]);
        }

        Message::where('receiver_id', $me)
            ->where('dibaca', false)
            ->update(['dibaca' => true, 'dibaca_pada' => now()]);

        return view('komunikasi.index', compact(
            'messages', 'isStaf', 'lawanMap', 'pilihan', 'selectedUser', 'pelangganList'
        ));
    }

    public function roomMessages(Request $request, $userId): JsonResponse
    {
        $me = Auth::id();
        $messages = Message::with('pengirim')
            ->where(function ($q) use ($me, $userId) {
                $q->where('user_id', $me)->where('receiver_id', $userId)
                    ->orWhere('user_id', $userId)->where('receiver_id', $me);
            })
            ->orderBy('created_at')
            ->get();

        Message::where('user_id', $userId)
            ->where('receiver_id', $me)
            ->where('dibaca', false)
            ->update(['dibaca' => true, 'dibaca_pada' => now()]);

        return response()->json(['messages' => $messages]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = Auth::user();
        $isStaf = $user->isPetugas();

        $data = $request->validate([
            'isi' => ['required', 'string', 'max:4000'],
            'receiver_id' => ['nullable', 'integer', 'exists:users,id'],
            'pesanan_id' => ['nullable', 'integer', 'exists:pesanan,id'],
            'tipe' => ['nullable', 'in:chat_pelanggan,info_admin,sistem'],
        ]);

        if (! $isStaf) {
            $data['receiver_id'] = User::where('role', 'admin')->first()?->id;
            $data['tipe'] = 'chat_pelanggan';
        } elseif (empty($data['tipe'])) {
            $data['tipe'] = 'info_admin';
        }

        $data['user_id'] = $user->id;
        $message = Message::create($data);

        $penerimaIds = $data['receiver_id'] ? [$data['receiver_id']] : User::where('role', 'admin')->pluck('id');
        foreach ($penerimaIds as $pid) {
            if ($pid === $user->id) {
                continue;
            }
            Notifikasi::buat([
                'user_id' => $pid,
                'judul' => 'Pesan baru dari '.$user->name,
                'isi' => mb_strimwidth($data['isi'], 0, 120, '…'),
                'jenis' => 'pesanan',
                'tindakan_url' => route('komunikasi.index'),
            ]);
        }

        return response()->json([
            'ok' => true,
            'message' => $message->load('pengirim'),
        ]);
    }

    public function unreadCount(): JsonResponse
    {
        $count = Message::where('receiver_id', Auth::id())
            ->where('dibaca', false)
            ->count();

        return response()->json(['unread' => (int) $count]);
    }


    public function notifikasiIndex(Request $request): View
    {
        $user = Auth::user();
        $isStaf = $user->isPetugas();

        $notifikasi = Notifikasi::where('user_id', Auth::id())
            ->orderByDesc('created_at')
            ->paginate(20)
            ->withQueryString();

        Notifikasi::where('user_id', Auth::id())
            ->where('dibaca', false)
            ->update(['dibaca' => true]);

        return view('komunikasi.notifikasi', compact('notifikasi', 'isStaf'));
    }

    public function notifikasiUnread(): JsonResponse
    {
        return response()->json([
            'unread' => (int) Notifikasi::hitungBelumDibaca(Auth::id()),
        ]);
    }

    public function notifikasiReadAll(Request $request): JsonResponse
    {
        Notifikasi::where('user_id', Auth::id())
            ->where('dibaca', false)
            ->update(['dibaca' => true]);

        return response()->json(['ok' => true]);
    }

    public function notifikasiRead(Notifikasi $notifikasi): JsonResponse
    {
        if ($notifikasi->user_id !== Auth::id()) {
            return response()->json(['ok' => false], 403);
        }
        $notifikasi->update(['dibaca' => true]);

        return response()->json(['ok' => true]);
    }

    /** Admin/petugas: kirim info ke pelanggan (juga generate link WhatsApp). */
    public function kirimInfo(Request $request): JsonResponse
    {
        if (! Auth::user()->isPetugas()) {
            return response()->json(['ok' => false], 403);
        }

        $data = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'judul' => ['required', 'string', 'max:100'],
            'isi' => ['required', 'string', 'max:1000'],
            'via_whatsapp' => ['sometimes', 'boolean'],
        ]);

        $notifikasi = Notifikasi::buat([
            'user_id' => $data['user_id'],
            'judul' => $data['judul'],
            'isi' => $data['isi'],
            'jenis' => 'info',
            'tindakan_url' => route('komunikasi.index'),
        ]);

        $whatsappUrl = null;
        if (! empty($data['via_whatsapp'])) {
            $user = User::find($data['user_id']);
            $hp = $user->nomor_hp
                ?? $user->telepon
                ?? Pelanggan::where('user_id', $user->id)->value('telepon');
            if (! empty($hp)) {
                $whatsappUrl = 'https://wa.me/'.\App\Models\Setting::nomorWhatsappTautan($hp)
                    .'?text='.urlencode('*'.$request->user()->name." (E-LPG Rayhan)*\n".$data['isi']);
            }
        }

        return response()->json([
            'ok' => true,
            'notifikasi' => $notifikasi,
            'whatsapp_url' => $whatsappUrl,
        ]);
    }
}
