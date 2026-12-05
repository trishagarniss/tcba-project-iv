# AruSaham

Dashboard riset saham dengan Next.js App Router, Tailwind CSS, dan data snapshot lokal.

## Menjalankan

Dari folder proyek utama, perbarui snapshot dari Silver, prediksi Gold, dan laporan pemantauan:

```powershell
.\.venv\Scripts\python.exe dashboard\scripts\build_snapshot.py
```

Kemudian:

```powershell
cd dashboard
npm install
npm run dev
```

Buka `http://localhost:3000`. Halaman membaca `public/market-snapshot.json`; label data menunjukkan tanggal snapshot, bukan harga live.

## Halaman

- `/` ringkasan universe dan return estimasi teratas
- `/predictions/` tabel 50 saham, filter sektor/horizon/model, pencarian, dan ekspor CSV
- `/stocks/BBRI/` detail harga dan dua horizon (5 dan 20 hari bursa; tersedia untuk ticker di universe)
- `/monitoring/` laporan drift fitur dan status evaluasi hasil aktual
- `/methodology/` fitur, target, model, dan alur evaluasi

## Build

```powershell
npm run lint
npm run build
```

Next.js menghasilkan static export di `out/`. Halaman dan ticker detail diprerender, sehingga cocok untuk static hosting. Jika API dashboard tersedia nanti, set `NEXT_PUBLIC_DASHBOARD_API_URL` ke endpoint JSON dengan skema sama seperti snapshot. Endpoint tersebut belum ada di Function App.

UI memakai ikon Lucide. Kode ticker dipakai sebagai identitas saham; logo perusahaan tidak ditarik dari sumber yang belum diverifikasi. Semua estimasi bersifat riset dan bukan rekomendasi investasi.
