# E-LPG Rayhan AI

Platform intelijen keuangan pribadi untuk pangkalan LPG **E-LPG Rayhan** (Palembang), dibangun sebagai lapisan AI modern di samping aplikasi Laravel yang sudah ada. Semua 10 bagian spesifikasi NUVO-X diimplementasikan dengan merek **E-LPG Rayhan** — tidak ada branding NUVO-X di kode maupun UI.

- **Lokasi pangkalan:** Jl. Rambutan Dalam No.1453, 30 Ilir, Ilir Bar. II, Palembang 30144
- **Demo:** `demo@elpgrayhan.test` / `demo12345`
- **Data demo:** 180 hari, 705 transaksi, 5 anomali, 4 target tabungan, 8 budget, 6 aturan berulang

---

## Arsitektur

```
ai-platform/
├── backend/                  FastAPI + SQLAlchemy 2 + SQLite (WAL)
│   ├── app/
│   │   ├── routers/          auth, transactions, budgets, goals, recurring,
│   │   │                     dashboard, ml, chat (sync + SSE), reports, meta,
│   │   │                     payments (Midtrans/Xendit), notes, pangkalan
│   │   ├── services/         ml_engine (4 pilar), lisa_agent (LLM + offline NLP),
│   │   │                     recurring, audit, payments, common
│   │   ├── models.py         User, Transaction, SavingsGoal, CategoryBudget,
│   │   │                     RecurringRule, ChatMessage, AuditLog, Payment, Note
│   │   └── seed.py           data demo deterministik & idempoten
│   └── tests/                pytest: auth, CRUD, ML, chat/SSE, reports, audit,
│                             payments, notes, pangkalan
├── frontend/                 React 18 + TypeScript + Vite + Tailwind
│   ├── src/components/       design system, NavEngine (6 mode), particle morph
│   ├── src/pages/            Landing, Auth, Dashboard, Transaksi, Budget,
│   │                         Target, Recurring, LISA, ML Studio, Reports,
│   │                         Pangkalan (Leaflet + Three.js), Payments, Notes, Settings
│   ├── android/              proyek Capacitor Android (compile-ready)
│   └── scripts/              e2e.mjs, build-android.mjs, ensure-rollup-wasm.mjs
└── supabase/schema.sql       tabel snapshot + RLS untuk cloud backup
```

**Port default:** frontend `5173`, backend `8100`, Laravel existing `8000`.

---

## Fitur utama (10 bagian)

| Bagian | Implementasi |
| --- | --- |
| 1. Fondasi & data | SQLite WAL, 9 tabel, JWT (PyJWT), scrypt password hashing, seeder 180 hari |
| 2. Dashboard | KPI, cashflow bulanan, tren mingguan, donut kategori, anomali, budget, target, persona, vitals, audit |
| 3. Transaksi | CRUD, filter/pencarian/sort/paginasi, CSV, bulk delete, review anomali, prediksi kategori ML |
| 4. Budget | CRUD per kategori, ambang alert, status safe/warning/exceeded, sinkron pengeluaran bulan berjalan |
| 5. Target tabungan | CRUD, deposit/withdraw, progres, estimasi hari selesai, akselerasi via simulasi |
| 6. Recurring | CRUD, aktif/nonaktif, proses otomatis due rules, pembuatan transaksi + audit |
| 7. LISA AI | Chat dua arah, live LLM function calling (OpenAI-compatible) + fallback NLP offline ID/EN, SSE `status → tool_result → token → done` |
| 8. ML Studio | 4 pilar: forecast expense/income (ensemble RF/GB/Ridge), klasifikasi kategori (TF-IDF kata+karakter & LinearSVC), anomali (IsolationForest + aturan), persona (KMeans/PCA numpy) |
| 9. Reports | Laporan bulanan + delta, tren 3/6/12 bulan, heatmap 140 hari, audit trail terpaginasi, statement JSON |
| 10. Cross-platform | Web desktop/mobile, safe-area insets, API base URL configurable, Web Audio SFX, 6 nav style, 10 bentuk partikel, Capacitor Android, native SharedPreferences untuk JWT/base URL/nav style |

