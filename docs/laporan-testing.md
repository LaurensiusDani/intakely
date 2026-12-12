# Laporan Testing Aplikasi Intakely

**Tugas Besar TST × PWAM · JensenHuang (K01)**

## 1. Ringkasan

| Jenis uji | Alat | Hasil |
| --- | --- | --- |
| Unit test dan uji komponen | Jest 30 + `jest-expo`, React Native Testing Library 14 | 81 lulus, 0 gagal (16 suite) |
| Uji integrasi API mitra (otomatis) | Jest dengan respons FullyFilled, Nusajalur, dan USDA yang ditiru | Termasuk dalam 81 test di atas |
| Uji integrasi API (URL publik) | `backend/smoke-explore.mjs`, `backend/smoke-diary.mjs` | Lihat bagian 4 |
| Uji fungsional | Manual di Android (Expo Go dan APK release) | Lihat bagian 3 |
| Pemeriksaan statis | ESLint (`expo lint`), TypeScript (`tsc --noEmit`) | Lulus |

Semua pemeriksaan otomatis berjalan di GitHub Actions pada setiap pull request dan push ke `main`. Cara menjalankannya secara lokal:

```sh
npm ci
npm test          # Jest
npm run lint
npm run typecheck
```

## 2. Unit test (Jest)

Konfigurasi Jest ada di `package.json` (`preset: "jest-expo"`). Test untuk backend PocketBase dan `ApiService` berjalan di lingkungan Node (`@jest-environment node`). Hook PocketBase dimuat di sandbox `node:vm` dengan `$http`, `$os`, dan `$app` tiruan, sehingga test tidak memanggil server sungguhan.

### 2.1 Layar login (`tests/login-screen.test.js`)

| No | Skenario | Hasil |
| --- | --- | --- |
| U1 | Sign in dengan form kosong menampilkan pesan dan tidak memanggil API | Lulus |
| U2 | Sign in memangkas spasi email dan menyimpan sesi yang dikembalikan | Lulus |
| U3 | Sign in yang gagal menampilkan pesan dari server | Lulus |
| U4 | Create account menolak nama kosong dan kata sandi < 8 karakter | Lulus |
| U5 | Create account mendaftarkan pengguna, lalu langsung sign in | Lulus |

### 2.2 Logika Diary dan Reports

| No | File | Skenario | Hasil |
| --- | --- | --- | --- |
| U6 | `diary-calendar` | Hari berganti pada tengah malam WIB | Lulus |
| U7 | `diary-calendar` | Pemilihan bulan bisa lompat tahun dan menolak bulan mendatang | Lulus |
| U8 | `diary-calendar` | Navigasi bulan melewati batas tahun | Lulus |
| U9 | `diary-calendar` | Grid bulan dimulai Senin dan memuat 29 Februari | Lulus |
| U10 | `diary-nutrition` | ID retry dari klien sesuai format record PocketBase | Lulus |
| U11 | `diary-nutrition` | Entri lama dan baru menghitung kalori referensi dengan benar | Lulus |
| U12 | `diary-nutrition` | Input porsi menerima koma desimal dan menolak nol atau notasi tidak valid | Lulus |
| U13 | `diary-nutrition` | Entri lama tanpa makro tetap bisa diskalakan | Lulus |
| U14 | `diary-nutrition` | Ubah porsi memakai nutrisi referensi | Lulus |
| U15 | `diary-nutrition` | Sisa protein hanya dihitung dari data lengkap dan tidak negatif | Lulus |
| U16 | `diary-nutrition` | Takaran bernama dikonversi ke nutrisi per 100 g | Lulus |
| U17 | `diary-nutrition` | Satuan entri dikonversi antara takaran dan gram | Lulus |
| U18 | `reports` | Periode laporan berganti tengah malam WIB, minggu mulai Senin | Lulus |
| U19 | `reports` | Laporan menyimpan makro nol, mengecualikan hari tidak lengkap, membandingkan target bertanggal | Lulus |

### 2.3 Integrasi API (respons ditiru)

