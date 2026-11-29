//! AuraPlay — Tauri backend
//!
//! Tugas backend:
//! 1. Streaming YouTube tanpa iklan di aplikasi via `yt-dlp`
//!    (sidecar di `src-tauri/binaries/` atau `yt-dlp` di PATH).
//! 2. Mengelola window Dynamic Island (selalu di atas, transparan).
//!
//! Frontend (JS) yang mengurus: antrean, lirik LRCLIB, pencarian fallback iTunes.

use serde::{Deserialize, Serialize};
use std::process::Command;
use tauri::{Manager, Window};

// ---------------------------------------------------------------------------
// yt-dlp helpers
// ---------------------------------------------------------------------------

fn run_yt_dlp(args: &[&str]) -> Result<String, String> {
    // Installer menyimpan sidecar di sebelah executable; mode dev memakai
    // binary bertarget di src-tauri/binaries. PATH menjadi pilihan terakhir.
    let mut candidates = Vec::<std::path::PathBuf>::new();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join("yt-dlp.exe"));
        }
    }
    if cfg!(debug_assertions) {
        candidates.push(std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("binaries").join("yt-dlp-x86_64-pc-windows-msvc.exe"));
    }
    candidates.push(std::path::PathBuf::from("yt-dlp.exe"));
    for path in candidates {
        let mut command = Command::new(path);
        command.args(args);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            command.creation_flags(0x08000000); // CREATE_NO_WINDOW
        }
        match command.output() {
            Ok(out) if out.status.success() => return Ok(String::from_utf8_lossy(&out.stdout).to_string()),
            Ok(out) => return Err(format!("yt-dlp error: {}", truncate(&String::from_utf8_lossy(&out.stderr), 500))),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(e) => return Err(format!("Gagal menjalankan yt-dlp: {e}")),
        }
    }
    Err("yt-dlp tidak ditemukan. Jalankan npm run download:yt-dlp dan build ulang.".into())
}

fn truncate(s: &str, n: usize) -> String {
    if s.chars().count() <= n { s.to_string() } else { format!("{}…", s.chars().take(n).collect::<String>()) }
}

// ---------------------------------------------------------------------------
// DTO untuk frontend
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize)]
pub struct YtSearchResult {
    pub id: String,
    pub title: String,
    pub uploader: String,
    pub thumbnail: String,
    pub duration: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct YtAudio {
    pub url: String,
    pub title: String,
    pub artist: String,
    pub duration: f64,
    pub thumbnail: String,
}

#[derive(Debug, Deserialize)]
struct YtDlpJson {
    id: Option<String>,
    title: Option<String>,
    uploader: Option<String>,
    channel: Option<String>,
    thumbnail: Option<String>,
    duration: Option<f64>,
    url: Option<String>,
    formats: Option<Vec<YtFormat>>,
    entries: Option<Vec<YtDlpJson>>,
}

#[derive(Debug, Deserialize)]
struct YtFormat {
    url: Option<String>,
    acodec: Option<String>,
    ext: Option<String>,
}

// ---------------------------------------------------------------------------
// Commands (dipanggil dari JS via invoke)
// ---------------------------------------------------------------------------

/// Cek apakah yt-dlp tersedia.
#[tauri::command]
fn check_yt_dlp() -> bool {
    run_yt_dlp(&["--version"]).is_ok()
}

/// Cari lagu di YouTube. `query` = teks pencarian atau videoId (11 char).
#[tauri::command]
async fn search_youtube(query: String) -> Result<Vec<YtSearchResult>, String> {
    tauri::async_runtime::spawn_blocking(move || search_youtube_inner(query))
        .await.map_err(|e| format!("Pencarian gagal: {e}"))?
}

fn search_youtube_inner(query: String) -> Result<Vec<YtSearchResult>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(vec![]);
    }
    // Jika query terlihat seperti videoId / URL, langsung ambil info videonya
    let target = if q.len() == 11 && q.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_') {
        format!("https://www.youtube.com/watch?v={q}")
    } else if q.starts_with("http") {
        q.to_string()
    } else {
        format!("ytsearch10:{q}")
    };

    let out = run_yt_dlp(&[
        "--dump-single-json",
        "--flat-playlist",
        "--no-warnings",
        &target,
    ])?;
    let parsed: YtDlpJson = serde_json::from_str(&out)
        .map_err(|e| format!("Gagal membaca hasil yt-dlp: {e}"))?;

    let mut results = Vec::new();
    if let Some(entries) = parsed.entries {
        for e in entries {
            if let Some(id) = e.id {
                results.push(YtSearchResult {
                    id,
                    title: e.title.unwrap_or_else(|| "Tanpa judul".to_string()),
                    uploader: e.uploader.or(e.channel).unwrap_or_else(|| "YouTube".to_string()),
                    thumbnail: e.thumbnail.unwrap_or_default(),
                    duration: e.duration.unwrap_or(0.0),
                });
            }
        }
    } else if let Some(id) = parsed.id {
        results.push(YtSearchResult {
            id,
            title: parsed.title.unwrap_or_else(|| "Tanpa judul".to_string()),
            uploader: parsed.uploader.or(parsed.channel).unwrap_or_else(|| "YouTube".to_string()),
            thumbnail: parsed.thumbnail.unwrap_or_default(),
            duration: parsed.duration.unwrap_or(0.0),
        });
    }
    Ok(results)
}