### Integrasi lanjutan
- **Leaflet + OpenStreetMap** — peta gelap interaktif jaringan pangkalan: 7 reseller, garis rute dari depot, circle coverage, tooltip stok, popup status, tautan Google Maps. Data depot asli (Jl. Rambutan Dalam No.1453, 30 Ilir, Palembang; -2.9967129 / 104.7389599; 07.00–21.00 WIB).
- **Three.js** — hologram tabung LPG 3 kg berputar di halaman Pangkalan (R3F cylinder + orbit control) dengan progress kapasitas depot.
- **Midtrans Snap + Xendit Invoice** — checkout nyata lewat REST gateway, webhook signature SHA-512 / callback token, atau simulation mode deterministik bila key kosong. Pembayaran lunas otomatis mengkredit target tabungan, membuat transaksi income `source=payment`, dan menulis audit.
- **Supabase** — cloud backup snapshot JSON (dashboard, transaksi, target, budget, recurring, notes, payments) dari Settings; RLS demo di `supabase/schema.sql`, trim otomatis 20 snapshot/owner.
- **Tiptap** — jurnal rich text dengan heading, list, quote, code block, tautan, undo/redo, pin/tag, pencarian, dan autosave 900 ms ke backend.
- **Recharts** — seluruh grafik dashboard, ML Studio, Reports, Payments, dan Pangkalan memakai data API live (tanpa mock).

### ML Studio (Part 10)
- Forecast view: jembatan 14 hari transaksi aktual + proyeksi ensemble, horizon 7/14/30 hari, toggle Expense/Income/Net, confidence band 80%, badge R²/MAE/RMSE live, retrain + elapsed time. Transaksi yang sudah ditandai anomali dikecualikan dari deret baseline forecast agar satu lonjakan besar tidak meracuni fitur rolling; anomali tetap dimodelkan penuh di pilar Anomali.
- Persona: scatter PCA per minggu + kartu persona + rekomendasi.
- What-if: slider pengeluaran 0–50%, income tambahan, horizon 3/6/12/24 bulan, pemangkasan kategori (Makanan & Minuman, Belanja, Hiburan), grafik baseline vs simulasi, dan akselerasi target dengan days saved.
- Anomali: severity score, alasan, rescan, dismiss, dan tombol Inspect yang membuka transaksi terkait di ledger.

### LISA — dua mode
1. **Live LLM** jika `LLM_API_KEY` diisi: tool/function calling ke transaksi, budget, target, recurring, analitik, forecast, anomali, dan simulasi.
2. **Offline deterministik** tanpa key: parser bahasa Indonesia/Inggris untuk membuat/mengubah/menghapus transaksi, cek saldo, ringkasan, budget, target, anomali, forecast, dan simulasi hemat. Demo selalu berfungsi tanpa internet.

SSE mengirim event berurutan `status`, `tool_result` (bila ada tool), `token` (streaming teks), lalu `done` (reply final, emosi, follow-up). Frontend memakai `fetch` streaming + `Authorization: Bearer`, bukan EventSource, sehingga token tidak bocor ke query string.

---

## Menjalankan

### 0. Satu perintah (Windows/macOS/Linux)
```powershell
cd C:\pro\e-lpg-rayhan\ai-platform
npm run dev
```
Script `scripts/dev.mjs` memilih interpreter Python, menjalankan FastAPI di `0.0.0.0:8100` dan Vite di `0.0.0.0:5173`, lalu mencetak **IP LAN** mesin untuk koneksi Android. Set `PYTHON` bila venv berada di lokasi khusus.

Script orkestrasi lain:
```powershell
npm run test:backend     # pytest terisolasi
npm run test:e2e         # kontrak API end-to-end
npm run build            # typecheck + build web
npm run android:build    # build web + sync + assembleDebug (jika SDK ada)
```

### 1. Backend
```powershell
cd C:\pro\e-lpg-rayhan\ai-platform\backend
& "C:\Users\user\AppData\Local\Python\elpg-venv\Scripts\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8100
```
- Swagger: <http://127.0.0.1:8100/docs>
- Health: <http://127.0.0.1:8100/api/health>
- Database & seed dibuat otomatis saat startup pertama.
- `--host 0.0.0.0` diperlukan agar perangkat Android di LAN bisa terhubung.

Alternatif venv baru:
```powershell
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8100
```

### 2. Frontend
```powershell
cd C:\pro\e-lpg-rayhan\ai-platform\frontend
npm install
npm run dev
```
Buka <http://localhost:5173>. Login demo tersedia di halaman auth.

Build produksi:
```powershell
npm run build     # tsc --noEmit + vite build → dist/
npm run preview
```

### 3. Laravel existing (tidak diubah)
```powershell
cd C:\pro\e-lpg-rayhan
php artisan serve --host=127.0.0.1 --port=8000
```

