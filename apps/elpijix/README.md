# ELPIJI-X — Mesin Dasbor Pintar E-LPG Rayhan

> Modul ini adalah mesin visual dan AI untuk **Dasbor Pintar E-LPG Rayhan**. Merek yang tampil di antarmuka adalah **E-LPG Rayhan**; nama ELPIJI-X dipertahankan sebagai nama internal engine. Di repo terintegrasi, dasbor ini disajikan Laravel di `http://localhost:8080/dasbor` setelah `npm run build:laravel`.

**Pangkalan gas pintar: stok tabung, pesanan, kas, dan prediksi dalam satu dasbor.**  
FastAPI + SQLAlchemy 2.0 + Pydantic v2 + scikit-learn + React + TypeScript + Vite + Three.js + Framer Motion + Recharts + Zustand + TanStack Query + Capacitor Android.

ELPIJI-X replaces unrelated personal-finance demos with a complete Indonesian LPG platform. It preserves no legacy categories; every seeded transaction uses official LPG gas categories and variants.

---

## Roles

| Role | Login (seeder) | Login (demo lama) | Scope |
| --- | --- | --- | --- |
| `warga` | `warga@gmail.com` / `password` | `warga@elpijix.id` / `demo1234` | Household & UMKM LPG purchases, monthly subsidy quota, nearby stock, orders, own transactions/goals, LISA |
| `petugas` | `haijamet@gmail.com` / `password` | `petugas@elpijix.id` / `demo1234` | Pangkalan full/empty stock, daily sales & operating expenses, citizen order verification/delivery, restock/adjust, ML, LISA |
| `admin` | `gugugaga@gmail.com` / `password` | `admin@elpijix.id` / `demo1234` | Consolidated cashflow, multi-pangkalan distribution, full CRUD, budgets/goals/recurring, anomaly review, ML, audit trail (`/app/audit`), governance |

The authenticated app has **one login page** at `/auth` (email + password, plus the "Ingat saya" browser session and a register tab). There is no portal or role picker. `POST /api/auth/login` accepts `{ email, password }` and returns the account's actual role; the frontend then opens the workspace that matches that role, so each account receives only its own navigation and features. A legacy `role` field from old clients is ignored rather than rejected (wrong credentials `401`). Public registration lives in the same `/auth` page and always creates a `warga` account. The header role badge is read-only (no free role switching); logout returns to `/auth`. Opening another role's page directly (for example a `warga` opening `/app/audit`) shows **403 · Akses ditolak**, while the backend keeps rejecting cross-role mutations with `403`. Bcrypt password hashing, signed JWTs, immutable audit records, and server-side role checks protect mutations.

> **Login demo tanpa kredensial dinonaktifkan secara default.** `ELPIJI_ENABLE_DEMO_LOGIN` bernilai `False`, sehingga `POST /api/auth/demo/{role}` dan `POST /api/auth/demo-login` menjawab `403` ("Login demo tanpa kredensial dinonaktifkan. Masuk dengan email dan password akun terdaftar."). Tombol demo di UI dan jembatan Laravel `/dasbor/auth?peran=` memakai `POST /api/auth/login` dengan email akun terdaftar di atas + password `demo1234`; akun tersebut hanya tersedia bila DB pernah di-seed saat tabel user kosong. Atur `ELPIJI_ENABLE_DEMO_LOGIN=1` hanya di lingkungan lokal tepercaya bila endpoint demo tanpa kredensial memang dibutuhkan.

### Official cylinder variants & prices

| Variant | Reference price |
| --- | --- |
| `LPG 3 kg (Melon)` | Rp 20.000 |
| `Bright Gas 5.5 kg` | Rp 95.000 |
| `Elpiji 12 kg` | Rp 195.000 |
| `Non-Tabung / Operasional` | Operational component |

### Official income categories

- Penjualan LPG 3 kg (Melon)
- Penjualan Bright Gas 5.5 kg
- Penjualan Elpiji 12 kg
- Deposit & Tukar Tabung
- Insentif & Margin Distribusi

### Official expense categories

- Penebusan LO Pertamina / SPPBE
- Operasional Armada & BBM Truk
- Bongkar Muat & Upah Petugas
- Perawatan Katup, Seal & Uji Tabung
- Retribusi & Keamanan Pangkalan

### Payment methods

QRIS · Tunai / Cash · Transfer Bank · SeaBank · GoPay · DANA

### Order lifecycle

`Menunggu → Diproses → Diantar → Selesai`

Warga can create/cancel an order. Petugas/Admin advance delivery. Completing an order **atomically**:

1. checks currently available full cylinders;
2. decrements `full_cylinders`;
3. increments `empty_cylinders`;
4. writes one income transaction in the correct cylinder category;
5. writes an audit record;
6. synchronizes dashboard, ledger, stock, goals, ML, and LISA queries.

Cancelled orders do not touch stock. Completing an already-completed order cannot duplicate income or stock. Warga `LPG 3 kg (Melon)` orders are checked against monthly subsidy quota; cancelled orders do not consume quota.

