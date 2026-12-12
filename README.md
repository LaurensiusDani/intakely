# Intakely

**Tugas 2 TST/PWAM · JensenHuang (K01)**

Intakely adalah aplikasi Android untuk mencatat makanan, kalori, protein, dan air saat bulking, cutting, atau maintenance.

| Akses | Tautan |
| --- | --- |
| Microservice | [URL API](https://jensenhuang.stei.fun/api) · [Health check publik](https://jensenhuang.stei.fun/api/health) |
| Dokumentasi API | [Swagger UI](https://jensenhuang.stei.fun/api/docs) · [OpenAPI 3.1 publik](https://jensenhuang.stei.fun/api/openapi.json) · [OpenAPI di repo](docs/openapi.json) |
| Dokumen proyek | [Dokumentasi backend Tugas 2 (PDF)](README.pdf) · [Catatan backend](backend/README.md) · [Laporan testing](docs/laporan-testing.md) |

## Daftar isi

- [Gambaran proyek](#gambaran-proyek)
- [Arsitektur container dan infrastruktur STB](#arsitektur-container-dan-infrastruktur-stb)
- [Struktur direktori](#struktur-direktori)
- [Prasyarat](#prasyarat)
- [Menjalankan aplikasi secara lokal](#menjalankan-aplikasi-secara-lokal)
- [Deploy ke STB](#deploy-ke-stb)
- [Daftar endpoint API](#daftar-endpoint-api)
- [Contoh request dan respons](#contoh-request-dan-respons)
- [Akses API untuk mitra](#akses-api-untuk-mitra)
- [Panduan demo di Expo Go](#panduan-demo-di-expo-go)
- [Verifikasi](#verifikasi)
- [Lisensi](#lisensi)

## Gambaran proyek

| Bagian | Fitur |
| --- | --- |
| **Diary** | Catat makanan dan air, cari makanan USDA, simpan makanan pribadi di My Foods, dan lihat asupan terhadap target yang berlaku untuk tanggal terpilih. |
| **Reports** | Lihat ringkasan asupan dan tren berat badan per periode. |
| **Profile** | Kelola akun, data tubuh, riwayat berat badan, dan target bertanggal efektif. |
| **Explore** | Gunakan Activity Routes dari FullyFilled untuk estimasi rute dan medan. Nearby Stops menemukan tempat singgah Nusajalur di sekitar pengguna dan mengisi salah satunya sebagai tujuan di Activity Routes. |
| **API mitra** | Cari bahan dan bandingkan nutrisi per 100 g memakai `X-API-Key`. |

## Arsitektur container dan infrastruktur STB

```mermaid
flowchart LR
    User["Intakely · Android"] --> CF["Cloudflare · HTTPS"]
    User --> Maps["OpenFreeMap · data OpenStreetMap"]
    Partner["Aplikasi mitra"] --> CF
    CF --> Tunnel["cloudflared · Docker"]
    Tunnel --> Gateway["Nginx · 127.0.0.1:80"]
    Gateway --> PB["PocketBase · 8090"]
    PB --> DB[("SQLite · pocketbase_data")]
    PB --> USDA["USDA FoodData Central"]
    PB --> FullyFilled["FullyFilled"]
    PB --> Nusajalur["Nusajalur"]
```

| Komponen | Teknologi dan konfigurasi |
| --- | --- |
| Aplikasi | React Native, Expo SDK 58, Expo Router, dan TypeScript |
| PocketBase | Versi 0.40.6, SQLite di volume Compose `pocketbase_data`, batas 0,5 CPU dan 256 MB |
| Gateway | Nginx 1.28 Alpine, bind host `127.0.0.1:80`, batas 0,25 CPU dan 64 MB |
| Tunnel | `cloudflared` di jaringan host Linux melalui profil Compose `tunnel`, batas 0,25 CPU dan 96 MB |
| Host | STB ARM64 dengan Armbian. File deploy ada di USB pada `/mnt/storage/intakely`. |

Cloudflare Tunnel meneruskan trafik HTTPS ke Nginx. Nginx membatasi request dan meneruskan route yang diizinkan ke PocketBase. Instalasi kelas memakai rute lokal STB melalui HTTP port 80 untuk API dan HTTPS port 1122 untuk aaPanel. Konektor Cloudflare juga dapat dijalankan lewat systemd jika deployment masih memakai konfigurasi tersebut.

## Struktur direktori

```text
Intakely/
├── src/
│   ├── app/                     # Layar dan navigasi Expo Router
│   ├── diary/                   # Logika tampilan Diary
│   ├── explore/                 # Activity Routes dan Nearby Stops
│   └── services/ApiService.js   # Request mobile ke backend Intakely
├── backend/
│   ├── pb_hooks/                # Route dan event handler PocketBase
│   ├── pb_migrations/           # Riwayat skema database
│   ├── src/
│   │   ├── domain/              # Aturan porsi, target dan perbandingan nutrisi
│   │   ├── application/         # Alur Diary, Profile, Reports dan Explore
│   │   └── infrastructure/      # Adapter API eksternal dan repository
│   ├── nginx.conf
│   ├── build-stb.sh
│   ├── smoke-diary.mjs
│   └── smoke-explore.mjs
├── docs/                        # OpenAPI dan Swagger UI
├── Design/                      # Desain layar dan aset
├── tests/
├── compose.yaml
├── README.md
└── README.pdf                   # Dokumentasi backend Tugas 2
```

## Prasyarat

- Laptop dengan Node.js **22.13+ pada lini 22** dan npm.
- Ponsel Android dengan Expo Go yang kompatibel dengan **Expo SDK 58**.
- Untuk deploy backend, STB ARM64 dengan Armbian, Docker Compose, SSH, dan USB terpasang di `/mnt/storage`.

## Menjalankan aplikasi secara lokal

Jalankan perintah berikut dari folder proyek.

```sh
npm ci
npm start -- --go
```

Pindai QR di Expo Go. Aplikasi memakai origin `https://jensenhuang.stei.fun` secara default. Untuk server lain, set `EXPO_PUBLIC_API_URL` ke origin tanpa akhiran `/api`.

## Deploy ke STB

### Konfigurasi

Simpan nilai konfigurasi di `/mnt/storage/intakely/.env` dengan mode `600`. `.env` diabaikan Git.

| Variabel | Kegunaan |
| --- | --- |
| `USDA_API_KEY` | Pencarian makanan dan API nutrisi mitra. Ambil key dari [api.data.gov](https://api.data.gov/signup/). |
| `USDA_PARTNER_HOURLY_LIMIT` | Opsional. Jatah panggilan USDA per jam untuk semua mitra, bawaan `500`. Isi `0` untuk menutup lookup mitra. |
| `FULLYFILLED_API_KEY` | Estimasi rute dan medan di Activity Routes. |
| `NUSAJALUR_API_KEY` | Metadata ilustrasi dan tempat singgah di Nearby Stops. |
| `INTAKELY_PARTNER_KEY_HASHES` | Hash SHA-256 key yang diterbitkan Intakely untuk mitra, dipisahkan koma. |
| `TUNNEL_TOKEN` | Konektor Cloudflare saat menggunakan service Compose `tunnel`. |

### Backend dan gateway

Dari laptop, salin `compose.yaml`, direktori `backend/`, `docs/swagger.html`, dan `docs/openapi.json` ke jalur yang sama di `/mnt/storage/intakely`. Lalu jalankan perintah berikut di STB.

```sh
cd /mnt/storage/intakely
mountpoint -q /mnt/storage &&
  sudo docker compose --profile tunnel config --quiet &&
  sh backend/build-stb.sh &&
  sudo docker compose --profile tunnel up -d --no-build --force-recreate pocketbase gateway

sudo docker compose --profile tunnel ps
curl -fsS http://127.0.0.1/api/health
```

Skrip build mengunduh ZIP PocketBase di host, memverifikasi SHA-256, lalu membangun image secara offline. Skrip memakai kembali image dengan versi PocketBase yang sesuai. Jalankan dengan `FORCE_BUILD=1` jika perlu membangun ulang image pada versi yang sama setelah Dockerfile berubah. Modul backend, hook, dan migrasi dibaca dari USB melalui bind mount read-only. Compose memakai kembali volume database saat kontainer dibuat ulang.

### Gateway dan dokumentasi Swagger

Untuk perubahan yang terbatas pada `backend/nginx.conf`, salin file itu dan buat ulang gateway. Untuk deploy Swagger, salin juga `compose.yaml`, `docs/swagger.html`, dan `docs/openapi.json`. Jalankan perintah berikut dari direktori proyek STB.

```sh
sudo docker compose --profile tunnel config --quiet &&
  sudo docker compose --profile tunnel up -d --no-build --no-deps --force-recreate gateway &&
  curl -fsS http://127.0.0.1/api/health &&
  curl -fsS http://127.0.0.1/api/openapi.json >/dev/null
```

Di **Authorize**, isi `PartnerApiKey` untuk endpoint mitra atau `PocketBaseToken` untuk endpoint aplikasi yang memerlukan sesi. [Swagger UI](https://jensenhuang.stei.fun/api/docs)

### Cloudflare Tunnel

Untuk instalasi baru atau migrasi dari systemd, pasang token yang masih berlaku sebagai `TUNNEL_TOKEN`. Jalankan `sudo docker compose --profile tunnel up -d --no-deps tunnel` dan pastikan log menampilkan `Registered tunnel connection`.

Saat migrasi, hentikan layanan lama di systemd sesudah konektor Compose terhubung. Uji `/api/health` dan login aaPanel lewat hostname publik. Jika keduanya berhasil, nonaktifkan autostart unit lama. Jika gagal, aktifkan lagi unit systemd lalu hentikan container tunnel. Restart policy Compose berlaku setelah reboot. Gunakan `--profile tunnel` saat mengelola seluruh stack.


## Daftar endpoint API

Gunakan origin `https://jensenhuang.stei.fun`. Endpoint sesi aplikasi menerima token PocketBase mentah di header `Authorization`. Endpoint mitra menerima key di `X-API-Key`.

| Akses | Metode dan route | Fungsi |
| --- | --- | --- |
| Publik | `GET /api`, `GET /api/health` | Cek layanan |
| Publik | `GET /api/docs`, `GET /api/openapi.json` | Swagger dan kontrak API |
| Publik | `POST /api/collections/users/records`, `POST /api/collections/users/auth-with-password` | Daftar dan login |
| Sesi | `POST /api/collections/users/auth-refresh` | Perbarui sesi |
| Sesi | `GET / POST /api/intakely/onboarding`, `POST /api/intakely/onboarding/estimate` | Status, simpan onboarding, dan estimasi target |
| Sesi | `GET /api/intakely/diary-targets` | Target Diary menurut hari atau bulan |
| Sesi | `GET / POST /api/collections/diary_entries/records`, `GET / PATCH / DELETE /api/collections/diary_entries/records/{id}` | Baca, buat, edit, dan hapus entri makanan |
| Sesi | `GET / POST /api/collections/water_entries/records`, `GET / PATCH / DELETE /api/collections/water_entries/records/{id}` | Kelola entri air |
| Sesi | `POST /api/intakely/diary-log`, `GET /api/intakely/saved-foods` | Catat porsi dan buka My Foods |
| Sesi | `GET /api/intakely/foods?query=chicken%20breast`, `GET /api/intakely/foods/search?q=tempeh` | Pencarian makanan USDA untuk aplikasi |
| Sesi | `GET /api/intakely/profile`, `GET / PATCH /api/intakely/profile/weights` | Profil dan riwayat berat badan |
| Sesi | `PATCH /api/intakely/profile/body`, `/api/intakely/profile/targets`, `/api/intakely/profile/account` | Ubah data tubuh, target, atau akun |
| Sesi | `GET /api/intakely/reports` | Ringkasan asupan untuk periode terpilih |
| Sesi | `POST /api/intakely/explore/activity-routes/estimate`, `POST /api/intakely/explore/activity-routes/terrain` | Estimasi rute dan informasi medan dari FullyFilled |
| Sesi | `GET /api/intakely/explore/local-trails`, `POST /api/intakely/explore/local-trails/nearby` | Katalog trek dan tempat singgah Nusajalur |
| Mitra | `GET /api/v1/ingredients`, `GET /api/v1/ingredients/compare` | Cari dan bandingkan nutrisi bahan |

Untuk skema input, output, dan error, gunakan [OpenAPI](docs/openapi.json). Input endpoint Explore dijelaskan juga di [panduan backend](backend/README.md#activity-routes).

## Contoh request dan respons

### Health check

```sh
curl -fsS https://jensenhuang.stei.fun/api/health
```

```json
{"message":"API is healthy.","code":200,"data":{}}
```

### Cari dan bandingkan bahan

Di Bash, isi prompt dengan key Intakely yang diterbitkan untuk timmu.

```bash
read -r -s -p 'Partner key Intakely: ' partner_key
printf '\n'

curl -fsS -H "X-API-Key: $partner_key" \
  'https://jensenhuang.stei.fun/api/v1/ingredients?q=tempeh'

curl -fsS -G -H "X-API-Key: $partner_key" \
  --data-urlencode 'first=chicken breast' \
  --data-urlencode 'second=tempeh' \
  --data-urlencode 'criteria=proteinG:higher,caloriesKcal:lower' \
  'https://jensenhuang.stei.fun/api/v1/ingredients/compare'

unset partner_key
```

Lookup mengembalikan hingga 15 pilihan dari USDA FoodData Central (Foundation, SR Legacy, dan Survey) dengan `fdcId` dan nutrisi per 100 g, seperti contoh berikut. Jika `USDA_API_KEY` kosong atau USDA tidak dapat dihubungi, lookup, compare, dan pencarian makanan di Diary menjawab `503`, sehingga mitra tidak menerima data yang bukan dari USDA.

```json
{
  "source": "usda",
  "items": [
    {
      "id": "174272",
      "fdcId": 174272,
      "name": "Tempeh",
      "per100g": {"caloriesKcal": 192, "proteinG": 20.3, "fatG": 10.8, "carbsG": 7.64}
    }
  ]
}
```

Compare menerima dua nama atau dua FDC ID dan memakai USDA. Nama dicocokkan dengan maksimal 15 hasil pencarian. Respons mencantumkan nama dan ID yang dipilih, dan HTTP `404` menyebut input yang gagal dicocokkan. `criteria` opsional dan menerima hingga empat nutrien dengan arah `higher` atau `lower`. Jika kriteria dikirim, `outcome` dapat berupa `winner`, `tie`, `tradeoff`, atau `insufficient_data`. `differencePer100g` menghitung pilihan kedua dikurangi pertama, dengan `null` jika salah satu nilai hilang. [USDA FoodData Central](https://fdc.nal.usda.gov/)

## Akses API untuk mitra

Minta key ke tim JensenHuang melalui kanal privat. Kirim key dari backend aplikasi mitra lewat header `X-API-Key`. Gateway membatasi akses mitra hingga 10 request/detik per key dan 20 request/detik secara total, dengan toleransi lonjakan sesuai konfigurasi Nginx.

Mitra dan pencarian makanan di aplikasi memakai key USDA yang sama, yang secara bawaan dibatasi sekitar 1.000 request per jam. Supaya trafik mitra tidak menghabiskan kuota aplikasi, semua mitra berbagi jatah 500 panggilan USDA per jam (`USDA_PARTNER_HOURLY_LIMIT`). Lookup memakai satu panggilan, compare dengan dua nama memakai dua, dan compare dengan dua FDC ID memakai satu. Input yang ditolak dengan `400` tidak mengurangi jatah. Jika jatah habis, endpoint mitra menjawab `429` dengan sisa menit sampai jam berikutnya, sementara pencarian di aplikasi tetap berjalan. Hitungan disimpan di memori PocketBase dan mulai dari nol setelah restart.

Untuk menerbitkan akses, buat satu key acak per tim di STB.

```sh
partner_key=$(openssl rand -hex 32)
printf '%s' "$partner_key" | sha256sum | cut -d ' ' -f1
```

Simpan hanya hasil hash di `INTAKELY_PARTNER_KEY_HASHES` pada `.env`, dengan pemisah koma jika ada beberapa tim. Bagikan nilai asli `partner_key` ke penerima melalui kanal privat. Jika daftar hash kosong, lookup menolak semua key. Untuk mencabut akses, hapus hash tim yang bersangkutan. Setiap perubahan key atau konfigurasi USDA perlu diikuti pembuatan ulang PocketBase dan gateway dari direktori Compose.

## Kesepakatan integrasi dengan kelompok lain

Intakely memakai API dua kelompok lain. Backend memanggil keduanya dari server dengan `X-API-Key` dari `.env`, jadi key tidak ada di aplikasi.

| | FullyFilled | Nusajalur |
| --- | --- | --- |
| Base URL | `https://inggrisbng2.stei.site/api/walk-plans/` | `https://matchabaobei.stei.fun/api/v1/public/` |
| Endpoint | `POST estimate`, `POST terrain` | `GET measured-trails`, `GET destinations-nearby` |
| Data dikirim | `origin`, `destination` (`{lat, lng}`), `weightKg` (hanya `estimate`) | `min_kcal`, `max_kcal`; atau `lat`, `lon`, `radius_m` |
| Data dipakai | Jarak, durasi, pace, kalori walk/jog/run, garis rute GeoJSON, level medan | Katalog trek terukur dan tempat singgah terdekat |
| Fitur di aplikasi | Explore → Activity Routes | Explore → Nearby Stops |
| Timeout | 14 detik | 8 detik |
| Batas pemanggilan | 10 request/detik per IP, lonjakan 20 | 60 request/menit per IP |
| Kontak | Kontak kelompok inggrisbng2 di API Registry kelas | Tidak ada kanal khusus yang disepakati |

Jika layanan mitra mati, aplikasi tetap berjalan. Backend menjawab `503` dengan pesan yang jelas, `429` diteruskan sebagai "Service busy", dan katalog Nusajalur tanpa filter disajikan dari cache hingga 24 jam dengan tanda `stale: true`. Bukti pemanggilan dicatat oleh `backend/smoke-explore.mjs`.

## Akun demo

| Email | Kata sandi |
| --- | --- |
| `intakely-demo-cut@example.com` | `passdemo123` |

Akun ini memakai data fiktif dan sudah menyelesaikan onboarding.

## Panduan demo di Expo Go

1. Pilih **Create account**, gunakan email dan kata sandi fiktif, lalu selesaikan onboarding. Akun yang sama bisa dipakai lagi saat login. Jika penilai membutuhkan akun siap pakai, bagikan kredensial melalui kanal pengumpulan yang privat.
2. Di **Diary**, pilih satu waktu makan, cari makanan, atur porsi, lalu simpan.
3. Buka **Profile** untuk mengatur target atau mencatat berat. Gunakan **Reports** untuk melihat ringkasannya.
4. Di **Explore → Nearby Stops**, tekan **Use my location** dan pilih radius 1, 3, atau 5 km. Jarak di daftar diukur dari posisi pengguna secara garis lurus. Pilih **Estimate route** untuk mengisi stop itu sebagai tujuan di Activity Routes.

Activity Routes menampilkan peta dengan **MapLibre GL JS** di WebView. **OpenFreeMap** menyediakan peta dasar dari data **OpenStreetMap**. Intakely menggambar pin dan garis rute dari koordinat yang dikembalikan FullyFilled. [OpenFreeMap](https://openfreemap.org/) · [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/)

Peta memakai layanan publik OpenFreeMap dan memerlukan koneksi internet. Expo Go dan APK Android dapat memakai peta ini tanpa API key atau akun billing Google Cloud. Setelah build APK, uji pemilihan titik, pin, dan tampilan garis rute di HP. [WebView di Expo](https://docs.expo.dev/versions/v58.0.0/sdk/webview/)

## Verifikasi

### Pemeriksaan proyek dan layanan

GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) menjalankan unit test Jest, typecheck, lint, parsing OpenAPI, serta validasi `compose.yaml` dan `nginx.conf` pada setiap pull request dan push ke `main`. Perintah yang sama dapat dijalankan secara lokal.

```sh
npm run lint
npm run typecheck
npm test
curl -fsS https://jensenhuang.stei.fun/api
curl -fsS https://jensenhuang.stei.fun/api/health
```

### Smoke test Diary

Untuk pengujian integrasi pada deployment yang diizinkan, jalankan perintah berikut.

```sh
node backend/smoke-diary.mjs https://jensenhuang.stei.fun
```

Smoke test membuat dua akun fiktif, memeriksa isolasi data, serta alur onboarding, porsi makanan, dan air. Akun fiktif tetap ada. Skrip menghapus entri makanan dan air yang dibuat untuk pengujian.

### Smoke test Explore

Smoke test ini memeriksa integrasi dengan API kelompok lain dari URL publik: Nusajalur untuk katalog trek dan tempat singgah, serta FullyFilled untuk estimasi rute dan medan.

```sh
node backend/smoke-explore.mjs https://jensenhuang.stei.fun | tee smoke-explore.log
```

Skrip memastikan request tanpa sesi ditolak (401), method yang salah ditolak gateway (403), dan input tidak valid ditolak sebelum memanggil API mitra (400). Setelah itu skrip mencari tempat singgah dalam radius 5 km dari ITB Bandung, lalu meminta estimasi rute dan medan ke salah satu tempat singgah, atau ke titik contoh FullyFilled sekitar 2,3 km dari ITB jika tidak ada. Ubah titik dengan `SMOKE_ORIGIN` dan `SMOKE_DESTINATION` dalam format `LAT,LNG`. Setiap request dicatat dengan waktu, status, dan durasi sebagai bukti pemanggilan. Jika layanan mitra tidak tersedia, skrip berhenti dengan pesan yang menyebut layanan tersebut.

Isi `INTAKELY_EMAIL` dan `INTAKELY_PASSWORD` untuk memakai akun uji yang sudah ada. Tanpa variabel tersebut, skrip membuat satu akun fiktif yang tetap ada setelah pengujian.

## Lisensi

Lihat [LICENSE](LICENSE) untuk ketentuan lisensi MIT di repositori.