/// Resolve URL audio langsung (best audio) untuk diputar <audio>.
/// `query` boleh berupa videoId, URL YouTube, atau "Artis - Judul".
#[tauri::command]
fn resolve_youtube_audio(query: String) -> Result<YtAudio, String> {
    let q = query.trim();
    if q.is_empty() {
        return Err("Query kosong.".to_string());
    }
    let target = if q.len() == 11 && q.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_') {
        format!("https://www.youtube.com/watch?v={q}")
    } else if q.starts_with("http") {
        q.to_string()
    } else {
        format!("ytsearch1:{q}")
    };

    let out = run_yt_dlp(&[
        "--dump-single-json",
        "--no-playlist",
        "--no-warnings",
        "-f",
        "bestaudio/best",
        &target,
    ])?;
    let parsed: YtDlpJson = serde_json::from_str(&out)
        .map_err(|e| format!("Gagal membaca hasil yt-dlp: {e}"))?;

    // ytsearch1 dapat menghasilkan objek playlist yang membungkus satu entry.
    let parsed = if parsed.entries.is_some() {
        parsed.entries.and_then(|entries| entries.into_iter().next())
            .ok_or_else(|| "Tidak ada hasil YouTube.".to_string())?
    } else { parsed };
    // URL audio: dari field `url` langsung, atau format audio terbaik
    let url = parsed
        .url
        .clone()
        .or_else(|| {
            parsed.formats.as_ref().and_then(|fs| {
                fs.iter()
                    .filter(|f| f.acodec.as_deref() != Some("none"))
                    .find_map(|f| f.url.clone())
            })
        })
        .ok_or_else(|| "yt-dlp tidak mengembalikan URL audio.".to_string())?;

    Ok(YtAudio {
        url,
        title: parsed.title.unwrap_or_else(|| q.to_string()),
        artist: parsed.uploader.or(parsed.channel).unwrap_or_else(|| "YouTube".to_string()),
        duration: parsed.duration.unwrap_or(0.0),
        thumbnail: parsed.thumbnail.unwrap_or_default(),
    })
}

/// Download audio dalam format sumber ke folder Downloads untuk penggunaan yang diizinkan.
/// `query` = videoId / URL / "Artis - Judul", `filename` = nama file tanpa ekstensi.
#[tauri::command]
fn download_audio(query: String, filename: String) -> Result<String, String> {
    let q = query.trim();
    if q.is_empty() {
        return Err("Query kosong.".to_string());
    }
    let target = if q.len() == 11 && q.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_') {
        format!("https://www.youtube.com/watch?v={q}")
    } else if q.starts_with("http") {
        q.to_string()
    } else {
        format!("ytsearch1:{q}")
    };
    let safe = filename
        .chars()
        .filter(|c| !matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .collect::<String>()
        .trim()
        .to_string();
    let safe = if safe.is_empty() { "auraplay-song".to_string() } else { safe };

    // Folder Downloads pengguna: %USERPROFILE%\Downloads di Windows
    let downloads = std::env::var("USERPROFILE")
        .map(|p| std::path::PathBuf::from(p).join("Downloads"))
        .unwrap_or_else(|_| std::path::PathBuf::from("."));
    let out_template = downloads.join(format!("{}.%(ext)s", safe.replace('%', "%%")));
    let out_str = out_template.to_string_lossy().to_string();

    let path = run_yt_dlp(&[
        "--no-playlist",
        "--no-warnings",
        "-f",
        "bestaudio/best",
        "--print",
        "after_move:filepath",
        "-o",
        &out_str,
        &target,
    ])?;
    Ok(path.trim().to_string())
}

/// Tampilkan / sembunyikan window Dynamic Island.
#[tauri::command]
fn toggle_island(app: tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("island") {
        let visible = win.is_visible().unwrap_or(false);
        if visible {
            let _ = win.hide();
        } else {
            let _ = win.show();
            let _ = win.set_always_on_top(true);
            // Posisi: tengah atas layar utama
            if let Ok(Some(monitor)) = win.current_monitor() {
                let size = monitor.size();
                let scale = monitor.scale_factor();
                let win_size = win.outer_size().unwrap_or(tauri::PhysicalSize { width: 380, height: 64 });
                let origin = monitor.position();
                let x = origin.x + (size.width as i32 - win_size.width as i32) / 2;
                let y = origin.y + (12.0 * scale) as i32;
                let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
            }
            let _ = win.set_focus();
        }
    }
}

/// Atur visibilitas secara eksplisit agar preferensi tersimpan tetap sinkron.
#[tauri::command]
fn set_island_visible(app: tauri::AppHandle, visible: bool) {
    if let Some(win) = app.get_webview_window("island") {
        if visible { let _ = win.show(); } else { let _ = win.hide(); }
    }
}

/// Ubah ukuran Island saat expand/collapse (dipanggil dari island.js).
#[tauri::command]
fn set_island_expanded(window: Window, expanded: bool) {
    if window.label() != "island" {
        return;
    }
    let (w, h) = if expanded { (340.0, 170.0) } else { (280.0, 54.0) };
    let _ = window.set_size(tauri::LogicalSize { width: w, height: h });
}

// ---------------------------------------------------------------------------
// App entry
// ---------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if let Some(win) = app.get_webview_window("island") {
                if let Ok(Some(monitor)) = win.current_monitor() {
                    let origin = monitor.position();
                    let size = monitor.size();
                    let scale = monitor.scale_factor();
                    let width = (280.0 * scale) as i32;
                    let x = origin.x + (size.width as i32 - width) / 2;
                    let y = origin.y + (12.0 * scale) as i32;
                    let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
                }
                let _ = win.set_always_on_top(true);
                let _ = win.show();
            }
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            check_yt_dlp,
            search_youtube,
            resolve_youtube_audio,
            download_audio,
            toggle_island,
            set_island_visible,
            set_island_expanded
        ])
        .run(tauri::generate_context!())
        .expect("error while running AuraPlay");
}
