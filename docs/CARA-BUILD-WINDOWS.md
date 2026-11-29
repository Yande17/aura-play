# Membangun prototipe AuraPlay di Windows

Belum ada installer yang diuji untuk proyek ini. Alternatif tanpa memasang toolchain lokal: [build melalui GitHub Actions](GITHUB-PUSH.md).

## Prasyarat

- Windows 10/11 x64 dengan Microsoft Edge WebView2 Runtime.
- Node.js 20 atau lebih baru dari https://nodejs.org/ dan Git dari https://git-scm.com/.
- Rust MSVC dari https://rustup.rs/.
- Visual Studio Build Tools: pilih workload **Desktop development with C++** di https://visualstudio.microsoft.com/visual-cpp-build-tools/.

## Build

Ekstrak ZIP sumber. Buka PowerShell pada folder `aura-play` lalu:

```powershell
npm ci
npm run download:yt-dlp
npm run tauri:dev   # opsional: jalankan mode development
npm run tauri:build # jalankan secara terpisah setelah mode dev ditutup
```

Script mengambil `yt-dlp.exe` terbaru dari GitHub yt-dlp dan menaruhnya di `src-tauri/binaries/`. Konfigurasi Tauri menyertakannya sebagai sidecar dalam build Windows x64. Jika perintah build berhasil, periksa `src-tauri\target\release\bundle\nsis\` atau `msi\`. Kode desktop dan build installer ini belum diuji di Windows; jika gagal, simpan log kesalahan untuk diagnosis.

Installer tidak ditandatangani secara digital; Windows dapat menampilkan peringatan. WebView2 dibutuhkan di komputer tujuan. Fitur YouTube dan lirik memerlukan internet dan layanan pihak ketiga, serta mungkin tidak berhasil untuk semua lagu. Gunakan pengunduhan hanya jika berhak dan sesuai ketentuan sumber.
