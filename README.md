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
- `GET /api/consumer-data` — data Silver/Gold untuk konsumen; menerima token API `Bearer lsh_...` yang diterbitkan setelah verifikasi email ACS, serta token Microsoft Entra lama bila masih dikonfigurasi. `dataset=overview` mengembalikan seluruh payload Overview (ticker, prediksi, riwayat harga 90 sesi, drift, evaluasi, dan metadata) dalam satu respons. `dataset=prices|predictions` memberi halaman data; query filter opsional: `ticker`, `from`, `to`, `page`, dan `page_size` (maksimal 1000).
- `POST /api/consumer/register` dan `POST /api/consumer/verify` — registrasi dan verifikasi email konsumen. Keduanya menggunakan function key `consumer_gateway` dan dipanggil melalui proxy Vercel.
- `POST /api/consumer/revoke` — cabut akses berdasarkan email; gunakan function key `consumer_gateway` hanya dari lingkungan admin tepercaya. `/api/consumer/restore` mengaktifkan kembali konsumen yang dicabut.
- `POST /api/ingest-daily`
- `POST /api/transform`
- `POST /api/features`
- `POST /api/retrain`
- `POST /api/score`

Urutan ADF harian yang dirancang: `ingest-daily` → `transform` → `features` → `retrain` → `score`. Pengambilan riwayat sepuluh tahun dijalankan satu kali melalui backfill lokal/khusus, bukan setiap hari.

### Akses API konsumen

Footer dashboard menyediakan halaman `/api-access/`. Konsumen memasukkan nama organisasi dan email, menerima tautan verifikasi dari Azure Communication Services (ACS) Email, lalu token Bearer 12 jam ditampilkan satu kali di halaman setelah verifikasi. Token disimpan sebagai hash di Blob Storage (Gold), memiliki scope overview/prices/predictions, dibatasi 60 permintaan per menit per token, dan dapat dicabut per email melalui `POST /api/consumer/revoke`. Permintaan email dibatasi satu per menit dan maksimal lima per alamat per 24 jam.

Konfigurasi Function App: `ACS_EMAIL_CONNECTION_STRING`, `ACS_EMAIL_SENDER` (alamat MailFrom dari domain yang sudah terhubung/terverifikasi di ACS Email), dan `PUBLIC_APP_URL=https://tcba-dashboard.vercel.app`. Jangan commit connection string. Pastikan container Gold privat dan Function App dapat menulis ke sana melalui managed identity atau connection string penyimpanan yang sudah dipakai pipeline.

Konfigurasi Vercel (Production): `AZURE_CONSUMER_API_URL=https://func-tcba-idxsector-ctg8beftf8hgbqev.indonesiacentral-01.azurewebsites.net/api/consumer` (Config) dan `AZURE_CONSUMER_FUNCTION_KEY` (Secret, function key khusus `consumer_gateway`). Setelah set environment, deploy ulang Vercel dan Function App. Endpoint data yang diberikan untuk konsumen adalah Azure `/api/consumer-data?dataset=overview`; konsumen mengirim `Authorization: Bearer <token>`.

ACS Email dikenai biaya sesuai jumlah email dan data yang dikirim. Email dan nama organisasi tetap tersimpan di container Gold untuk mengelola penerbitan/pencabutan; hapus data konsumen secara manual bila tidak lagi diperlukan. Alur ini tidak mengirim email sampai ACS, MailFrom, storage, dan deployment dikonfigurasi.

## Dashboard

Dashboard berada di `dashboard/`. Secara lokal, jalankan `npm install` lalu `npm run dev` dari folder tersebut. Dashboard mengambil data dari endpoint Azure melalui `NEXT_PUBLIC_DASHBOARD_API_URL`; berkas `.env.local` diabaikan Git. Jika endpoint belum tersedia, dashboard memakai snapshot `dashboard/public/market-snapshot.json`.

Halaman yang ditampilkan pada navigasi dashboard:

- **Overview** (`/`): ringkasan indeks sektor komposit, proyeksi kurva 1H–20H, dan daftar emiten teratas.
- **Market Data** (`/market/`): ringkasan harga pasar harian dan perbandingan sektor.
- **AI Predictions** (`/predictions/`): tabel prediksi return, probabilitas naik, dan arah per ticker untuk horizon 1H–20H (Regresi dan Boosting).
- **Stock Analysis** (`/stocks/`): profil emiten, grafik harga historis, serta proyeksi 1H–20H per saham.
- **Model Performance** (`/model-performance/`): ringkasan data latih/uji, tanggal retrain terakhir, KPI MAE & akurasi (Linear/Logistik dan Boosting), serta tabel rincian holdout dengan filter sektor, horizon, model, dan pagination.
- **Akses API** (`/api-access/`): daftar organisasi, verifikasi email, dan salin token API.

Frontend production di-host oleh Vercel di [tcba-dashboard.vercel.app](https://tcba-dashboard.vercel.app/). Repo GitHub `trishagarniss/tcba-project-iv` terhubung ke Vercel untuk deployment dari branch `main`.

## GitHub dan deployment

GitHub menyimpan source, riwayat perubahan, pemeriksaan CI, serta menjadi sumber deployment Vercel dan Azure Function App melalui workflow repository. Berkas `data/`, pengaturan lokal, `.env`, artifact model, serta virtual environment tidak disertakan di Git.

## Catatan penyedia data

`yfinance` adalah pustaka riset independen; penggunaan data mengikuti ketentuan Yahoo. Lihat [dokumentasi yfinance](https://ranaroussi.github.io/yfinance/).
