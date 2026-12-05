# Alur saham harian di Azure Data Factory

## Catatan checkpoint (4 Desember 2026)

- Data Factory: `adf-tcba-idxsector`, pada resource group `rg-tcba-idxsector`, region Indonesia Central.
- Linked service Azure Function: `ls_tcba_function`. Linked service menyimpan Function Key khusus `adf-pipeline` sebagai kredensial terenkripsi di ADF. Key tidak disimpan di repository ini.
- Pipeline: `pl_stock_daily`, dengan aktivitas POST berurutan untuk `ingest-daily`, `transform`, `features`, `retrain`, dan `score`. Maksimal satu run berjalan pada satu waktu; setiap aktivitas memiliki tiga percobaan ulang dengan jeda 60 detik.
- Schedule trigger: `trg_stock_daily_2300`, dijadwalkan setiap hari pukul 23.00 WIB (`SE Asia Standard Time`). Pada checkpoint ini statusnya **Stopped**, sambil menunggu gate retrain dua sesi perdagangan diterapkan dan pipeline berhasil diuji. Periksa status trigger terkini di ADF Studio sebelum mengandalkannya.

## Gate retrain

`sectorstock/model.py` menunggu setidaknya dua tanggal perdagangan Silver yang baru dan berbeda dari tanggal pelatihan model sebelumnya sebelum melakukan retrain. Jika tanggal baru belum cukup, respons melaporkan `skipped_no_new_date` atau `skipped_waiting_for_two_new_sessions`; model lama tetap dapat dipakai untuk scoring. Perubahan gate ini harus di-push ke `main` dan berhasil di-deploy ke Function App agar berlaku di Azure.

## Sebelum mengaktifkan jadwal

1. Pastikan perubahan kode retrain sudah ter-deploy ke Function App.
2. Di ADF Studio, jalankan Debug untuk `pl_stock_daily`; periksa urutan aktivitas, kebijakan retry, tanggal `as_of` terbaru, dan apakah `IngestDaily.errors` berisi kegagalan.
3. Jika ingest melaporkan error ticker meskipun status HTTP sukses, tambahkan pemeriksaan respons parsial sebelum pipeline dianggap berhasil.
4. Aktifkan `trg_stock_daily_2300` hanya setelah Debug berhasil.

Pipeline harian tidak menjalankan backfill sepuluh tahun. Dashboard di-host terpisah di Vercel dan membaca data dari Azure Function API.
