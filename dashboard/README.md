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

Untuk menguji proxy lokal, buat `dashboard/.env.local`:

```dotenv
NEXT_PUBLIC_DASHBOARD_API_URL=/api/dashboard-data
AZURE_DASHBOARD_URL=https://func-tcba-idxsector-ctg8beftf8hgbqev.indonesiacentral-01.azurewebsites.net/api/dashboard-data
AZURE_DASHBOARD_FUNCTION_KEY=<function-key-khusus-dashboard_data>
AZURE_CONSUMER_API_URL=https://func-tcba-idxsector-ctg8beftf8hgbqev.indonesiacentral-01.azurewebsites.net/api/consumer
AZURE_CONSUMER_FUNCTION_KEY=<function-key-khusus-consumer_gateway>
```

Jangan commit `.env.local` atau menaruh Function key pada variabel berawalan `NEXT_PUBLIC_`. Di Vercel, atur tiga variabel yang sama pada Project Settings → Environment Variables; `AZURE_DASHBOARD_URL` dan `AZURE_DASHBOARD_FUNCTION_KEY` hanya dipakai server-side. Setelah mengubah variabel, deploy ulang.

Halaman **Akses API** ada di footer. Proxy `/api/consumer/[action]` hanya meneruskan `register` dan `verify` ke Azure Function menggunakan `AZURE_CONSUMER_FUNCTION_KEY`; key tidak dikirim ke browser. Di Vercel, simpan `AZURE_CONSUMER_API_URL` sebagai Config dan `AZURE_CONSUMER_FUNCTION_KEY` sebagai Secret, lalu deploy ulang setelah semua app settings Azure siap.

Buka `http://localhost:3000`. Jika variabel API tidak diatur, dashboard membaca `public/market-snapshot.json`. Label sumber data dan tanggal menunjukkan data yang berhasil dimuat.

## Halaman

- `/` ringkasan universe dan return estimasi teratas
- `/predictions/` tabel 50 saham, filter sektor/horizon/model, pencarian, dan ekspor CSV
- `/stocks/BBRI/` detail harga dan dua horizon (5 dan 20 hari bursa; tersedia untuk ticker di universe)
- `/monitoring/` laporan drift fitur dan status evaluasi hasil aktual
- `/methodology/` fitur, target, model, dan alur evaluasi
- `/api-access/` pendaftaran organisasi, verifikasi email, dan penerbitan token Bearer 12 jam melalui ACS Email

## Build dan hosting

```powershell
npm run lint
npm run build
```

Next.js menghasilkan halaman statis dan halaman detail ticker yang diprerender, serta menjalankan route proxy `/api/dashboard-data` sebagai fungsi server Vercel. Frontend production di-host oleh Vercel di [tcba-dashboard.vercel.app](https://tcba-dashboard.vercel.app/). Repo GitHub `trishagarniss/tcba-project-iv` terhubung ke Vercel; push ke branch `main` memicu build dan deployment. Dashboard memanggil proxy Vercel, yang meneruskan request ke Azure dengan Function key server-side. Endpoint Azure mengembalikan JSON dengan skema yang sama seperti snapshot lokal.

UI memakai ikon Lucide. Kode ticker dipakai sebagai identitas saham; logo perusahaan tidak ditarik dari sumber yang belum diverifikasi. Semua estimasi bersifat riset dan bukan rekomendasi investasi.
