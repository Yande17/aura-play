# Upload dan membuat installer lewat GitHub Actions

Proyek ini belum diunggah ke GitHub dan installer Windows belum diuji. Workflow `build.yml` mencoba membangun installer pada runner Windows; keberhasilannya tidak dijamin.

1. Buat repositori **kosong** di https://github.com/new, contohnya `aura-play`.
2. Buka PowerShell di folder `aura-play` hasil ekstraksi ZIP. Pasang dan login ke Git terlebih dahulu.
3. Ganti `USERNAME` di bawah dengan nama akun GitHub kamu, lalu jalankan:

```powershell
git init
git add .
git commit -m "Initial AuraPlay prototype"
git branch -M main
git remote add origin https://github.com/USERNAME/aura-play.git
git push -u origin main
```

Jika Git meminta identitas: `git config --global user.name "Nama Kamu"` dan `git config --global user.email "email-kamu"`, kemudian ulangi commit. GitHub akan meminta autentikasi.

4. Buka repositori di GitHub, masuk ke tab **Actions** dan pilih **Build Windows installer**. Push ke `main` memulai workflow secara otomatis. Bila Actions dinonaktifkan, aktifkan dulu; workflow juga bisa dijalankan lewat **Run workflow**.
5. Jika proses hijau/sukses, buka proses tersebut, unduh artifact **AuraPlay-Windows-installers**, ekstrak dan cari file installer `.exe` atau `.msi`. Artifact bisa kedaluwarsa setelah 30 hari. Jika proses gagal, buka langkah merah dan periksa log; installer belum tersedia sampai build berhasil.

Workflow mengunduh executable yt-dlp terbaru dari proyek pihak ketiga, maka hasilnya bergantung pada rilis dan ketersediaan layanan tersebut. File installer yang dihasilkan tidak ditandatangani secara digital dan dapat memicu peringatan keamanan Windows. Periksa sumber dan risiko sebelum menjalankannya.
