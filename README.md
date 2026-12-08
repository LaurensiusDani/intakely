# Intakely

Intakely adalah aplikasi Android untuk mencatat makanan, kalori, protein, dan air saat bulking, cutting, atau maintenance. Proyek Tugas 2 TST/PWAM kelompok **JensenHuang (K01)**.

- [URL microservice](https://jensenhuang.stei.fun/api)
- [Swagger UI](https://jensenhuang.stei.fun/api/docs)
- [Uji kesehatan API publik](https://jensenhuang.stei.fun/api/health)
- [Dokumentasi backend Tugas 2 (PDF)](README.pdf)
- [Kontrak API (OpenAPI 3.1)](docs/openapi.json)

## Jalankan aplikasi

Gunakan Node.js 22.13+ pada lini Node.js 22 dan Expo Go Android yang kompatibel dengan Expo SDK 58.

```sh
npm ci
npm start -- --go
```

Pindai QR di Expo Go. Untuk demo, pilih **Create account**, gunakan email dan kata sandi fiktif, lalu selesaikan onboarding dan buka Diary. Kamu juga bisa login kembali dengan akun yang sama. Jika penilai membutuhkan akun siap pakai, bagikan kredensial melalui kanal pengumpulan yang privat.

Aplikasi memakai origin `https://jensenhuang.stei.fun` secara default. Untuk server lain, set `EXPO_PUBLIC_API_URL` ke origin tanpa akhiran `/api`. Semua request mobile berada di `src/services/ApiService.js`.

## Backend di STB

Cloudflare Tunnel meneruskan trafik API HTTPS ke Nginx pada `127.0.0.1:80`. Nginx meneruskan route yang diizinkan ke PocketBase 0.40.6, yang menyimpan data di SQLite melalui volume Compose `pocketbase_data`. Gateway dan PocketBase berjalan sebagai kontainer. Konektor dapat dijalankan lewat systemd atau service Compose `tunnel` pada jaringan host Linux. Kedua rute kelas memakai localhost pada STB (HTTP port 80 dan HTTPS port 1122).

Pencarian makanan memanggil USDA FoodData Central dengan API key dari [api.data.gov](https://api.data.gov/signup/). Simpan key di `/mnt/storage/intakely/.env` sebagai `USDA_API_KEY=...`; file ini tidak masuk git. Tanpa key, endpoint pencarian menjawab 503 dan fitur lain tetap berjalan.

Dari laptop, salin `compose.yaml` dan direktori `backend/` serta file `docs/swagger.html` dan `docs/openapi.json` ke `/mnt/storage/intakely` di STB ARM64. Lalu jalankan di STB:

```sh
cd /mnt/storage/intakely
sudo docker compose config --quiet &&
  sh backend/build-stb.sh &&
  sudo docker compose up -d --no-build --force-recreate
sudo docker compose ps
curl -fsS http://127.0.0.1/api/health
```

Skrip build mengunduh ZIP PocketBase di host, memverifikasi SHA-256, lalu membangun image secara offline. Skrip memakai kembali image dengan versi PocketBase yang sesuai. Hook dan migrasi dibaca dari USB melalui bind mount read-only. Setelah memperbarui kode backend, buat ulang PocketBase dan gateway dengan perintah di atas. Untuk membangun ulang setelah perubahan Dockerfile pada versi yang sama, jalankan skrip dengan FORCE_BUILD=1. Volume data tetap dipakai ketika kontainer dibuat ulang.

Jika yang berubah hanya `backend/nginx.conf`, salin file itu ke STB dan jalankan `sudo docker compose up -d --no-build --no-deps --force-recreate gateway` dari direktori proyek.

### Deploy dokumentasi Swagger

Salin `compose.yaml`, `backend/nginx.conf`, `docs/swagger.html`, dan `docs/openapi.json` ke jalur yang sama di direktori proyek STB. Untuk perubahan dokumentasi ini, cukup buat ulang gateway:

```sh
cd /mnt/storage/intakely
sudo docker compose config --quiet
sudo docker compose up -d --no-build --no-deps --force-recreate gateway
curl -fsS http://127.0.0.1/api/health
curl -fsS http://127.0.0.1/api/openapi.json >/dev/null
```

Buka [Swagger UI](https://jensenhuang.stei.fun/api/docs). Di **Authorize**, isi `PartnerApiKey` untuk endpoint Mitra atau `PocketBaseToken` untuk endpoint aplikasi yang memerlukan sesi.

### Memindahkan tunnel ke Compose

Di STB, simpan token tunnel yang masih berlaku sebagai TUNNEL_TOKEN dalam .env (mode 600). Jalankan sudo docker compose --profile tunnel up -d --no-deps tunnel. Pastikan log tunnel menampilkan Registered tunnel connection sebelum menghentikan layanan cloudflared pada systemd. Setelah systemd dihentikan, uji /api/health dan login aaPanel lewat hostname publik. Jika keduanya berhasil, nonaktifkan autostart unit lama. Jika gagal, aktifkan kembali systemd dan hentikan container tunnel. Restart policy pada container berlaku setelah reboot. Gunakan --profile tunnel saat mengelola seluruh stack.

## Akses lookup bahan untuk mitra

Gunakan `GET /api/v1/ingredients?q=tempeh` dengan header `X-API-Key`. Set USDA_API_KEY di .env STB dan buat ulang PocketBase dan gateway. Dengan key terpasang, lookup mengembalikan hingga 15 pilihan dari USDA FoodData Central (Foundation, SR Legacy, Survey), dengan fdcId dan nutrisi per 100 g. Tanpa key, lookup mitra lama masih menyediakan fixture Tempeh berlabel sample. Kegagalan USDA saat mode live menghasilkan error.

Diary memakai GET /api/intakely/foods?query=chicken%20breast dengan token pengguna PocketBase. Untuk membandingkan dua pilihan, mitra memanggil GET /api/v1/ingredients/compare?first=chicken%20breast&second=tempeh&criteria=proteinG:higher,caloriesKcal:lower dengan X-API-Key. Nama dicocokkan dengan maksimal 15 hasil USDA. Respons memuat nama dan ID yang terpilih. Jika tidak cocok, HTTP 404 menyebut input yang gagal. criteria opsional memilih hingga empat nutrien dengan arah higher/lower. outcome dapat berupa winner, tie, tradeoff, atau insufficient_data. Dua FDC ID tetap diterima. differencePer100g menghitung pilihan kedua dikurangi pertama, dengan null jika salah satu nilai hilang. Sumber data: U.S. Department of Agriculture, Agricultural Research Service, FoodData Central (https://fdc.nal.usda.gov/). Lihat [kontrak API](docs/openapi.json) untuk format lengkap.

Di STB, buat satu kunci acak per tim. Simpan kunci mentah untuk dibagikan lewat kanal privat. Simpan hanya hash yang dihasilkan dalam `INTAKELY_PARTNER_KEY_HASHES` di `.env` pada direktori Compose.

```sh
partner_key=$(openssl rand -hex 32)
printf '%s' "$partner_key" | sha256sum | cut -d ' ' -f1
```

Pisahkan hash tiap tim dengan koma. Tanpa hash yang dikonfigurasi, lookup menolak semua kunci. Untuk mencabut akses satu tim, hapus hash tim itu dan buat ulang kontainer dengan konfigurasi Compose yang baru.

```sh
curl -fsS -H "X-API-Key: $partner_key" \
  'https://jensenhuang.stei.fun/api/v1/ingredients?q=tempeh'
```

## Verifikasi

```sh
npm run lint
npm run typecheck
npm test
curl -fsS https://jensenhuang.stei.fun/api
curl -fsS https://jensenhuang.stei.fun/api/health
```

Untuk pengujian integrasi pada deployment yang diizinkan, jalankan:

```sh
node backend/smoke-diary.mjs https://jensenhuang.stei.fun
```

Smoke test membuat dua akun fiktif, memeriksa isolasi data serta alur onboarding, porsi makanan, dan air. Akun fiktif tetap ada, sedangkan entri makanan dan air yang dibuat untuk pengujian dihapus oleh skrip.