---

## Quick start

### Requirements

- Python 3.12+ (tested on the local Windows machine)
- Node.js 20+ and npm
- Android SDK + JDK + Gradle **only for `.apk` output** (web/Capacitor sync do not need the SDK)

### 1. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env   # fill optional secrets; existing environment wins
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

On machines with Windows Application Control issues, use the already working `ELPIJI_PYTHON` environment variable to point to a trusted venv. This project does **not** require pandas, and removes/never reads stale `.pkl`, `.pickle`, or `.joblib` artifacts owned by its artifact directory. Legacy databases are neither opened nor overwritten.

**Konfigurasi wajib & keamanan (`backend/.env`):**

- `ELPIJI_JWT_SECRET` **wajib** diisi secret acak unik minimal 32 karakter (mis. `python -c "import secrets; print(secrets.token_urlsafe(48))"`). Backend menolak start bila kosong, terlalu pendek, atau masih berupa placeholder contoh (`replace-with...`, `change-before-production`, `changeme`, `your-secret`, dsb.). Jangan pernah commit nilai aslinya.
- `ELPIJI_CORS_ORIGINS` - daftar origin eksplisit dipisah koma (mis. `http://localhost:5173,http://127.0.0.1:5173,http://10.0.2.2:5173,capacitor://localhost,https://localhost,capacitor://localhost`). Default dan `.env.example` juga mengizinkan origin Dasbor Pintar yang dilayani Laravel (`http://localhost:8080,http://127.0.0.1:8080`) serta Vite preview (`http://localhost:4173,http://127.0.0.1:4173`). Tidak ada wildcard; origin lain ditolak. `allow_credentials=False`, method/header dibatasi eksplisit, dan `Content-Disposition` diekspos agar nama file unduhan terbaca.
- `ELPIJI_ENABLE_DEMO_LOGIN` — default `0`/`False`.
- `BOOKKEEPING_API_KEY` (opsional) — kunci `X-API-Key` untuk unduhan Excel pembukuan; bila kosong memakai `PROFIT_PREDICTION_API_KEY` → `GROQ_API_KEY` → `GROQ_DASHBOARD_KEY`.
- `PROFIT_PREDICTION_API_KEY` (opsional) — kunci `X-API-Key` untuk `GET /api/ml/profit-prediction`; bila kosong memakai `GROQ_API_KEY`/`GROQ_DASHBOARD_KEY`.

Database defaults to `backend/data/elpijix.db`. SQLite is configured with:

```sql
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA synchronous=NORMAL;
PRAGMA busy_timeout=30000;
```

On a clean DB, startup creates schemas and seeds **180 days**, roughly **600+ realistic LPG transactions**, multi-pangkalan cylinder stock, orders, goals, budgets, recurring schedules, chat history, and audit entries. Five deliberate anomalies are embedded (including sudden bulk purchase of **90 LPG 3 kg cylinders**, an abnormal SPPBE maintenance spike, unusual volume/nominal/waktu, and suspicious penimbunan). Additional statistical outliers may be flagged by the ML scanner; all can be reviewed/dismissed.

An existing DB is **preserved across restarts** (no wipe); startup only creates missing tables and seeds (`seed_if_empty`) **only when the users table is empty** (`COUNT(User.id) == 0`), so a restarted or reset live database never gets demo transactions back. Set `ELPIJI_RESET_DB=1` once to wipe and reseed the demo DB only if you explicitly want the seed data again.

To start recording real transactions from zero, stop the backend and run `.\.venv\Scripts\python.exe scripts\reset_data.py` from `backend`. It deletes all transactions and orders, zeroes cylinder stock counts (`full_cylinders`/`empty_cylinders`), used subsidy quota, and savings-goal balances, while keeping user accounts, login passwords, stock master rows (pangkalan/variant/price/capacity), budgets, and recurring schedules.

### 2. Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local   # optional
npm run dev -- --host 0.0.0.0 --port 5173
```

Web URL: `http://localhost:5173`. API URL defaults to `http://localhost:8000`. Configure it using **one** of:

```powershell
$env:VITE_API_URL="http://192.168.1.15:8000"
# or $env:VITE_API_BASE_URL="http://192.168.1.15:8000"
```

Vite reads `.env.local`. **Koneksi Server LAN** in Login/Header stores an `http://` or `https://` address persistently, mirrors it to Capacitor Preferences, and checks `/api/health`. It supports `http://192.168.1.15:8000`, `http://10.0.2.2:8000`, or a laptop LAN address.

### 3. One command

Windows PowerShell / CMD:

```powershell
.\start-dev.ps1
# start-dev.bat, scripts\dev.ps1, and scripts\dev.cmd also work
```

Bash:

```bash
bash scripts/dev.sh
```

The scripts use `ELPIJI_PYTHON`, start backend on port 8000 or a free fallback (8010), print LAN/emulator URLs, start Vite on 5173, and write `frontend/.env.local`. An already-running server on 8000 is not killed.

