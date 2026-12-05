# LenSaham

Dashboard riset saham dengan Next.js App Router. Data production dibaca dari Azure Function API; snapshot lokal tersedia sebagai sumber cadangan.

## Menjalankan

Dari folder proyek utama, snapshot lokal dapat diperbarui dari Silver, prediksi Gold, dan laporan pemantauan:

```powershell
.\.venv\Scripts\python.exe dashboard\scripts\build_snapshot.py
```

Kemudian:

```powershell
cd dashboard
npm install
npm run dev
```

Buat `dashboard/.env.local` dengan isi berikut agar dashboard lokal menggunakan API Azure:

```dotenv
NEXT_PUBLIC_DASHBOARD_API_URL=https://func-tcba-idxsector-ctg8beftf8hgbqev.indonesiacentral-01.azurewebsites.net/api/dashboard-data
```

Buka `http://localhost:3000`. Jika variabel API tidak diatur, dashboard membaca `public/market-snapshot.json`. Label sumber data dan tanggal menunjukkan data yang berhasil dimuat.

## Halaman

- `/` ringkasan universe dan return estimasi teratas
- `/predictions/` tabel 50 saham, filter sektor/horizon/model, pencarian, dan ekspor CSV
- `/stocks/BBRI/` detail harga dan dua horizon (5 dan 20 hari bursa; tersedia untuk ticker di universe)
- `/monitoring/` laporan drift fitur dan status evaluasi hasil aktual
- `/methodology/` fitur, target, model, dan alur evaluasi

## Build dan hosting

```powershell
npm run lint
npm run build
```

Next.js menghasilkan halaman statis dan halaman detail ticker yang diprerender. Frontend production di-host oleh Vercel di [tcba-dashboard.vercel.app](https://tcba-dashboard.vercel.app/). Repo GitHub `trishagarniss/tcba-project-iv` terhubung ke Vercel; push ke branch `main` memicu build dan deployment. Vercel menyimpan `NEXT_PUBLIC_DASHBOARD_API_URL` untuk build production. Endpoint Azure mengembalikan JSON dengan skema yang sama seperti snapshot lokal.

UI memakai ikon Lucide. Kode ticker dipakai sebagai identitas saham; logo perusahaan tidak ditarik dari sumber yang belum diverifikasi. Semua estimasi bersifat riset dan bukan rekomendasi investasi.