---

## Konfigurasi backend (`backend/.env`)

```ini
APP_ENV=development
DATABASE_URL=sqlite:///data/elpg_rayhan.db
JWT_SECRET=ganti-sebelum-deploy
ACCESS_TOKEN_MINUTES=10080
CORS_ORIGINS=*

# Kosongkan untuk mode offline deterministik
LLM_API_KEY=
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini

# Payment gateway (kosong = simulation mode)
MIDTRANS_SERVER_KEY=
MIDTRANS_CLIENT_KEY=
MIDTRANS_IS_PRODUCTION=false
XENDIT_SECRET_KEY=
XENDIT_CALLBACK_TOKEN=
PAYMENT_FINISH_URL=http://localhost:5173/app/payments

DEMO_EMAIL=demo@elpgrayhan.test
DEMO_PASSWORD=demo12345
```

Provider apa pun yang kompatibel OpenAI (OpenAI, Groq, OpenRouter, Ollama dengan base URL lokal) dapat dipakai. **Jangan commit kunci asli.** Kunci Gemini/Groq lama yang pernah terekspos di `.env` Laravel harus dirotasi sebelum deploy.

### Payment gateway

Tanpa kunci, checkout berjalan di **simulation mode**: order `pending` dibuat, tombol *Simulasikan pembayaran* memanggil `POST /api/payments/{id}/simulate`, lalu target tabungan dikreditkan dan transaksi income dibuat. Dengan kunci asli:

- **Midtrans Snap** — isi `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_PRODUCTION`. Checkout memakai Snap redirect; webhook: `POST /api/payments/webhook/midtrans` (verifikasi signature SHA-512 `order_id + status_code + gross_amount + server_key`).
- **Xendit Invoice** — isi `XENDIT_SECRET_KEY` dan `XENDIT_CALLBACK_TOKEN`. Webhook: `POST /api/payments/webhook/xendit` (header `x-callback-token`), status `PAID`/`SETTLED` mengkredit otomatis.
- `PAYMENT_FINISH_URL` adalah halaman balik setelah pembayaran selesai.
- Untuk production, daftarkan URL webhook publik (HTTPS) di dashboard masing-masing gateway, mis. `https://api.domain-anda.com/api/payments/webhook/midtrans`.

---

## Konfigurasi frontend (`frontend/.env.local`)

```ini
# Opsional: arahkan SPA ke FastAPI remote
VITE_API_BASE_URL=

# Opsional: cloud backup Supabase
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

Salin dari `frontend/.env.example`. Tanpa variabel Supabase, halaman Settings menampilkan panduan konfigurasi dan seluruh fitur lain tetap berjalan. Variabel dibaca saat build, jadi jalankan ulang `npm run dev` / `npm run build` setelah mengubahnya.

### Supabase cloud backup

1. Buat project di <https://supabase.com>.
2. Buka **SQL Editor**, tempel isi `supabase/schema.sql`, lalu Run.
3. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` di `frontend/.env.local`.
4. Masuk ke **Settings → Supabase cloud backup → Backup sekarang**.

Snapshot berisi dashboard 30 hari, seluruh transaksi, target, budget, recurring, notes, dan payments dengan `schema_version: 1`. Policy RLS demo hanya mengizinkan `owner_key` berformat `elpg-user-%`; untuk produksi ganti dengan `auth.uid()` atau tulis lewat backend memakai service role. Trigger `elpg_snapshots_trim` menyimpan maksimal 20 snapshot per owner.

---

## Pengujian

### Backend (pytest)
```powershell
cd C:\pro\e-lpg-rayhan\ai-platform\backend
& "C:\Users\user\AppData\Local\Python\elpg-venv\Scripts\python.exe" -m pytest
```
Cakupan: health, register/login/preferences, otorisasi, CRUD + filter + CSV + bulk delete transaksi, budget, target (termasuk deadline ISO datetime), recurring + proses due, 4 pilar ML + retrain, chat sync, CRUD via LISA, urutan event SSE, histori/saran/reset, laporan bulanan/tren/heatmap/statement/audit, payment simulation (kredit target + ledger + audit + idempotensi), notes rich text (pin/tag/validasi), dan pangkalan overview (stok, jarak haversine, rute). Database tes terisolasi di `tests/test_elpg.db` dan dihapus setelah sesi.