---

## Application map

### `/` — 3D + kinetic landing

- **ELPIJI-X** name, Indonesian LPG taglines; no unrelated branding.
- **Elastic splash**, spring `stiffness=260`, `damping=12`, shared `layoutId`, rings, emblem, skip.
- **SplitRevealHeading**, **AnimatedRoleGreeting**, **AnimatedCounter**, **OdometerDigits** throughout.
- **Daylight Civic-Industrial Glassmorphism**: warm ceramic `#F8FAFC`, soft `#F1F5F9`, frosted white, `#E2E8F0`, `#0F172A`, `#475569`, grid, emerald/sky washes.
- Palette: Melon `#16A34A`, Flame `#0284C7`, Bright `#DB2777`, Safety `#EA580C`, Crimson `#DC2626`; neon `#22C55E` / `#38BDF8`.
- **Studio 3D** on initial view + header.
  - Real CC-BY-4.0 **Tabung Gas Elpiji 3 kg LPG Pertamina** GLB (converted to metal-rough PBR); two procedural lathe steel cylinders; embossed collars, brushed-brass valves, clearcoat paint, PBR, environment/lightformers, contact shadows.
  - Cylinder variants for the full platform remain **LPG 3 kg (Melon)**, **5.5 kg Bright Gas**, **12 kg Elpiji**; the landing dock readout follows active variant. Third-party attribution: `frontend/public/models/ATTRIBUTION.md`.
  - Smart weighing dock, LED rings, animated arcs, **OdometerDigits** `kg`; **3.00 / 5.50 / 12.00 kg** by variant.
  - Mouse/touch 360° drag + sound + haptics; X-Ray Stok transmission + sloshing internal liquid fill; HET / Stok Tersedia / Kelola / Pesanan context badges.
  - Custom blue `ShaderMaterial` combustion flame, inner white cone, cobalt outer flame, 60 rising sparks.
- **LiquidFlameTypography**: full-width monumental `STOK TERKENDALI · SUBSIDI TEPAT SASARAN`; canvas splat mask + animated emerald/blue plasma inside letters; pointer/finger.
- **LISA Smart LPG Regulator CRT Mascot**, scanlines, CRT glass, pressure-gauge antenna, eyes tracking, five expressions, speech bubble.
- Landing CTAs all open the single login page (`/auth`); no portal chooser and no auto-login.

### `/auth` — Single login for every role

- One combined email + password login form (plus the register tab); no portal cards or role picker.
- `POST /api/auth/login` sends only `{ email, password }`; the backend detects the account role and the SPA navigates to `/app`, which renders that role's workspace/navigation.
- The Laravel demo bridge (`?peran=`) is only honored at `/dasbor/auth`; elsewhere `?peran=` never auto-logs in. Di `/dasbor/auth` jembatan memanggil `POST /api/auth/login` dengan kredensial akun demo terdaftar (`demo1234`), bukan `/api/auth/demo/*`; kegagalan ditampilkan sebagai pesan error di form yang sama.
- Server URL check and safe-area.
- Registration is offered in the same `/auth` page (tab "Daftar Akun Baru"); backend register always creates a `warga` account.
- Role pages outside the account role show **403 · Akses ditolak**; logout returns to `/auth`.
- A failed login attempt keeps an existing valid session intact and still surfaces the error.

### `/app` — Unified Responsive Bento Dashboard

- Role is fixed by the session: header shows a read-only role badge (no role switcher); active role + name transitions.
- Dynamic navigation per role: **Admin 6 tabs** (Beranda, Transaksi & Stok, LISA AI, Prediksi ML, Target & Budget, Audit & Pengawasan); **Petugas 5 tabs** (Beranda, Kasir & Stok, LISA AI, Prediksi Operasional, Target Pangkalan); **Warga 5 tabs** (Beranda, Belanja & Pesanan, LISA AI, Simulasi Hemat, Target Keluarga).
- Responsive **65% / 35%** grid; five-tab nav reflows.
- Split hero **7/5**: telemetry + four role-aware quick actions on the left, single live 3D cylinder stage with variant pills on the right.
- Hero **Melon→Flame gradient**, Odometer Rupiah, growth `AnimatedCounter`, white SVG wave.
- KPI cards with period-over-period `%`; totals income/expense/cylinders/critical/anomalies.
- **7-day Sen–Min bars** income/expense, hover/click tooltip + Rupiah + tabung + top item.
- **7-month dual area**, **3-way cylinder mix donut + animated total**.
- Right **dark slate telemetry EKG**, pulsing LIVE, live waveform, health score, operational cost/day, stock runway; anomaly details.
- **Operational targets**, dual-layer circular rings, deposit; current budgets; recent LPG transactions + orders.
- Role-aware Warga household quota vs pangkalan/agen cashflow.
- **V12 / NOVA (Overview, Analytics, Wallet, Live) bebas seed palsu:** seluruh kartu membaca data live `GET /api/dashboard/overview` + transaksi. Bila data live kosong, builder mengembalikan baseline nol/array kosong (tanpa `V12_FALLBACK`/seed NOVA): 12 bulan identitas + heatmap 84 sel level 0, kartu virtual tanpa nomor kartu palsu (`"Nomor kartu belum tersedia"`), notifikasi `"Belum ada notifikasi"`, dan simulator Live nonaktif (`"Belum ada aktivitas live"`) sampai ada node/event nyata.
- **Titik pangkalan di peta Live:** penanda agen utama (`NOVA_LIVE_HUB_GEO`) memakai koordinat pangkalan ELPIJI-X Rayhan di Jl. Mujahidin, Talang Semut, Kec. Bukit Kecil, Palembang (`-2.9903155, 104.7544846`; patokan RM Lintau Buo), bukan titik tengah kota.

