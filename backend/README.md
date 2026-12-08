# Backend Intakely

Backend berjalan sebagai satu proses PocketBase. Di src, folder pertama menunjukkan tanggung jawab teknis, lalu nama modul menunjukkan bagian bisnis yang dilayani.

| Konteks | Aturan dan peran |
| --- | --- |
| Diary | Mencatat porsi per pengguna, tanggal, dan meal. Porsi dikonversi ke satuan referensi sebelum kalori dihitung. Entri dan bukti permintaan disimpan dalam satu transaksi agar retry aman. |
| Profile | Onboarding menetapkan profil dan target awal. Tanggal efektif menentukan target yang berlaku pada suatu hari. |
| Food Catalog | Menerjemahkan data USDA ke nilai per 100 g dan membandingkan dua makanan berdasarkan kriteria mitra. Data hilang dibedakan dari nol. |
| Reports | Membaca entri Diary dan target historis Profile untuk menghitung ringkasan periode dalam WIB. |

Diary adalah inti pencatatan. Food Catalog memasok referensi nutrisi ke Diary dan menyediakan pencarian serta perbandingan untuk mitra. Reports menggunakan data Diary dan Profile. Autentikasi pengguna disediakan PocketBase.

## Alur demo perbandingan makanan

1. pb_hooks/catalog.pb.js mendaftarkan endpoint dan memeriksa akses mitra.
2. src/application/catalog/ingredients.js memvalidasi kriteria dan mencocokkan dua nama atau dua FDC ID.
3. src/infrastructure/usda/ingredient-client.js memanggil USDA dengan kunci server dan membaca unit nutrisi.
4. src/domain/catalog/compare-nutrients.js menentukan selisih dan pemenang tiap kriteria. Bila makanan berbeda menang pada dua kriteria dengan data lengkap, hasilnya tradeoff.

## Menemukan kode

- pb_hooks/ berisi pintu masuk HTTP dan event record PocketBase.
- src/domain/ berisi perhitungan porsi, target, perbandingan, dan ringkasan yang dapat diuji dengan data biasa.
- src/application/ menjalankan alur pengguna dan menetapkan batas transaksi. Beberapa operasi memakai API transaksi PocketBase langsung.
- src/infrastructure/ berisi akses USDA, pemeriksaan kunci mitra, dan repository PocketBase.
- pb_migrations/ menyimpan riwayat skema. Docker Compose memasang pb_hooks, src, dan pb_migrations di bawah /pb.

Saat memperbarui STB dari layout lama, salin compose.yaml beserta backend/ terbaru sebelum membuat ulang service pocketbase. Verifikasi route yang memuat modul, misalnya Reports dengan akun demo dan Compare dengan kunci mitra.
