# E-LPG Rayhan ML Service

Layanan machine learning prediktif untuk aplikasi **E-LPG Rayhan**. Service ini
terpisah dari integrasi AI generatif (Gemini/Groq) yang sudah ada: AI generatif
menjawab pertanyaan, sedangkan service ini menghitung prediksi dari data transaksi.

## Arsitektur

```
Laravel (PHP)  ──HTTP + X-ML-Token──▶  FastAPI (Python)  ──PyMySQL──▶  MariaDB
      │                                      │
      └── halaman /machine-learning          └── artefak model di ml-service/artifacts
```

- **Laravel** menampilkan dashboard ML, memanggil service lewat
  `App\Services\MachineLearning\MachineLearningClient`, dan menyimpan cache
  payload selama 300 detik.
- **FastAPI** memuat data langsung dari database `gas_rayhan`, melatih model,
  lalu mengembalikan payload JSON siap tampil.
- **Tanpa pandas/scikit-learn.** Seluruh algoritma diimplementasikan dengan
  NumPy agar service tetap berjalan di Windows dengan Application Control /
  Smart App Control yang memblokir DLL pandas dan scikit-learn.

## Model

| Model | Algoritma | Fallback |
|---|---|---|
| Peramalan permintaan | Holt-Winters aditif musiman (grid search) | Rata-rata bergerak per hari |
| Risiko stok | Monte Carlo 5.000 skenario + safety stock + reorder point | — |
| Segmentasi pelanggan | KMeans + PCA 2D + silhouette (RFM) | Aturan RFM |
| Prediksi churn | Regresi logistik dengan snapshot bulanan | Skor heuristik recency/frekuensi |
| Deteksi anomali | Isolation Forest (NumPy) | Z-score |

## Menjalankan

Prasyarat: Python 3.11+ dan database MariaDB/MySQL `gas_rayhan` yang sama
dengan Laravel.

```powershell
cd C:\pro\e-lpg-rayhan\ml-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# Jalankan service
.\run.ps1
```

Atau manual:

```powershell
cd C:\pro\e-lpg-rayhan\ml-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8100
```

Buka dashboard: `http://127.0.0.1:8000/machine-learning` (login sebagai admin).

### Konfigurasi

Service membaca `.env` Laravel di root project, lalu dapat ditimpa oleh
`ml-service/.env`. Variabel penting:

| Variabel | Default | Keterangan |
|---|---|---|
| `ML_SERVICE_TOKEN` | kosong | Harus sama dengan token di Laravel |
| `ML_DATA_MODE` | `auto` | `auto`, `real`, atau `demo` |
| `ML_DEMO_FALLBACK` | `true` | Pakai dataset simulasi bila data asli minim |
| `ML_MIN_REAL_DAYS` | `60` | Ambang hari data asli |
| `ML_MIN_REAL_ORDERS` | `120` | Ambang pesanan data asli |
| `ML_MIN_REAL_CUSTOMERS` | `30` | Ambang pelanggan data asli |
| `ML_FORECAST_HORIZON` | `14` | Jumlah hari prediksi |
| `ML_LEAD_TIME_DAYS` | `3` | Lead time restock |
| `ML_REVIEW_PERIOD_DAYS` | `7` | Periode review stok |
| `ML_SERVICE_LEVEL` | `0.95` | Service level safety stock |
| `ML_ANOMALY_CONTAMINATION` | `0.08` | Proporsi anomali yang diharapkan |
| `ML_DEMO_DAYS` | `180` | Panjang dataset simulasi |
| `ML_DEMO_CUSTOMERS` | `64` | Jumlah pelanggan simulasi |
| `ML_RANDOM_SEED` | `42` | Seed agar hasil demo deterministik |

## Endpoint

Semua endpoint selain `/` memerlukan header `X-ML-Token` bila token diisi.

| Method | Path | Fungsi |
|---|---|---|
| `GET` | `/health` | Status service, database, dan model |
| `GET` | `/insights` | Payload lengkap (cache internal 300 detik) |
| `GET` | `/insights?refresh=true` | Paksa latih ulang |
| `POST` | `/train` | Latih ulang seluruh model |
| `GET` | `/model-info` | Metadata artefak model |
| `GET` | `/dataset-status` | Mode data dan kualitas dataset |

Contoh:

```powershell
$token = "token-dari-.env"
curl.exe -H "X-ML-Token: $token" http://127.0.0.1:8100/health
curl.exe -H "X-ML-Token: $token" "http://127.0.0.1:8100/insights?refresh=true"
```

## Mode demo

Data live saat ini belum memenuhi ambang minimum (60 hari, 120 pesanan,
30 pelanggan). Bila `ML_DATA_MODE=auto` dan `ML_DEMO_FALLBACK=true`, service
membuat dataset simulasi deterministik 180 hari / 64 pelanggan agar semua model
bisa dilatih dan diuji. Dashboard menampilkan banner **Mode Simulasi Aktif**;
angka simulasi tidak boleh dijadikan dasar keputusan bisnis nyata.

Setelah data asli cukup, service otomatis beralih ke data asli. Untuk memaksa:

```env
ML_DATA_MODE=real
```

## Latih ulang

- Tombol **Latih Ulang Model** di `/machine-learning`.
- `php artisan ml:train` dari root project.
- Terjadwal otomatis setiap hari pukul 02:00
  (`routes/console.php`, `withoutOverlapping`).

## Uji cepat

```powershell
cd C:\pro\e-lpg-rayhan\ml-service
.\.venv\Scripts\python.exe test_pipeline.py
```

Perintah ini melatih semua model tanpa server HTTP dan mencetak ringkasan.
File hasil `insights.json` diabaikan oleh git.

## Troubleshooting

| Gejala | Solusi |
|---|---|
| Dashboard menampilkan “Layanan ML belum dapat diakses” | Pastikan service berjalan di port 8100 |
| HTTP 401 | Samakan `ML_SERVICE_TOKEN` di Laravel dan service |
| Database error | Pastikan MariaDB aktif dan kredensial `DB_*` benar |
| Hasil selalu demo | Tambah data asli atau set `ML_DATA_MODE=real` |
| Port 8100 dipakai | Ubah `ML_SERVICE_URL` Laravel dan port uvicorn |