### `/app/transactions` — Transaksi & Stok

#### Ledger

Full paginated CRUD + edit + delete; multi-filter **keyword**, type, category, variant, payment, source, anomaly, anomaly reviewed, date range, sort. Official sources `manual`, `ai_chat`, `recurring`, `seed`. Filtered totals, live update. **Bulk selection + Bulk Delete**. Floating action. **UTF-8 BOM CSV** `text/csv; charset=utf-8`, full financial statement + anomaly/audit columns. Safe creation + editing with official fields. Smart **250 ms** `/api/ml/predict-category` suggestions + confidence, official categories. Budget threshold + unusual-spike preview. Quick presets `1 × 3kg · Rp20rb`, `5 × 3kg · Rp100rb`, `1 Bright Gas · Rp95rb`, `1 Elpiji 12kg · Rp195rb`.

**Ekspor Buku Kas Excel (admin):** tombol **Unduh Excel** di header ledger (hanya `role === "admin"`) mengunduh `GET /api/bookkeeping/export.xlsx` dengan filter aktif `type=income|expense`, `category`, `date_from`, `date_to` (`date_from > date_to` → `422`). Workbook `.xlsx` berisi 5 sheet: `Ringkasan`, `Harian`, `Mingguan`, `Bulanan`, `Detail`; seluruh total/agregat memakai **rumus Excel** (`SUMIFS`, `SUM`, `COUNT`, `COUNTIF`, `AVERAGEIF`, `IFERROR`) yang merujuk kolom `Detail` (A ID, B Tanggal serial Excel, C Waktu, D Jenis, E Judul, F Kategori, G Nominal, H Varian, I Qty, J Metode, K Counterparty, L Sumber, M Catatan, N Pengguna) dan `calcPr fullCalcOnLoad="1"` agar dihitung ulang saat dibuka di Excel. Saat ledger kosong, sel total memakai angka `0` literal (bukan string formula). Akses: sesi JWT `admin` atau header `X-API-Key` yang cocok dengan `BOOKKEEPING_API_KEY` (fallback `PROFIT_PREDICTION_API_KEY` → `GROQ_API_KEY` → `GROQ_DASHBOARD_KEY`; `401` bila salah, `503` bila key belum dikonfigurasi, `403` untuk sesi petugas/warga). Respons `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="elpijix-pembukuan-YYYY-MM-DD.xlsx"`, `Cache-Control: no-store`. Nilai API key tidak pernah ditulis ke workbook, respons, log, atau audit; setiap unduhan dicatat sebagai `bookkeeping.export_xlsx` dengan `via: admin_session|api_key`.

#### Stok & Pesanan

- 3kg / Bright Gas / Elpiji cards, full/empty, capacity, HET, low-stock.
- Multi-pangkalan table + addresses/districts; **Restock LO**, adjust +/−; stock create/edit/delete where safe.
- Warga order form + quota; Petugas/Admin verification; order filters; cancel; per-step progress.
- Automatic stock + income + audit on completion.

### `/app/lisa`

ErrorBoundary; **karakter LISA ber-ekspresi otomatis** (Normal, Ceria, Sedih, Kesal, Tersipu) yang mengikuti emosi SSE dan riwayat terakhir tanpa pemilih manual; avatar di setiap pesan asisten, face avatar di header chat dan nav dock; **rig prosedural** — rig telinga kucing WebGL mesh-warp (kedua telinga menekuk/berkedut mandiri per ekspresi dan menyimpang mengikuti pointer), layer kedip `*-blink.webp`, parallax pointer, gerak idle per ekspresi, dan efek suasana (sparkle, hati, tetesan, tanda kesal, titik berpikir); **SSE** `POST /api/chat/stream`; `TypewriterStreamText`; `status`, `tool_result`, `token`, `done`. Session persistence + history + clear; rendered **transaction confirmation**, stock, order, forecast, anomaly, summary, quota cards; invalidates all finance queries. Role-aware Indonesian prompts supplied by backend. Audio + haptic. Stop / clear. With `GROQ_API_KEY`/`LLM_API_KEY` set, replies come from the live model and tool calls (stock, orders, ledger, ML) execute server-side; without a key, deterministic offline NLP handles the same commands.

