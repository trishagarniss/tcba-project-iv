# Prediksi Saham Multi-Sektor Indonesia

Proyek ini memproses data OHLCV saham Indonesia dari lima sektor melalui lapisan Bronze, Silver, dan Gold. Azure Functions menjalankan kode pipeline, Azure Data Factory (ADF) mengatur urutannya, dan dashboard LenSaham menampilkan data Gold melalui Azure Function API.

## Cakupan saham dan format data

Daftar ticker berada di `configs/stock_universe.csv` dan berisi 50 saham dari sektor keuangan, kesehatan, barang konsumen non-primer, properti dan real estat, serta konsumen siklikal. Simbol Yahoo menggunakan akhiran `.JK`. Data diambil dengan interval satu hari bursa (`1d`) hingga sepuluh tahun; saham yang baru tercatat wajar memiliki riwayat lebih pendek.

Di Bronze, simpan satu CSV mentah untuk setiap ticker. Contoh jalur: `bronze/history/sector=financials/ticker=BBNI.JK/history.csv`. Pola yang sama digunakan untuk sektor lain agar ticker yang gagal atau belum memiliki data mudah ditemukan dan diulang. Pengambilan data historis awal juga menulis berkas ringkas `data/exports/indonesia_multisector_daily_10y.csv`. Tahap transform menambahkan nama perusahaan dan sektor dari daftar ticker, lalu menyimpan satu tabel Parquet gabungan di Silver.

Kolom CSV mentah: `ticker`, `trade_date`, `open`, `high`, `low`, `close`, `adj_close`, dan `volume`. Kolom peristiwa dividen dan stock split tidak dipakai sebagai fitur model. `adj_close` sudah disesuaikan untuk aksi korporasi. Untuk menghitung gap dan rentang harga, nilai OHLC dikalikan faktor `adj_close / close` agar perubahan akibat split atau dividen tidak terbaca sebagai pergerakan harga biasa.

## Menyiapkan dan menjalankan secara lokal

