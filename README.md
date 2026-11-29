# AuraPlay (prototipe)

Proyek open-source pemutar musik Windows berbasis Tauri 2 dan JavaScript. Ini **kode sumber prototipe**, bukan installer yang telah diuji. Build frontend berhasil di lingkungan pengembangan; build Windows dan fitur desktop belum diuji.

## Fitur yang disiapkan

- File audio lokal, antrean, shuffle, repeat, favorit, dan riwayat.
- Pencarian dan pemutaran YouTube menggunakan yt-dlp, tanpa iklan yang ditampilkan oleh aplikasi. Ketersediaan, pemutaran, dan akses dapat berubah atau gagal; perhatikan hak cipta dan ketentuan layanan sumber.
- Jendela Dynamic Island selalu di atas; sinkronisasi kontrol antarkaca belum diuji di Windows.
- Pencarian lirik dari LRCLIB. **Tidak semua lagu mempunyai lirik**; lirik yang tersedia pun tidak selalu tersinkron dan mungkin tidak cocok.
- Tema gelap/terang dan pilihan warna; Media Session untuk tombol media jika didukung WebView2; unduh audio dalam format sumber hanya untuk penggunaan yang diizinkan. Fitur-fitur ini belum diuji pada Windows.

File lokal harus ditambahkan kembali setelah aplikasi ditutup; favorit/riwayat lokal tidak dapat diputar ulang sampai file terkait ditambahkan kembali. Audio langsung dari YouTube dapat gagal akibat perubahan layanan, pembatasan, format, atau persyaratan autentikasi. Download tidak otomatis mengonversi ke MP3.

## Membangun installer di Windows

Lihat [panduan Windows](docs/CARA-BUILD-WINDOWS.md) atau gunakan GitHub Actions seperti di [panduan GitHub](docs/GITHUB-PUSH.md). Prasyarat build lokal: Node.js 20+, Rust, Visual Studio C++ Build Tools, dan WebView2.

```powershell
npm ci
npm run download:yt-dlp
npm run tauri:build
```

Jika build sukses, cari installer di `src-tauri/target/release/bundle/`. Binary yt-dlp berasal dari proyek pihak ketiga dan tidak termasuk dalam lisensi MIT AuraPlay. Tinjau dan patuhi lisensinya serta hak dan ketentuan terkait sebelum digunakan atau didistribusikan.

## Preview browser

```powershell
npm ci
npm run dev
```

Preview hanya untuk mencoba antarmuka: hasil pencarian dapat menggunakan metadata iTunes dan **audio demo**, bukan lagu yang dicari. Dynamic Island Windows dan backend yt-dlp tidak berjalan di preview browser. Manifest web tidak menjadikan preview setara aplikasi desktop.

## Lisensi

Kode AuraPlay menggunakan [MIT License](LICENSE); layanan dan komponen pihak ketiga memiliki ketentuan dan lisensi masing-masing.