**Aset karakter:** `src/assets/lisa/*.webp` berisi potret transparan 768×768 (`normal`, `ceria`, `sedih`, `kesal`, `tersipu`), crop wajah 320×320 (`*-face`), dan tambalan kedip `*-blink.webp` 512×512 (hanya area wajah/mata tertutup untuk `normal`, `sedih`, `kesal`, `tersipu`; `ceria` memang bermata tertutup, sehingga telinga dari kanvas utama tetap terlihat saat berkedip). `src/assets/lisa/warp/{mood}-warp.png` menyimpan peta bobot rig telinga (kanal R = telinga kiri, G = telinga kanan) dalam ruang gambar 768×768. Karena sumbernya hanya lima potret datar, rig telinga diwujudkan sebagai **deformasi mesh-warp WebGL kontinu** di `LisaPortrait` (`LisaAvatar.tsx`): shader memutar/menggeser piksel di sekitar pivot akar tiap telinga sesuai bobot (1 di telinga, memudar ke rambut sekitarnya, terpaku di akar), dengan pegas redaman untuk kedutan otonom per suasana hati dan swivel/lift dari pointer — tanpa potongan layer sehingga tidak ada celah/jahitan; bila WebGL tidak tersedia, portret statis dipakai sebagai fallback. Pemetaan emosi: `neutral`→normal, `happy`→ceria, `thinking`→normal + titik animasi + kedip, `sad`→sedih, `alert`→tersipu, `sarcastic`→kesal. Komponen `LisaAvatar`/`LisaFace`/`LisaMoodStatus` ada di `src/components/lisa/LisaAvatar.tsx`; `LisaMoodStatus` hanya indikator baca-saja, ekspresi dipilih otomatis oleh state percakapan (dan `prefers-reduced-motion` hanya memperkecil amplitudo gerak, tidak membekukan rig). PNG transparan 2048×2048 tersimpan di `D:\prject uas nah\pro\lisa\transparent`.

**Required prompts:**

```text
Warga
Cek stok gas melon 3kg terdekat & pesan 1 tabung
Berapa sisa kuota subsidi bulan ini?

Petugas
Catat penjualan 15 tabung melon 300rb QRIS dan beli seal karet 25rb
Tandai pesanan warga Budi selesai diantar

Admin
Audit pengeluaran operasional & cek anomali penimbunan minggu ini
Prediksi kebutuhan stok LPG 3kg minggu depan
```

### `/app/ml` — Prediksi ML

- **Multi-horizon forecast** 7 / 14 / 30; actual → projected; 80% confidence; expense/income/net; totals + accuracy + error + generated insights; retrain.
- **Faktor utama & pola efisiensi**, driver strength + explanations; **KMeans + PCA behavioral cluster map** + labels; human-readable persona.
- **What-if Simulator:** `Penghematan Biaya Operasional 0–50%`, `Tambah Volume Distribusi`, `Horizon 3–24 Bulan`; dual trajectories; operational target completion + acceleration.
- **Zero-data jujur (ML):** bila ledger kosong, `GET /api/ml/insights` / `GET /api/ml/preview` mengembalikan `data_available: false`, `transaction_count: 0`, metrik & `accuracy_percent` `0` (tidak pernah `r²=1` dari deret nol), `drivers: []`, `persona` `"Belum Ada Data"`, `clusters: []`, dan forecast nol. UI `/app/ml` menampilkan empty state "Belum ada transaksi tercatat" untuk ringkasan ML, bukan metrik/persona/cluster palsu.
- **Prediksi laba/rugi bulan ini:** ensemble yang sama (RF + Gradient Boosting + Ridge, holdout 21 hari, Monte Carlo 5.000 jalur, seed 42) memproyeksikan sisa hari bulan berjalan dari seluruh transaksi tercatat (transaksi bertanda anomali tetap dihitung karena memengaruhi kas bersih), lalu menghasilkan peluang profit/rugi, rentang keyakinan 90%, riwayat bulanan, dan faktor pembentuk prediksi. Prediksi **selalu dihitung segar** dari ledger terkini (tanpa cache/fingerprint; parameter `refresh` dipertahankan untuk kompatibilitas API). Bila belum ada transaksi, endpoint mengembalikan `422` dengan detail `"Belum ada transaksi tercatat untuk memprediksi laba/rugi bulan ini."` dan kartu prediksi di UI menampilkan pesan tersebut. Kartu tersedia untuk admin/petugas di `/app/ml`; API `GET /api/ml/profit-prediction` menerima header `X-API-Key` (`PROFIT_PREDICTION_API_KEY` di `backend/.env`; bila kosong otomatis memakai key bersama `GROQ_API_KEY` yang juga dipakai `GROQ_DASHBOARD_KEY` di pangkalan) atau sesi JWT admin/petugas.
- **Anomaly audit:** filter active/all/reviewed; severity; plain-Indonesian reason; anomaly score; mark reviewed / reopen / dismiss; rescan; flagged transactions.
- **Forecast baseline excludes flagged anomalies** to prevent one suspicious spike from poisoning rolling lag/mean/std features; anomaly pillar still models anomalies independently.