| No | File | Skenario | Hasil |
| --- | --- | --- | --- |
| I1 | `foods` | Makanan survei USDA memakai takaran bernama pertama | Lulus |
| I2 | `foods` | Makanan bermerek memakai takaran label, makro kosong tetap `null` | Lulus |
| I3 | `foods` | Minuman bermerek dihitung per 100 ml | Lulus |
| I4 | `foods` | Makanan tanpa kkal dibuang, energi Atwater jadi cadangan | Lulus |
| I5 | `foods` | Query pencarian USDA di-encode dengan benar | Lulus |
| I6 | `usda` | Pencarian membersihkan input dan menjaga nilai nol | Lulus |
| I7 | `usda` | Perbandingan menjaga urutan dan nilai yang tidak diketahui | Lulus |
| I8 | `usda` | Compare mencocokkan nama dan menerapkan kriteria nutrisi | Lulus |
| I9 | `usda` | Jatah USDA per jam untuk mitra tidak mengganggu pencarian aplikasi | Lulus |
| I10 | `ingredients` | Endpoint mitra mengembalikan nutrisi USDA dan daftar kosong | Lulus |
| I11 | `ingredients` | Tanpa key USDA, endpoint mitra menjawab 503 | Lulus |
| I12 | `ingredients` | Hanya key mitra terdaftar yang diterima, bisa dicabut satu per satu | Lulus |
| I13 | `ingredients` | Hash key cocok tanpa memedulikan huruf besar/kecil | Lulus |
| I14 | `ingredients` | Lookup mitra mengurangi jatah USDA mitra | Lulus |
| I15 | `activity-routes` | FullyFilled hanya menerima field kontrak dan key server | Lulus |
| I16 | `activity-routes` | Koordinat atau berat tidak valid berhenti sebelum memanggil FullyFilled | Lulus |
| I17–I21 | `activity-routes` | Respons FullyFilled 422, 429, data rusak, 401, 502 dipetakan ke 422/429/503 | Lulus |
| I22 | `activity-routes` | Timeout FullyFilled menjadi 503 | Lulus |
| I23 | `activity-routes` | Kegagalan dicatat tanpa key atau koordinat | Lulus |
| I24 | `local-trails` | Katalog meneruskan filter kalori dan memetakan field | Lulus |
| I25 | `local-trails` | Nearby mengubah `lng` ke `lon` Nusajalur dan sebaliknya | Lulus |
| I26 | `local-trails` | Input tidak valid berhenti sebelum memanggil Nusajalur | Lulus |
| I27–I30 | `local-trails` | Key kosong, 429, 401, data rusak dipetakan ke 503/429 | Lulus |
| I31 | `local-trails` | Katalog kosong adalah jawaban valid | Lulus |
| I32 | `local-trails` | Katalog di-cache 10 menit dan disajikan `stale` hingga 24 jam saat Nusajalur gagal | Lulus |
| I33 | `local-trails` | Katalog terfilter dan pencarian nearby selalu memanggil Nusajalur | Lulus |
| I34 | `local-trails` | Kegagalan dicatat tanpa key atau lokasi pengguna | Lulus |
| I35 | `explore-request` | Aplikasi menolak respons sukses yang terputus atau tidak lengkap | Lulus |
| I36 | `explore-request` | Aplikasi membedakan koneksi terputus dan timeout | Lulus |
| I37–I39 | `explore-request` | HTTP 422, 429, 503 dari server ditampilkan dengan pesan yang sesuai | Lulus |
| I40 | `explore-request` | Daftar trek kosong dikembalikan apa adanya | Lulus |

### 2.4 Uji layar (respons API ditiru)

Layar dirender dengan React Native Testing Library. `ApiService` diganti tiruan, sehingga test memeriksa perilaku layar tanpa server sungguhan dan tanpa HP.