Gunakan Python 3.11 atau lebih baru. Jalankan perintah berikut dari folder utama proyek di PowerShell:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m sectorstock.cli check-universe --period 10y
```

Periksa `data/reports/universe_coverage.csv` sebelum membuat resource cloud. Pengambilan riwayat dilakukan berurutan dengan jeda antarpermintaan. Jika penyedia membatasi permintaan, proses berhenti; proses ini tidak mencoba ulang melewati batas tersebut.

```powershell
python -m sectorstock.cli ingest-history --period 10y
python -m sectorstock.cli transform
python -m sectorstock.cli features
python -m sectorstock.cli retrain --force
python -m sectorstock.cli score
python -m sectorstock.cli check-drift
python -m sectorstock.cli check-performance
```

## Pembersihan data dan pemodelan

Tahap transform membaca tanggal dan kolom numerik, membuang baris OHLCV yang tidak valid atau memiliki hubungan high/low yang mustahil, menghapus duplikat `(ticker, trade_date)`, serta menambahkan metadata sektor dan perusahaan. Harga tidak diinterpolasi: hari libur bursa dan hari tanpa perdagangan bukan observasi yang hilang. Silver menyimpan tabel harga faktual; fitur dan label model disimpan terpisah.

Model menggunakan delapan fitur dari data saat ini dan masa lalu: return 1, 5, dan 20 hari bursa; gap pembukaan; rentang harga harian; volatilitas return 5 dan 20 hari; serta volume relatif 20 hari. Kode lokal saat ini memakai horizon 5 dan 20 hari bursa. Untuk tiap sektor dan horizon, Linear Regression serta HistGradientBoostingRegressor memperkirakan return adjusted close ke depan; Logistic Regression serta HistGradientBoostingClassifier memperkirakan peluang return positif. Jumlah maksimum artifact model per set versi adalah 40 (5 sektor × 2 horizon × 4 jenis model).

Model sektor dilatih menggunakan saham-saham dalam sektornya, bukan satu model terpisah untuk setiap ticker. Keempat kandidat memakai pemisahan data kronologis dan jeda label yang sama; metrik perbandingan disimpan untuk setiap sektor dan horizon. Perubahan horizon 5/20 di dokumen dan kode lokal ini **belum di-deploy ke Azure**; Function App masih memakai kode yang sudah di-deploy sampai perubahan di-push dan workflow deployment selesai.

Saat scoring harian, baris terbaru menghasilkan prediksi menggunakan model baseline dan boosting untuk horizon 5 dan 20 hari bursa. Retrain dapat dilewati jika tanggal terbaru di Silver belum berubah dan semua keluarga model sudah tersedia. Untuk horizon baru yang belum memiliki artifact, model perlu dilatih sebelum prediksinya tersedia. Pergerakan harga tidak pasti; keluaran model adalah hasil riset, bukan saran investasi.

`check-drift` membandingkan 20 sesi terbaru tiap sektor dengan 252 sesi sebelumnya. Laporan PSI dan uji Kolmogorov–Smirnov (KS) disimpan di `gold/reports/feature_drift_latest.csv` dan `.json`. Nilai p KS disesuaikan menggunakan Benjamini–Hochberg untuk seluruh pasangan sektor-fitur. PSI ≥ 0,20 atau p KS terkoreksi < 0,05 memberi peringatan drift; PSI ≥ 0,25 masuk kategori tinggi. Ambang ini panduan awal yang perlu disesuaikan dengan data proyek. Drift fitur bukan pemicu retrain otomatis.

Setiap `score` juga menambahkan prediksi ke `gold/stocks/predictions_history.csv` agar return aktual pada akhir horizon dapat dievaluasi. `check-performance` mencocokkan prediksi yang sudah matang dengan hasil di Silver dan melaporkan MAE return serta balanced accuracy arah ke `gold/reports/realized_performance_latest.csv`. Laporan tidak dapat membuat arsip prediksi historis secara mundur. Evaluasi baru tersedia setelah prediksi disimpan dan seluruh horizon 5 atau 20 sesi berlalu. Rute Function-nya adalah `/api/check-drift` dan `/api/check-performance`; status penjadwalannya perlu diperiksa di Azure.

## Azure Functions dan orkestrasi

Secara lokal, pipeline menggunakan folder data proyek. Di Azure, gunakan `AZURE_STORAGE_CONNECTION_STRING` atau `AZURE_STORAGE_ACCOUNT_URL`, siapkan container Blob privat `bronze`, `silver`, dan `gold`, serta gunakan managed identity Function App untuk akses data. Jangan simpan connection string atau Function Key di Git.

Rute HTTP Function:

- `GET /api/health`
- `GET /api/dashboard-data`
- `POST /api/ingest-daily`
- `POST /api/transform`
- `POST /api/features`
- `POST /api/retrain`
- `POST /api/score`
- `POST /api/check-drift`
- `POST /api/check-performance`

Urutan ADF harian yang dirancang: ingest harian → transform → features → retrain → score → pemeriksaan drift → evaluasi prediksi yang sudah matang. Gunakan satu pemilik jadwal di ADF; jangan aktifkan Function Timer untuk alur yang sama. Pengambilan riwayat sepuluh tahun dijalankan satu kali melalui perintah lokal atau pekerjaan backfill khusus, bukan setiap hari. Resource Azure dikelola terpisah dan tidak dibuat otomatis oleh kode repository.

## Dashboard

Dashboard berada di `dashboard/`. Secara lokal, jalankan `npm install` lalu `npm run dev` dari folder tersebut. Dashboard mengambil data dari endpoint Azure melalui `NEXT_PUBLIC_DASHBOARD_API_URL`; berkas `.env.local` lokal diabaikan Git. Jika endpoint belum tersedia, dashboard memakai snapshot `dashboard/public/market-snapshot.json`.

Frontend production di-host oleh Vercel di [tcba-dashboard.vercel.app](https://tcba-dashboard.vercel.app/). Repo GitHub `trishagarniss/tcba-project-iv` terhubung ke Vercel untuk deployment dari branch `main`. Azure Function tetap menjadi sumber API dan data Gold.

## GitHub dan deployment

GitHub menyimpan source, riwayat perubahan, pemeriksaan CI, serta menjadi sumber deployment Vercel. Push ke branch produksi yang terhubung memicu deployment Vercel. Workflow repository menangani pemeriksaan kode dan deployment Function App ke Azure. Berkas `data/`, pengaturan lokal, `.env`, artifact model, serta virtual environment tidak disertakan di Git.

## Catatan penyedia data

`yfinance` adalah pustaka riset independen; penggunaan data mengikuti ketentuan Yahoo. Periksa ketentuan terbaru dan persetujuan dosen sebelum mengaktifkan permintaan harian otomatis di Azure. Lihat [dokumentasi yfinance](https://ranaroussi.github.io/yfinance/).