### `/app/planning`

- **Goals** (operational savings/procurement): CRUD, target/current, deadline, icon, progress ring, atomic **deposit/withdraw**, e.g. `Dana Penebusan LO 1.000 Tabung Melon`, `Peremajaan Truk Angkut LPG`, `Cadangan Tabung Bright Gas`, `Dana Darurat Pangkalan`.
- **Category budgets:** monthly official expense category + limit; live spend join; remaining; percent; safe/warning/exceeded; CRUD; month picker.
- **Recurring rules:** title, type, category, amount, cylinder variant/qty, payment, vendor, daily/weekly/monthly, next due, active; CRUD; **Jalankan Jadwal Jatuh Tempo**; advances next due; auto transactions tagged `recurring`.

### `/app/audit` — Audit trail (admin only)

- Dedicated read-only audit page for `admin`; other roles are redirected to `/app` by `RoleRoute` and backend `GET /api/audit` rejects them.
- Search, filters, KPI summary, and auto-refresh every 30 seconds; also linked from the admin dashboard's "Jejak audit terbaru" preview.
- Navigation tab **Audit & Pengawasan** is rendered only in the admin nav set.

---

## Machine learning details

1. **Time-series ensemble** `RandomForestRegressor`, `GradientBoostingRegressor`, `Ridge`. Per target expense/income/net. 180-day daily history; `lag_1`, `lag_7`, `lag_14`, rolling mean/std 7/14, weekday sin/cos, weekend, Indonesian payday (tanggal muda/akhir bulan), month edge. Inverse-MAE validated ensemble weights; last-21-day holdout `R²`, `MAE`, `RMSE`. Recursive 30-day forecast; first 7/14/30 returned. No pandas.
2. **Category prediction** custom word unigram/bigram + character 3–5 TF-IDF + `LinearSVC`, balanced classes, margin→softmax confidence, keyword LPG safeguards, alternatives, official-category filtering. Smart-category API `POST /api/ml/predict-category`.
3. **Anomaly** `IsolationForest` + robust MAD/z + category-ratio + volume + hour rules; score/severity/reason; seeded anomalies preserved; reviewed flags; rescan; forecast baseline excludes `is_anomaly`. Detects sudden bulk purchase / penimbunan, unusual SPPBE maintenance, income/expense nominal, volume, operational time.
4. **Persona** `KMeans` + `PCA`, daily income/expense/net/count/qty/weekend profiles; cluster + point output; human-readable archetype + description. Rebuilds on data fingerprint + explicit retrain. No stale artifacts.
5. **Monthly profit/loss** (`app/services/profit_model.py`): the same inverse-MAE ensemble on daily income/expense over all ledger rows (flagged anomalies included), recursive remaining-day forecast, then centered 21-day holdout-residual bootstrap with 5,000 Monte Carlo paths for `probability_profit`, `probability_loss`, a 90% net interval, `prediction` (`profit`/`rugi`), monthly history, and explanation factors. Lead-in zero-only days before the first recorded transaction are trimmed, weekday means are shrunk toward the global mean for unobserved weekdays, and every request computes fresh from the ledger (no cache/fingerprint; `refresh` is accepted for compatibility but unused). On an empty ledger it returns `422` with `"Belum ada transaksi tercatat untuk memprediksi laba/rugi bulan ini."`. No pandas. Exposed as `GET /api/ml/profit-prediction`: requires header `X-API-Key` matching `PROFIT_PREDICTION_API_KEY` (constant-time compare, `.env` only, no secret echo) or an admin/petugas JWT; when `PROFIT_PREDICTION_API_KEY` is empty the guard falls back to the shared Groq key (`GROQ_API_KEY`, same value as pangkalan `GROQ_DASHBOARD_KEY`); when neither key is configured, API-key callers receive `503`. Dashboard card on `/app/ml` uses the operator session. Zero-data ML insights return `data_available: false` with zero metrics, no drivers/clusters, and zero forecasts.

Model version `1`. Cache key checks DB identity, day, transaction count, anomaly count, latest transaction id. Every transaction/stock-affecting-order/recurring mutation invalidates.

The engine loads scikit-learn when available. If the host OS blocks its unsigned compiled extensions (for example Windows **Smart App Control**), `app/services/ml_fallback.py` serves the same estimator API on pure NumPy: bagged/boosted ridge ensembles, robust z-score anomaly scoring, deterministic k-means, SVD-based PCA, and centroid cosine classification. `GET /api/health` reports the active engine as `scikit-learn` or `numpy-fallback`; response schemas stay identical.

---

## LISA tools & intelligence

