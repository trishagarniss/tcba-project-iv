# Prediksi Saham Multi-Sektor Indonesia

Proyek ini memproses data OHLCV saham Indonesia dari lima sektor melalui lapisan Bronze, Silver, dan Gold. Azure Functions menjalankan pipeline dan menyediakan API, Azure Data Factory (ADF) mengatur alur harian, dan dashboard LenSaham menampilkan data Gold serta hasil prediksi melalui Azure Function API.

## Cakupan saham dan format data

Daftar ticker berada di `configs/stock_universe.csv` dan berisi 50 saham dari lima sektor: keuangan (`Financials`), kesehatan (`Healthcare`), barang konsumen primer (`Consumer Non-Cyclicals`), properti dan real estat (`Properties and Real Estate`), serta konsumen non-primer (`Consumer Cyclicals`). Simbol Yahoo Finance menggunakan akhiran `.JK`. Data diambil dengan interval satu hari bursa (`1d`) hingga sepuluh tahun; saham yang baru tercatat memiliki riwayat lebih pendek.

Di Bronze, satu CSV mentah disimpan untuk setiap ticker (contoh: `bronze/history/sector=financials/ticker=BBNI.JK/history.csv`). Tahap transform menambahkan nama perusahaan dan sektor dari daftar ticker, lalu menyimpan satu tabel Parquet gabungan di Silver.

Kolom CSV mentah: `ticker`, `trade_date`, `open`, `high`, `low`, `close`, `adj_close`, dan `volume`. Kolom dividen dan stock split tidak dipakai sebagai fitur model. `adj_close` sudah disesuaikan untuk aksi korporasi; untuk menghitung gap dan rentang harga, nilai OHLC dikalikan faktor `adj_close / close` agar split atau dividen tidak terbaca sebagai pergerakan harga biasa.

## Menyiapkan dan menjalankan secara lokal

Gunakan Python 3.11 atau lebih baru. Jalankan perintah berikut dari folder utama proyek di PowerShell:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m sectorstock.cli check-universe --period 10y
```

Periksa `data/reports/universe_coverage.csv` sebelum menjalankan backfill penuh:

```powershell
python -m sectorstock.cli ingest-history --period 10y
python -m sectorstock.cli transform
python -m sectorstock.cli features
python -m sectorstock.cli retrain --force
python -m sectorstock.cli score
```

## Pembersihan data dan pemodelan

Tahap transform membaca tanggal dan kolom numerik, membuang baris OHLCV yang tidak valid, menghapus duplikat `(ticker, trade_date)`, serta menambahkan metadata sektor dan perusahaan. Hari libur bursa tidak diinterpolasi.

Model menggunakan delapan fitur dari data historis: return 1, 5, dan 20 hari bursa; gap pembukaan; rentang harga harian; volatilitas return 5 dan 20 hari; serta volume relatif 20 hari. Untuk setiap sektor, model multi-output memprediksi return kumulatif dan arah positif pada tiap horizon **1H sampai 20H**. Satu artifact `.joblib` per sektor berisi empat estimator: Linear Regression, Logistic Regression, HistGradientBoostingRegressor, dan HistGradientBoostingClassifier.

Model dilatih per sektor dengan pembagian kronologis **80% latih / 20% uji** (dengan purge 20 hari bursa sebelum data uji). Metrik evaluasi holdout (MAE return dan akurasi arah untuk Regresi Linear/Logistik serta Boosting) disimpan per sektor dan horizon di Gold. Retrain dapat dilewati jika tanggal terbaru di Silver belum berubah dan artifact multi-output sudah tersedia. Versi artifact lama yang melewati batas retensi 30 hari dibersihkan saat retrain berhasil, sementara model aktif tetap dipertahankan. Pergerakan harga tidak pasti; keluaran model adalah hasil riset, bukan saran investasi.

## Azure Functions dan orkestrasi

Secara lokal, pipeline menggunakan folder data proyek. Di Azure, gunakan `AZURE_STORAGE_CONNECTION_STRING` atau `AZURE_STORAGE_ACCOUNT_URL`, siapkan container Blob privat `bronze`, `silver`, dan `gold`, serta gunakan managed identity Function App untuk akses data. Jangan simpan connection string atau Function Key di Git.

Rute HTTP Function yang digunakan pipeline dan dashboard:

- `GET /api/health`
- `GET /api/dashboard-data`
- `GET /api/consumer-data` — data Silver/Gold untuk konsumen API, memerlukan access token Microsoft Entra dengan app role `Stocks.Read.All`. Query opsional: `dataset=prices|predictions`, `ticker`, `from`, `to`, `page`, dan `page_size` (maksimal 1000). Konfigurasikan `ENTRA_TENANT_ID` dan `ENTRA_API_AUDIENCE` di environment Function App.
- `POST /api/ingest-daily`
- `POST /api/transform`
- `POST /api/features`
- `POST /api/retrain`
- `POST /api/score`

Urutan ADF harian yang dirancang: `ingest-daily` → `transform` → `features` → `retrain` → `score`. Pengambilan riwayat sepuluh tahun dijalankan satu kali melalui backfill lokal/khusus, bukan setiap hari.

## Dashboard

Dashboard berada di `dashboard/`. Secara lokal, jalankan `npm install` lalu `npm run dev` dari folder tersebut. Dashboard mengambil data dari endpoint Azure melalui `NEXT_PUBLIC_DASHBOARD_API_URL`; berkas `.env.local` diabaikan Git. Jika endpoint belum tersedia, dashboard memakai snapshot `dashboard/public/market-snapshot.json`.

Halaman yang ditampilkan pada navigasi dashboard:

- **Overview** (`/`): ringkasan indeks sektor komposit, proyeksi kurva 1H–20H, dan daftar emiten teratas.
- **Market Data** (`/market/`): ringkasan harga pasar harian dan perbandingan sektor.
- **AI Predictions** (`/predictions/`): tabel prediksi return, probabilitas naik, dan arah per ticker untuk horizon 1H–20H (Regresi dan Boosting).
- **Stock Analysis** (`/stocks/`): profil emiten, grafik harga historis, serta proyeksi 1H–20H per saham.
- **Model Performance** (`/model-performance/`): ringkasan data latih/uji, tanggal retrain terakhir, KPI MAE & akurasi (Linear/Logistik dan Boosting), serta tabel rincian holdout dengan filter sektor, horizon, model, dan pagination.

Frontend production di-host oleh Vercel di [tcba-dashboard.vercel.app](https://tcba-dashboard.vercel.app/). Repo GitHub `trishagarniss/tcba-project-iv` terhubung ke Vercel untuk deployment dari branch `main`.

## GitHub dan deployment

GitHub menyimpan source, riwayat perubahan, pemeriksaan CI, serta menjadi sumber deployment Vercel dan Azure Function App melalui workflow repository. Berkas `data/`, pengaturan lokal, `.env`, artifact model, serta virtual environment tidak disertakan di Git.

## Catatan penyedia data

`yfinance` adalah pustaka riset independen; penggunaan data mengikuti ketentuan Yahoo. Lihat [dokumentasi yfinance](https://ranaroussi.github.io/yfinance/).