| No | File | Skenario | Hasil |
| --- | --- | --- | --- |
| K1 | `session` | Sesi tersimpan dipulihkan saat aplikasi dibuka dan token diperbarui | Lulus |
| K2 | `session` | Sesi tersimpan tetap dipakai saat pembaruan token gagal karena offline | Lulus |
| K3 | `session` | Tanpa sesi tersimpan, aplikasi mulai dalam keadaan logout | Lulus |
| K4 | `session` | Membuka ulang aplikasi dengan sesi tersimpan melewati layar login ke Diary | Lulus |
| K5 | `tab-screens` | Tab bar berisi Diary, Reports, Explore, dan Profile | Lulus |
| K6–K9 | `tab-screens` | Layar Diary, Reports, Explore, dan Profile tampil | Lulus |
| K10 | `food-search` | Pencarian menampilkan makanan dari hasil USDA | Lulus |
| K11 | `food-search` | Pencarian tanpa hasil menampilkan pesan | Lulus |
| K12 | `food-search` | Makanan terpilih dicatat dengan porsi yang diubah, lalu layar ditutup | Lulus |
| K13 | `food-search` | Porsi nol tidak bisa disimpan | Lulus |
| K14 | `diary-entry` | Ubah porsi memperbarui kalori dan menyimpan porsi baru | Lulus |
| K15 | `diary-entry` | Hapus entri meminta konfirmasi, menghapus, lalu menutup layar | Lulus |
| K16 | `diary-entry` | Simpan yang gagal menampilkan pesan dan layar tetap terbuka | Lulus |
| K17 | `water-tracker` | Tambah air menyimpan entri dan menaikkan total hari itu | Lulus |
| K18 | `water-tracker` | Edit entri air memperbarui total | Lulus |
| K19 | `water-tracker` | Jumlah air tidak valid ditolak tanpa memanggil API | Lulus |
| K20 | `profile-screen` | Ubah target kalori menyimpan target dan memuat ulang profil | Lulus |
| K21 | `profile-screen` | Catat berat menyimpan berat dan memperbarui riwayat | Lulus |
| K22 | `profile-screen` | Berat tidak valid ditolak tanpa memanggil API | Lulus |

## 3. Uji fungsional (manual)

Dijalankan di HP Android dengan APK release. Kode TC merujuk ke Tabel 6.1.1 pada laporan akhir.

| No | Fitur | Langkah | Hasil yang diharapkan | Hasil |
| --- | --- | --- | --- | --- |
| F1 | Daftar akun | Create account → isi nama, email, sandi ≥ 8 karakter | Masuk ke onboarding | Lulus otomatis (Jest U5); belum diuji manual |
| F2 | Validasi daftar | Sandi 5 karakter | Pesan error, tidak terkirim | Lulus otomatis (Jest U4); belum diuji manual |
| F3 | Login | Email dan sandi akun demo | Masuk ke tab Diary | Lulus (TC-06) |
| F4 | Login gagal | Sandi salah | Pesan error dari server | Lulus otomatis dengan API tiruan (Jest U3); belum diuji manual |
| F5 | Sesi tersimpan | Tutup lalu buka aplikasi | Tetap login | Lulus otomatis (Jest K1–K4); restart aplikasi di HP belum diuji |
| F6 | Onboarding | Pilih tujuan, isi data tubuh, simpan target | Masuk ke tab Diary | Lulus (TC-11) |
| F7 | Navigasi tab | Pindah Diary, Reports, Explore, Profile | Semua layar tampil | Lulus otomatis (Jest K5–K9); belum diuji manual |
| F8 | Cari makanan | Diary → pilih waktu makan → cari "tempeh" | Hasil USDA tampil | Lulus otomatis dengan API tiruan (Jest K10–K11); belum diuji manual |
| F9 | Catat makanan | Pilih makanan, ubah porsi, simpan | Entri muncul, kalori bertambah | Lulus (TC-06); juga otomatis (Jest K12) |
| F10 | Validasi porsi | Porsi 0 atau kosong | Tidak bisa disimpan | Lulus otomatis (Jest U12, K13); belum diuji manual |
| F11 | Edit/hapus entri | Buka entri → ubah porsi atau hapus | Total diperbarui | Lulus otomatis dengan API tiruan (Jest K14–K16); belum diuji manual |
| F12 | Catat air | Tambah air di Diary | Total air bertambah | Lulus otomatis dengan API tiruan (Jest K17–K19); belum diuji manual |
| F13 | Reports | Pilih periode minggu ini | Ringkasan dan grafik tampil | Lulus (TC-07) |
| F14 | Profile | Ubah target dan catat berat | Tersimpan, grafik berat diperbarui | Lulus otomatis dengan API tiruan (Jest K20–K22); belum diuji manual |
| F15 | Nearby Stops (Nusajalur) | Explore → Nearby Stops → Use my location, radius 3 km | Daftar tempat singgah tampil | Lulus (TC-12) |
| F16 | Activity Routes (FullyFilled) | Pilih stop → Estimate route | Peta, jarak, durasi, kalori walk/jog/run tampil | Lulus (TC-04: 711 m, medan moderate) |
| F17 | Data kosong | Radius 1 km di lokasi tanpa stop | Pesan "tidak ada" yang jelas | Lulus (TC-10) |
| F18 | Izin lokasi ditolak | Tolak izin lokasi | Pesan dan cara mengaktifkan, tidak crash | Lulus (TC-08) |
| F19 | Tanpa internet | Mode pesawat → buka Explore | Pesan "No connection", tidak crash | Belum diuji di APK; hanya simulasi Jest (I36) |
| F20 | API mitra mati | Uji saat API mitra tidak tersedia | Pesan layanan tidak tersedia, fitur lain tetap jalan | Lulus (TC-09): pesan dan tombol ulang tampil, fitur lain tetap berjalan |