**Live LLM** uses an OpenAI-compatible async `/chat/completions` client. Put secrets in `backend/.env` (gitignored, loaded at startup). Supported variables: `GROQ_API_KEY` (auto-selects `https://api.groq.com/openai/v1` + `openai/gpt-oss-120b`), `LLM_API_KEY` + `LLM_BASE_URL` + `LLM_MODEL`, `DEEPSEEK_API_KEY` + `DEEPSEEK_BASE_URL` + `DEEPSEEK_MODEL`, or `OPENAI_API_KEY` (existing environment wins). `ELPIJI_LLM_ENABLED=0` forces offline. Tool calling is capped and validated; provider errors use offline only when no tool was run; if a tool already committed, its rendered result is returned and is never replayed. No secrets are placed in UI output.

Available live + offline tools:

| Tool | Action |
| --- | --- |
| `create_transactions_batch` / `create_transaction` | Create one or multiple income/expense entries; official validation; `ai_chat`; audit |
| `get_stock` | Full/empty per variant + pangkalan + low stock + nearest matching pangkalan |
| `get_quota` | Warga monthly subsidied `LPG 3 kg (Melon)` quota used/remaining |
| `create_order` | Create Warga order; check quota + currently available stock; confirmation |
| `complete_order` | Petugas/Admin complete matching `Diantar`/active order; safe sequential transitions; stock + income + audit |
| `get_forecast` | 7/14/30 expense + income projections + key insight |
| `list_anomalies` | Active flagged transactions + explanation + severity |
| `get_summary` | Monthly income/expense/net + top expense + active anomalies |
| `restock` | Petugas/Admin +stock; variant/pangkalan; audit |

Role restrictions are enforced in tool handlers, not only in prompts. **Offline Indonesian + English NLP** recognizes create + compound (`dan` / `;`) transactions, amounts `Rp`, `300rb`, `300.000`, `1.8jt`, `25rb`, quantities, variants, payment, order, complete order, stock, quota, forecast, anomaly, summary, restock; greeting; clarification when amount missing. No dummy response. No auto-deletion in chat.

SSE token payload key is `text`. `done` includes `intent`, `emotion`, `action_payload`, tools, message/session ids. `action_payload` is JSON-safe.

---

## API

Prefix `/api`; health `GET /api/health`; metadata `GET /api/meta`. Interactive OpenAPI `/docs`.

### Auth
- `POST /api/auth/register` — publik, selalu membuat akun `warga`
- `POST /api/auth/login` — body `{ email, password }`; backend mendeteksi peran akun dari database dan mengembalikannya pada `user.role`. Field `role` dari klien lama diabaikan (tidak lagi memicu `403`); kredensial salah → `401` ("Email atau password salah.")
- `POST /api/auth/demo/{warga|petugas|admin}` — **nonaktif default (`403`)**; hanya aktif bila `ELPIJI_ENABLE_DEMO_LOGIN=1` (lokal tepercaya)
- `POST /api/auth/demo-login` body `{ "role": "admin" }` — sama, `403` secara default; jembatan demo UI/Laravel memakai `POST /api/auth/login` + kredensial akun terdaftar
- `GET /api/auth/me`
- `PATCH /api/auth/preferences` `{ preferred_nav_style }`
- `PATCH /api/auth/profile`

**Six `NavStyleMode`:** `liquid_glass`, `neon_lens`, `bounce`, `neon_wave`, `spotlight`, `floating_button`. Five tabs for `petugas`/`warga`; six tabs for `admin` (includes `/app/audit`). `/app/audit` and `/api/audit` are admin-only. Persistence to backend + Capacitor + local cache.

### Transactions
- `GET /api/transactions`, `POST`, `GET /{id}`, `PATCH /{id}`, `PUT /{id}`, `DELETE /{id}`
- `POST /api/transactions/bulk-delete`
- `GET /api/transactions/summary`
- `GET /api/transactions/export.csv`
- `POST /api/transactions/bulk-delete`

### Stock
- `GET/POST /api/stocks`; `GET /api/stocks/summary`; `GET/PATCH/PUT/DELETE /api/stocks/{id}`; `POST /api/stocks/restock`

### Orders
- `GET/POST /api/orders`; `GET /api/orders/{id}`; `POST /api/orders/{id}/advance`; `PATCH /api/orders/{id}/status`; `POST/PATCH /api/orders/{id}/cancel`

### Planning
- Goals `GET/POST /api/goals`; `PATCH/PUT /api/goals/{id}`; `DELETE`; `POST /{id}/deposit`; `POST /{id}/withdraw`
- Budgets `GET/POST /api/budgets`; `PATCH/PUT/DELETE /api/budgets/{id}`; query `month=YYYY-MM`
- Recurring `GET/POST /api/recurring`; `PATCH/PUT/DELETE /api/recurring/{id}`; `POST /api/recurring/run-due`

