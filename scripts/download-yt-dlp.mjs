// download-yt-dlp.mjs — Unduh yt-dlp.exe resmi ke src-tauri/binaries/
// Jalankan: npm run download:yt-dlp
// yt-dlp: https://github.com/yt-dlp/yt-dlp (lisensi Unlicense)
import { mkdir, writeFile, chmod } from "fs/promises";
import { existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const binariesDir = join(root, "src-tauri", "binaries");

// Target triple untuk Windows x64 (target utama AuraPlay)
const TRIPLE = "x86_64-pc-windows-msvc";
const URLS = {
  "x86_64-pc-windows-msvc": "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe",
  "aarch64-pc-windows-msvc": "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe",
  "x86_64-apple-darwin": "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos",
  "aarch64-apple-darwin": "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos",
  "x86_64-unknown-linux-gnu": "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp",
};

const triple = process.env.TARGET_TRIPLE || TRIPLE;
const url = URLS[triple];
if (!url) {
  console.error(`Target tidak didukung: ${triple}. Set TARGET_TRIPLE secara manual.`);
  process.exit(1);
}

await mkdir(binariesDir, { recursive: true });
const ext = triple.includes("windows") ? ".exe" : "";
const dest = join(binariesDir, `yt-dlp-${triple}${ext}`);

if (existsSync(dest)) {
  console.log(`✓ Sudah ada: ${dest}`);
  process.exit(0);
}

console.log(`Mengunduh yt-dlp untuk ${triple}…\n  ${url}`);
const res = await fetch(url);
if (!res.ok) {
  console.error(`Gagal mengunduh (HTTP ${res.status}). Cek koneksi internet.`);
  process.exit(1);
}
const buf = Buffer.from(await res.arrayBuffer());
await writeFile(dest, buf);
if (!ext) await chmod(dest, 0o755);
console.log(`✓ Tersimpan di ${dest} (${(buf.length / 1024 / 1024).toFixed(1)} MB)`);
console.log("Sekarang jalankan: npm run tauri:build");