### End-to-end API (Node)
Jalankan backend lebih dulu di port `8100`, lalu:
```powershell
cd C:\pro\e-lpg-rayhan\ai-platform\frontend
node scripts/e2e.mjs
# atau dari root: npm run test:e2e
# opsional: $env:E2E_API_BASE="http://192.168.1.10:8100"
```
Fixture CRUD dihapus otomatis; pembayaran simulasi tetap tersimpan sebagai riwayat agar halaman Payments punya data nyata.

### Typecheck
```powershell
npm run typecheck
```

---

## Android (Capacitor)

```powershell
cd frontend
npm run build
npx cap sync android
npm run android:build
```

`build-android.mjs` melakukan: build web → `cap sync` → patch `AndroidManifest.xml` (INTERNET, cleartext) → tulis `network_security_config.xml` → `gradlew assembleDebug`.

**Status mesin ini:** proyek Android sudah dibuat dan tersinkron, tetapi APK belum dapat dibangun karena Android SDK/Gradle tidak terpasang (`ANDROID_HOME` kosong). Script berhenti dengan pesan remediasi, bukan error acak. Untuk menghasilkan APK:

1. Install Android Studio + SDK Platform 34+, Build Tools 34+, platform-tools.
2. Set `ANDROID_HOME` (mis. `C:\Users\<user>\AppData\Local\Android\Sdk`).
3. Jalankan `npm run android:build`; APK muncul di `android/app/build/outputs/apk/debug/`.

Di perangkat/emulator, buka **Settings → API base URL**, isi `http://<IP-LAN-PC>:8100` (emulator: `http://10.0.2.2:8100`), lalu tekan **Tes**. Preferensi disimpan lokal dan dipakai semua request.

Catatan keamanan Android: `usesCleartextTraffic` dan network security config hanya untuk pengembangan LAN. Untuk produksi gunakan HTTPS dan hapus pengecualian cleartext.

---

## Catatan lingkungan Windows ini

- **Application Control** memblokir DLL unsigned: pandas dan `sklearn.feature_extraction.text` tidak dapat dimuat. Karena itu ML engine sengaja bebas pandas; TF-IDF diimplementasikan manual (kata + karakter) dan KMeans/PCA memakai numpy.
- Rollup native juga diblokir. `prebuild` menjalankan `scripts/ensure-rollup-wasm.mjs` yang mengganti `node_modules/rollup` dengan `@rollup/wasm-node`. Di mesin normal script tidak mengubah apa pun.
- Git CLI tidak tersedia; semua perubahan ada di working tree dan belum di-commit.

---

## Peta API singkat

| Method | Path | Keterangan |
| --- | --- | --- |
| POST | `/api/auth/register` \| `/login` \| `/demo-login` | JWT |
| GET/PATCH | `/api/auth/me`, `/api/auth/preferences` | Profil & limit |
| GET/POST | `/api/transactions` | List (filter, page) / create |
| GET | `/api/transactions/export` | CSV |
| PUT/PATCH/DELETE | `/api/transactions/{id}` | Update / delete |
| POST | `/api/transactions/bulk-delete` | Bulk |
| GET/POST | `/api/budgets`, `/api/goals`, `/api/recurring` | CRUD |
| POST | `/api/goals/{id}/mutate` | Deposit/withdraw |
| POST | `/api/recurring/process` | Proses due |
| GET | `/api/dashboard?days=30` | Telemetry |
| GET/POST | `/api/ml/insights`, `/predict-category`, `/simulate`, `/retrain` | 4 pilar |
| GET/POST | `/api/ml/anomalies`, `/anomalies/rescan`, `/{id}/dismiss` | Anomali |
| POST | `/api/ai/chat`, `/api/ai/chat/stream` | LISA sync / SSE |
| GET/DELETE | `/api/ai/chat/history`, `/suggestions` | Histori & saran |
| GET | `/api/reports/monthly`, `/trends`, `/heatmap`, `/statement`, `/audit` | Laporan |
| GET | `/api/payments/methods`, `/summary` | Gateway & ringkasan top up |
| GET/POST | `/api/payments`, `/checkout` | Riwayat / buat pembayaran |
| POST | `/api/payments/{id}/simulate`, `/cancel` | Simulation mode / batal |
| POST | `/api/payments/webhook/midtrans`, `/webhook/xendit` | Webhook gateway |
| GET/POST | `/api/notes` | List / buat catatan Tiptap |
| PATCH/DELETE | `/api/notes/{id}` | Autosave / hapus catatan |
| GET | `/api/pangkalan/overview` | Depot, reseller, stok, rute |