### Bookkeeping (Excel `.xlsx`)
- `GET /api/bookkeeping/export.xlsx` (alias tersembunyi: `GET /api/transactions/export.xlsx`, `GET /api/bookkeeping/export`) — query `type=income|expense`, `category`, `date_from`, `date_to` (format `YYYY-MM-DD`). Akses: sesi JWT `admin` atau header `X-API-Key` cocok `BOOKKEEPING_API_KEY` (fallback `PROFIT_PREDICTION_API_KEY` → `GROQ_API_KEY` → `GROQ_DASHBOARD_KEY`). Respons `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="elpijix-pembukuan-YYYY-MM-DD.xlsx"`, `Cache-Control: no-store`; sheet `Ringkasan`, `Harian`, `Mingguan`, `Bulanan`, `Detail` dengan rumus Excel; audit `bookkeeping.export_xlsx`; nilai API key tidak pernah disimpan/ditulis.

### Dashboard / ML / Chat / Audit
- `GET /api/dashboard`
- `GET /api/ml/insights`; `GET /api/ml/preview`; `GET/POST /api/ml/forecast`; `POST /api/ml/retrain` — zero-data: `data_available: false`, metrik `0`, `drivers: []`, `clusters: []`
- `GET /api/ml/anomalies`; `POST /api/ml/anomalies/rescan`; `PATCH/POST /api/ml/anomalies/{id}/review`; `POST /{id}/dismiss`
- `POST /api/ml/predict-category`; `POST /api/ml/simulate`; `POST /api/ml/what-if`; `GET /api/ml/persona`
- `GET /api/ml/profit-prediction` — prediksi profit/rugi bulan berjalan (ensemble + Monte Carlo), dihitung segar (tanpa cache/fingerprint); ledger kosong → `422`; header `X-API-Key` (`PROFIT_PREDICTION_API_KEY`, atau fallback ke `GROQ_API_KEY`/`GROQ_DASHBOARD_KEY` bila kosong) atau JWT admin/petugas; `?refresh=true` diterima untuk kompatibilitas
- `POST /api/chat/stream`; `GET/DELETE /api/chat/history`; `GET /api/chat/prompts`
- `GET /api/audit`

---

## Web Audio + native haptics

`SoundEngine` creates zero-asset procedural Web Audio tones, global mute. Required methods:

```ts
playElasticSplash()
playNavTick()
playCylinderClink()
playSuccessChime()
playAnomalyAlert()
playChatToken()
```

Nav ticks on all six; splash; cylinder interaction; successful CRUD/order; warning; chat token. Native `Haptics`, `StatusBar.Style.Light`, `#F8FAFC`, `Preferences`, safe `try/catch`, persisted token/user/role/nav/server; press/success/warning feedback.

**Capacitor:** appId `com.elpijix.distribusi.ai`; appName `ELPIJI-X`; webDir `dist`; Android `usesCleartextTraffic=true`; `network_security_config.xml`; INTERNET. **Cross-platform safe area** top/right/bottom/left; 5-tab safe bottom nav; mobile layout; configurable server. Startup `elpijix_schema_v4` removes only stale session keys; server URL + native session are preserved when valid.

Android emulator backend `http://10.0.2.2:8000`. Real phone LAN `http://<laptop-LAN-IP>:8000`. Backend binds `0.0.0.0`. Firewall allow local-network inbound for ports. `http://localhost` on Android refers to the phone, not laptop.

---

## Android `.apk`

```powershell
.\build-apk.ps1
# or .\scripts\build-apk.ps1 / .\scripts\build-apk.cmd
# or inside frontend: npm run android:build
```

```bash
bash build-apk.sh
# or bash scripts/build-apk.sh
```

Requires **Android SDK**, **JDK**, Gradle + `ANDROID_HOME` or `ANDROID_SDK_ROOT`. Scripts run typecheck → production build → `npx cap sync android` → `gradlew(.bat) assembleDebug`, copy `app-debug.apk` to **`elpijix-debug.apk`**. `npx cap sync android` alone is verified; actual APK output is only claimed when Gradle returns success.

---

## Testing & verification

```powershell
cd backend
& $env:ELPIJI_PYTHON -m pytest tests -q       # use python -m pytest if ELPIJI_PYTHON unset
& $env:ELPIJI_PYTHON verify_e2e.py            # live E2E + npm run build; add --skip-build to omit the build

cd ../frontend
npm run typecheck
npm run build
npx cap sync android
```

Tests use an isolated temp DB. Coverage includes three roles + demo + registration, JWT secret guard, explicit CORS allow-list, 403 demo endpoints, 180-day seed, stock LPG-only inventory, transaction full CRUD + update + delete + filter + CSV + bulk + audit, Excel bookkeeping export (API key / admin session / role denial / `.xlsx` structure & formulas / zero-data / audit without leaking key), role scope, orders + quota + cancel + stock + income + idempotence, goals atomic deposit/withdraw, budgets live spend, recurring run-due, ML horizons + confidence + metrics + drivers + persona + what-if + anomaly + review + category + retrain, zero-data ML insights (`data_available: false`, zero metrics, no clusters), fresh profit prediction + 422 on empty ledger, LISA SSE + compound + tools + confirmation + history + roles, preferences.

Safe verification of current repo simply runs those commands. Existing user processes are not stopped.