## 4. Uji integrasi dengan URL publik

Skrip smoke test memanggil deployment sungguhan dan mencatat waktu, status, dan durasi tiap request sebagai bukti pemanggilan.

```sh
node backend/smoke-diary.mjs https://jensenhuang.stei.fun
node backend/smoke-explore.mjs https://jensenhuang.stei.fun | tee smoke-explore.log
```

Log `smoke-explore.mjs` terhadap https://jensenhuang.stei.fun pada 9 Desember 2026 (waktu UTC), sebagai bukti pemanggilan API FullyFilled dan Nusajalur:

```text
2026-12-09T12:43:57.500Z POST /api/intakely/explore/activity-routes/estimate -> 401 (911 ms)
2026-12-09T12:43:57.999Z GET /api/intakely/explore/local-trails -> 401 (496 ms)
2026-12-09T12:43:58.151Z GET /api/intakely/explore/activity-routes/estimate -> 403 (151 ms)
2026-12-09T12:44:00.035Z POST /api/collections/users/records -> 200 (1881 ms)
2026-12-09T12:44:01.674Z POST /api/collections/users/auth-with-password -> 200 (1639 ms)
2026-12-09T12:44:01.862Z POST /api/intakely/explore/activity-routes/estimate -> 400 (188 ms)
2026-12-09T12:44:02.062Z POST /api/intakely/explore/activity-routes/estimate -> 400 (200 ms)
2026-12-09T12:44:02.756Z POST /api/intakely/explore/activity-routes/terrain -> 400 (694 ms)
2026-12-09T12:44:03.037Z GET /api/intakely/explore/local-trails?min_kcal=300&max_kcal=100 -> 400 (281 ms)
2026-12-09T12:44:03.206Z GET /api/intakely/explore/local-trails?min_kcal=abc -> 400 (168 ms)
2026-12-09T12:44:03.352Z POST /api/intakely/explore/local-trails/nearby -> 400 (146 ms)
2026-12-09T12:44:03.877Z GET /api/intakely/explore/local-trails -> 200 (524 ms)
2026-12-09T12:44:03.877Z Nusajalur returned 22 trail(s) in Bandung.
2026-12-09T12:44:06.065Z POST /api/intakely/explore/local-trails/nearby -> 200 (2188 ms)
2026-12-09T12:44:06.065Z Nusajalur returned 67 stop(s) within 5 km.
2026-12-09T12:44:06.065Z Estimating a route to stop "Kebun Binatang Bandung".
2026-12-09T12:44:08.184Z POST /api/intakely/explore/activity-routes/estimate -> 200 (2119 ms)
2026-12-09T12:44:08.186Z FullyFilled route is 711 m; walking burns about 35 kcal.
2026-12-09T12:44:10.090Z POST /api/intakely/explore/activity-routes/terrain -> 200 (1904 ms)
2026-12-09T12:44:10.090Z FullyFilled terrain is moderate.
Explore auth, validation, Nusajalur trails and stops, and FullyFilled route and terrain passed.
```

## 5. Debugging

Kegagalan pemanggilan FullyFilled dan Nusajalur dicatat PocketBase sebagai peringatan "Partner API call failed" dengan nama layanan, endpoint, status HTTP, dan alasan (timeout, network, atau key kosong), tanpa key atau koordinat pengguna. Log dibaca di dashboard PocketBase atau dengan `docker compose logs pocketbase`.
