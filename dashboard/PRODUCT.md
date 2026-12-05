# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Mahasiswa dan analis pemula yang ingin memahami penerapan machine learning pada saham Bursa Efek Indonesia (BEI), bukan trader yang membutuhkan sinyal real-time.

## Product Purpose

Membantu pengguna memahami dan mengevaluasi hasil riset saham berbasis machine learning dengan mengeksplorasi saham dan sektor, membandingkan prediksi, serta membaca evaluasi dan pemantauan model. Dashboard membantu pembelajaran dan penilaian hasil riset, bukan penentuan transaksi.

## Positioning

Positioning belum diformalkan. Arah yang diusulkan: dashboard riset edukatif untuk memahami dan membandingkan prediksi saham BEI berdasarkan ticker, sektor, horizon, dan performa model. Nilainya adalah penyajian prediksi return dan arah bersama konteks metodologi serta evaluasinya; produk tidak mengklaim sumber data baru atau akurasi yang terjamin.

## Operating Context

Pengguna meninjau snapshot data historis saham, membandingkan return estimasi dan arah harga pada horizon 3, 5, dan 7 hari bursa, lalu memeriksa evaluasi aktual dan perubahan distribusi fitur. Data yang ditampilkan berasal dari snapshot lokal. Ingest belum otomatis, sehingga penggunaan rutin harian belum didukung.

## Capabilities and Constraints

- Prediksi return dan arah dapat dieksplorasi per ticker dan sektor, dengan horizon 3, 5, dan 7 hari bursa.
- Model regresi dan boosting dibandingkan bersama metrik evaluasinya.
- Pemantauan drift menunjukkan perubahan distribusi fitur untuk ditinjau; drift bukan bukti otomatis bahwa performa model memburuk.
- Data merupakan snapshot lokal, bukan data live atau sinyal real-time.
- Hasil adalah riset, bukan rekomendasi membeli atau menjual saham; prediksi tidak menjamin hasil.

## Evidence on Hand

- Aplikasi Next.js yang ada menyediakan ringkasan pasar, tabel prediksi, halaman detail saham, pemantauan, dan metodologi.
- Snapshot yang digunakan berada di `public/market-snapshot.json`.
- Dokumentasi dan antarmuka menjelaskan data OHLCV historis saham BEI, prediksi return serta arah, evaluasi model, dan pemantauan drift.

## Brand Commitments

Nama merek produk adalah AruSaham.

## Product Principles

- Utamakan pemahaman dan evaluasi riset, bukan keputusan transaksi.
- Tampilkan konteks tanggal snapshot, ticker atau sektor, dan horizon bersama prediksi.
- Jelaskan metode dan evaluasi agar angka tidak tampil sebagai hasil tanpa konteks.
- Sajikan drift sebagai sinyal pemeriksaan, bukan vonis performa.
- Jangan menyiratkan data live, dukungan pemantauan harian otomatis, atau akurasi yang terjamin.

## Open Decisions

Kebutuhan aksesibilitas khusus belum ditetapkan.
