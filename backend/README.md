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

## Activity Routes

Set FULLYFILLED_API_KEY in the private STB .env before recreating PocketBase and the gateway with the updated Compose file. Both POST routes under /api/intakely/explore/activity-routes require a PocketBase user session. The estimate route sends origin, destination and weightKg to FullyFilled. The terrain route sends only the two coordinates. Send each point as {lat, lng}.

Verify an estimate with a demo account, then test point selection, the route preview, and the map handoff in Expo Go and the Android APK. The mobile app renders the OpenStreetMap basemap from OpenFreeMap and draws the GeoJSON route from FullyFilled. The basemap requires no API key.

## Nearby Stops

Set NUSAJALUR_API_KEY in the private STB .env and recreate PocketBase and the gateway with the updated Compose file. Both Intakely routes require a PocketBase user session.

- GET /api/intakely/explore/local-trails accepts optional min_kcal and max_kcal and returns measured trail summaries.
- POST /api/intakely/explore/local-trails/nearby accepts lat, lng and optional radiusM (1000 by default, at most 5000). The backend translates lng to Nusajalur's lon. Distances are straight-line. The mobile app displays the stops within the chosen radius and passes the selected stop's coordinates to Activity Routes.

The unfiltered trail catalog, which the app loads each time Nearby Stops opens, is kept in PocketBase's in-memory store for 10 minutes. If Nusajalur fails, the backend serves the last copy up to 24 hours old and adds `stale: true`. Filtered catalogs and nearby searches always call Nusajalur, because they depend on user input. The cache resets when PocketBase restarts.

Verify location access and nearby results on the STB and in Expo Go. The catalog supplies optional metadata for card illustrations. Use the nearby estimate button to verify the stop's name and coordinates are carried into the Activity Routes form.

## Partner API failures

When a call to FullyFilled or Nusajalur fails, PocketBase logs a warning named "Partner API call failed" with the service, the endpoint, and the upstream HTTP status and error code, or the reason (timeout, network, or a missing key). View it in the PocketBase dashboard under Logs, or with `docker compose logs pocketbase`. Entries never include API keys, coordinates, or weights.
