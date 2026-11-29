// main.js — Logika jendela utama AuraPlay
import { Player, broadcast, channel, fmtTime } from "./player.js";
import { searchSongs, isTauri, isYouTubeUrl, DEMO_TRACKS } from "./search.js";
import { fetchLyrics, activeLineIndex, customLyrics } from "./lyrics.js";
import { store } from "./store.js";
import { artworkFor, setArtwork } from "./artwork.js";

const $ = (id) => document.getElementById(id);
const audio = $("audio");

let settings = store.getSettings();
let localTracks = [];
let currentLyrics = null;
let activeIdx = -1;
let lyricsRequest = 0;
let islandExpanded = false;

const player = new Player(audio, {
  onState: (s) => renderState(s),
  onTrackChange: (track) => onTrackChange(track),
  onQueueChange: (q, idx) => renderQueue(q, idx),
});
player.shuffle = !!settings.shuffle;
player.repeat = settings.repeat || "off";
player.setVolume(settings.volume ?? 0.8);

// ---------- Helpers UI ----------
function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function trackCard(track, { showSource = true, queue = null } = {}) {
  const isFav = store.isFavorite(track.id);
  const el = document.createElement("div");
  el.className = "card" + (player.current?.id === track.id ? " current" : "");
  el.innerHTML = `
    <div class="cover-wrap"><img alt="" loading="lazy" /><span class="cover-play" aria-hidden="true">▶</span></div>
    <strong title="${escapeHtml(track.title)}">${escapeHtml(track.title)}</strong>
    <span title="${escapeHtml(track.artist)}">${escapeHtml(track.artist)}</span>
    <div class="card-row">
      ${showSource ? `<span class="badge">${track.source === "local" ? "LOKAL" : track.source.toUpperCase()}</span>` : "<span></span>"}
      <button class="fav-btn ${isFav ? "on" : ""}" title="Favorit">${isFav ? "♥" : "♡"}</button>
    </div>`;
  setArtwork(el.querySelector("img"), artworkFor(track));
  el.addEventListener("click", (e) => {
    if (e.target.classList.contains("fav-btn")) {
      store.toggleFavorite(track);
      refreshLists();
      const active = store.isFavorite(track.id);
      e.target.classList.toggle("on", active);
      e.target.textContent = active ? "♥" : "♡";
      toast(active ? "Ditambahkan ke Favorit ♥" : "Dihapus dari Favorit");
      return;
    }
    if (queue) {
      const index = queue.findIndex(t => t.id === track.id);
      player.setQueue(queue, Math.max(0, index));
    } else playFromList(track);
  });
  el.setAttribute("role", "button");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-label", `Putar ${track.title} — ${track.artist}`);
  el.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); el.click(); } });
  return el;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderList(containerId, emptyId, tracks) {
  const box = $(containerId);
  box.innerHTML = "";
  tracks.forEach((t) => box.appendChild(trackCard(t)));
  $(emptyId).style.display = tracks.length ? "none" : "block";
}

function refreshLists() {
  renderList("local-list", "local-empty", localTracks);
  renderList("fav-list", "fav-empty", store.getFavorites());
  renderList("history-list", "history-empty", store.getHistory());
  $("fav-count").textContent = store.getFavorites().length;
}

function playFromList(track) {
  if (track.source === "local" && !track.objectUrl && !track.url) {
    const original = localTracks.find(t => t.id === track.id);
    if (!original) { toast("Tambahkan kembali file lokal ini untuk memutarnya."); return; }
    track = original;
  }
  // Putar dari konteks list yang sedang dilihat: bangun antrean dari list tsb
  const favs = store.getFavorites();
  const hist = store.getHistory();
  const lastResults = window._lastResults || [];
  let sourceList = localTracks;
  if (lastResults.some((t) => t.id === track.id)) sourceList = lastResults;
  else if (favs.some((f) => f.id === track.id)) sourceList = favs;
  else if (hist.some((h) => h.id === track.id)) sourceList = hist;
  const idx = sourceList.findIndex((t) => t.id === track.id);
  sourceList = sourceList.map(t => t.source === "local" ? (localTracks.find(local => local.id === t.id) || t) : t);
  player.setQueue(sourceList.length ? sourceList : [track], idx >= 0 ? idx : 0);
}

function renderQueue(q, idx) {
  $("queue-count").textContent = q.length;
  const box = $("queue-list");
  box.innerHTML = "";
  q.forEach((t, i) => {
    const el = document.createElement("div");
    el.className = "queue-item" + (i === idx ? " current" : "");
    el.innerHTML = `<img alt="" /><div><strong>${escapeHtml(t.title)}</strong><span>${escapeHtml(t.artist)}</span></div>`;
    setArtwork(el.querySelector("img"), artworkFor(t));
    el.addEventListener("click", () => player.playAt(i));
    box.appendChild(el);
  });
}

function renderState(s) {
  if (s.error) { toast(s.error); return; }
  document.body.classList.toggle("playing", !!s.playing);
  $("btn-play").textContent = s.playing ? "⏸" : "▶";
  $("island-play").textContent = s.playing ? "⏸" : "▶";
  $("np-title").textContent = s.title;
  $("np-artist").textContent = s.artist;
  const art = artworkFor(player.current);
  setArtwork($("np-art"), art);
  setArtwork($("hero-art"), art);
  $("island-title").textContent = s.title;
  $("island-artist").textContent = s.artist;
  setArtwork($("island-art"), art);
  $("time-cur").textContent = fmtTime(s.currentTime);
  $("time-dur").textContent = fmtTime(s.duration);
  $("island-time").textContent = `${fmtTime(s.currentTime)} / ${fmtTime(s.duration)}`;
  const ratio = s.duration ? s.currentTime / s.duration : 0;
  $("progress").value = Math.round(ratio * 1000);
  $("island-progress-bar").style.width = `${ratio * 100}%`;
  $("btn-shuffle").classList.toggle("on", !!s.shuffle);
  $("btn-repeat").classList.toggle("on", s.repeat !== "off");
  $("btn-fav").textContent = player.current && store.isFavorite(player.current.id) ? "♥" : "♡";
  $("btn-fav").style.color = player.current && store.isFavorite(player.current.id) ? "#f43f5e" : "";

  // Lirik synced: highlight baris aktif
  if (currentLyrics?.synced?.length) {
    const idx = activeLineIndex(currentLyrics.synced, s.currentTime);
    if (idx !== activeIdx) {
      activeIdx = idx;
      document.querySelectorAll(".lyric-line").forEach((el, i) => el.classList.toggle("active", i === idx));
      const activeEl = document.querySelector(".lyric-line.active");
      activeEl?.scrollIntoView({ behavior: "smooth", block: "center" });
      const lineText = idx >= 0 ? currentLyrics.synced[idx].text : "♪ …";
      $("island-lyric").textContent = lineText;
      broadcast("lyric-line", { text: lineText });
    }
  }
}

async function onTrackChange(track) {
  if (!track) return;
  store.addHistory(track);
  $("lyrics-editor").hidden = true;
  refreshLists();
  $("lyrics-title").textContent = track.title;
  $("lyrics-artist").textContent = track.artist;
  updateMediaSession(track);
  scheduleRecommendations(track);
  await loadLyrics(track);
}

// ---------- Media Session (tombol media keyboard / Windows SMTC) ----------
function updateMediaSession(track) {
  if (!("mediaSession" in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || "AuraPlay",
      artist: track.artist || "Unknown",
      album: "AuraPlay",
      artwork: track.artwork ? [{ src: track.artwork, sizes: "512x512", type: "image/jpeg" }] : [],
    });
    navigator.mediaSession.setActionHandler("play", () => player.toggle());
    navigator.mediaSession.setActionHandler("pause", () => player.toggle());
    navigator.mediaSession.setActionHandler("previoustrack", () => player.prev());
    navigator.mediaSession.setActionHandler("nexttrack", () => player.next());
    navigator.mediaSession.setActionHandler("seekto", (d) => { if (d.seekTime != null) audio.currentTime = d.seekTime; });
  } catch { /* Media Session tidak didukung di environment ini */ }
}

// ---------- Tema & aksen ----------
function applyTheme() {
  const theme = settings.theme || "dark";
  const accent = settings.accent || "violet";
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.accent = accent;
  document.querySelectorAll(".accent-dot").forEach((b) => b.classList.toggle("active", b.dataset.accent === accent));
}
$("btn-theme").addEventListener("click", () => {
  settings = { ...settings, theme: settings.theme === "light" ? "dark" : "light" };
  store.setSettings(settings);
  applyTheme();
  toast(settings.theme === "light" ? "Tema terang aktif ☀️" : "Tema gelap aktif 🌙");
});
document.querySelectorAll(".accent-dot").forEach((b) => {
  b.addEventListener("click", () => {
    settings = { ...settings, accent: b.dataset.accent };
    store.setSettings(settings);
    applyTheme();
  });
});

// ---------- Download lagu untuk offline ----------
async function downloadCurrent() {
  const track = player.current;
  if (!track) { toast("Putar lagu dulu, lalu klik Download."); return; }
  const safeName = `${track.artist} - ${track.title}`.replace(/[\\/:*?"<>|]/g, "").trim() || "auraplay-song";

  // Desktop: download via yt-dlp langsung ke folder Downloads
  if (isTauri() && track.source !== "local") {
    try {
      toast("Mengunduh audio…");
      const { invoke } = await import("@tauri-apps/api/core");
      const path = await invoke("download_audio", { query: track.videoId || track.query || `${track.artist} - ${track.title}`, filename: safeName });
      toast(`✓ Tersimpan: ${path}`);
      return;
    } catch (e) {
      console.error(e);
      toast("Download via yt-dlp gagal: " + String(e));
      return;
    }
  }

  toast("Download hanya tersedia untuk sumber online di aplikasi desktop; file lokal sudah ada di perangkat.");
}
$("btn-download")?.addEventListener("click", downloadCurrent);

function getCustomLyrics(track) {
  try { return localStorage.getItem(`auraplay:lyrics:${track.id}`) || ""; } catch { return ""; }
}
function renderLyrics(data) {
  const body = $("lyrics-body");
  currentLyrics = data;
  activeIdx = -1;
  $("lyrics-source-badge").textContent = data.source;
  body.innerHTML = "";
  const lines = data.synced.length ? data.synced : data.plain;
  lines.forEach((line) => {
    const el = document.createElement("div");
    el.className = data.synced.length ? "lyric-line" : "lyric-line plain";
    el.textContent = data.synced.length ? line.text : line;
    if (data.synced.length) {
      el.title = `Loncat ke ${fmtTime(line.time)}`;
      el.addEventListener("click", () => { audio.currentTime = line.time; });
    }
    body.appendChild(el);
  });
  if (!data.synced.length) {
    $("island-lyric").textContent = "Lirik tanpa waktu";
    broadcast("lyric-line", { text: "Lirik tanpa waktu" });
  }
  player._emit();
}
async function loadLyrics(track, override = null) {
  const request = ++lyricsRequest;
  currentLyrics = null;
  activeIdx = -1;
  $("lyrics-body").textContent = "Mencari lirik di LRCLIB…";
  $("lyrics-source-badge").textContent = "Mencari";
  const saved = !override && getCustomLyrics(track);
  let data = saved ? customLyrics(saved) : await fetchLyrics({
    title: override?.title || track.title,
    artist: override?.artist ?? track.artist,
    duration: track.duration || audio.duration || 0,
  });
  if (request !== lyricsRequest || player.current !== track) return;
  if (!data) {
    $("lyrics-source-badge").textContent = "Tidak ditemukan";
    $("lyrics-body").innerHTML = '<p>Lirik belum ditemukan.</p><p class="muted">Coba Cari ulang dengan judul dan artis yang tepat, atau tempel lirik/LRC milik Anda melalui Tambah lirik.</p>';
    $("island-lyric").textContent = "Lirik belum tersedia";
    broadcast("lyric-line", { text: "Lirik belum tersedia" });
    return;
  }
  renderLyrics(data);
}
$("btn-find-lyrics").addEventListener("click", () => {
  const track = player.current;
  if (!track) { toast("Putar lagu terlebih dahulu."); return; }
  const title = window.prompt("Judul lagu untuk pencarian lirik:", track.title);
  if (title === null || !title.trim()) return;
  const artist = window.prompt("Nama artis (boleh dikosongkan):", track.artist === "File Lokal" ? "" : track.artist);
  if (artist === null) return;
  loadLyrics(track, { title: title.trim(), artist: artist.trim() });
});
$("btn-custom-lyrics").addEventListener("click", () => {
  if (!player.current) { toast("Putar lagu terlebih dahulu."); return; }
  $("lyrics-custom-text").value = getCustomLyrics(player.current);
  $("lyrics-editor").hidden = false;
  $("lyrics-custom-text").focus();
});
$("lyrics-cancel").addEventListener("click", () => { $("lyrics-editor").hidden = true; });
$("lyrics-save").addEventListener("click", () => {
  const track = player.current;
  const text = $("lyrics-custom-text").value.trim();
  if (!track || !text) { toast("Isi lirik terlebih dahulu."); return; }
  try { localStorage.setItem(`auraplay:lyrics:${track.id}`, text); }
  catch { toast("Lirik tidak dapat disimpan."); return; }
  ++lyricsRequest;
  $("lyrics-editor").hidden = true;
  renderLyrics(customLyrics(text));
  toast("Lirik disimpan di perangkat ini.");
});
$("lyrics-delete").addEventListener("click", () => {
  const track = player.current;
  if (!track) return;
  try { localStorage.removeItem(`auraplay:lyrics:${track.id}`); } catch {}
  $("lyrics-editor").hidden = true;
  loadLyrics(track);
});

// ---------- Search ----------
async function doSearch() {
  const q = $("search-input").value.trim();
  if (!q) return;
  switchView("home");
  $("search-section").hidden = false;
  $("results-title").textContent = `Hasil untuk “${q}”`;
  $("results-meta").textContent = isTauri() ? "Mencari via yt-dlp (YouTube)…" : "Mencari via iTunes API (mode preview)…";
  $("results").innerHTML = `<p class="muted">Mencari…</p>`;
  $("empty-state").style.display = "none";
  try {
    const results = await searchSongs(q);
    $("results").innerHTML = "";
    if (!results.length) {
      $("results").innerHTML = `<p class="muted">Tidak ada hasil. Coba kata kunci lain.</p>`;
      return;
    }
    results.forEach((t) => $("results").appendChild(trackCard(t, { queue: results })));
    $("results-meta").textContent = `${results.length} lagu ditemukan. Klik untuk memutar.`;
    // Simpan hasil terakhir sebagai antrean saat diklik via playFromList fallback:
    window._lastResults = results;
  } catch (e) {
    console.error(e);
    $("results").innerHTML = `<p class="muted">Gagal mencari: ${escapeHtml(e.message)}</p>`;
  }
}

// ---------- Pilihan populer & rekomendasi ----------
let popularRequest = 0;
let recommendRequest = 0;
let recommendTimer;
let recommendKey = "";
function displayDiscovery(id, tracks) {
  const box = $(id);
  box.replaceChildren();
  tracks.forEach((track) => box.appendChild(trackCard(track, { showSource: false, queue: tracks })));
}
async function loadPopular() {
  const request = ++popularRequest;
  $("popular-list").innerHTML = '<p class="discovery-message">Mencari lagu populer…</p>';
  $("popular-caption").textContent = isTauri() ? "Hasil pencarian lagu populer Indonesia, bukan tangga lagu resmi." : "Preview: metadata iTunes dan audio demo, bukan tangga lagu resmi.";
  try {
    const tracks = (await searchSongs("lagu hits indonesia official audio")).slice(0, 8);
    if (request !== popularRequest) return;
    if (!tracks.length) { $("popular-list").innerHTML = '<p class="discovery-message">Belum ada hasil. Coba muat ulang.</p>'; return; }
    displayDiscovery("popular-list", tracks);
  } catch (e) {
    if (request !== popularRequest) return;
    $("popular-list").innerHTML = '<p class="discovery-message">Pilihan belum dapat dimuat. Periksa internet atau engine, lalu muat ulang.</p>';
    console.warn("Pilihan populer:", e);
  }
}
function recommendationSeed(track) {
  if (!track || track.source === "demo") return null;
  let artist = String(track.artist || "").replace(/\s*-?\s*topic$/i, "").trim();
  if (/^(youtube|file lokal|unknown)$/i.test(artist)) artist = "";
  if (!artist && track.title) {
    const parts = track.title.split(/\s+[-–—]\s+/);
    if (parts.length > 1) artist = parts[0];
  }
  return artist ? { query: `${artist} lagu musik official audio`, label: artist } : null;
}
async function loadRecommendations(track = null, force = false) {
  const seed = recommendationSeed(track || store.getHistory().find(t => recommendationSeed(t)));
  const key = seed?.query || "musik indonesia santai official audio";
  if (!force && key === recommendKey) return;
  recommendKey = key;
  const request = ++recommendRequest;
  $("recommend-caption").textContent = seed ? `Berdasarkan artis: ${seed.label}. Hasil pencarian, bukan rekomendasi resmi.` : "Pilihan awal berdasarkan pencarian musik santai.";
  if (!isTauri()) $("recommend-caption").textContent += " Preview memakai audio demo.";
  $("recommend-list").innerHTML = '<p class="discovery-message">Menyiapkan rekomendasi…</p>';
  try {
    const tracks = (await searchSongs(key)).filter(t => !track || t.id !== track.id).slice(0, 8);
    if (request !== recommendRequest) return;
    if (!tracks.length) { $("recommend-list").innerHTML = '<p class="discovery-message">Belum ada rekomendasi. Coba muat ulang.</p>'; return; }
    displayDiscovery("recommend-list", tracks);
  } catch (e) {
    if (request !== recommendRequest) return;
    recommendKey = "";
    $("recommend-list").innerHTML = '<p class="discovery-message">Rekomendasi belum dapat dimuat. Periksa internet atau engine, lalu muat ulang.</p>';
    console.warn("Rekomendasi:", e);
  }
}
function scheduleRecommendations(track) {
  const key = recommendationSeed(track)?.query;
  if (!key || key === recommendKey) return;
  clearTimeout(recommendTimer);
  recommendTimer = setTimeout(() => loadRecommendations(track), 1200);
}
$("refresh-popular").addEventListener("click", loadPopular);
$("refresh-recommend").addEventListener("click", () => loadRecommendations(player.current, true));

// ---------- File lokal ----------
function addLocalFiles(files) {
  const audioFiles = [...files].filter((f) => f.type.startsWith("audio") || /\.(mp3|flac|ogg|wav|m4a|aac|opus)$/i.test(f.name));
  if (!audioFiles.length) { toast("Tidak ada file audio yang valid."); return; }
  audioFiles.forEach((f) => {
    localTracks.push({
      id: `local-${f.name}-${f.size}`,
      title: f.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "),
      artist: "File Lokal",
      artwork: "",
      source: "local",
      objectUrl: URL.createObjectURL(f),
    });
  });
  refreshLists();
  toast(`${audioFiles.length} file ditambahkan ke Playlist Lokal`);
  switchView("local");
}

// ---------- Dynamic Island (preview di main window) ----------
$("island-preview").addEventListener("click", (e) => {
  if (e.target.closest("button") || e.target.closest("input")) return;
  islandExpanded = !islandExpanded;
  $("island-preview").classList.toggle("expanded", islandExpanded);
  broadcast("island-expanded", { expanded: islandExpanded });
});
$("island-play").addEventListener("click", () => player.toggle());
$("island-next").addEventListener("click", () => player.next());
$("island-prev").addEventListener("click", () => player.prev());
$("island-volume").addEventListener("input", (e) => { player.setVolume(Number(e.target.value)); $("volume").value = e.target.value; saveSettings(); });

async function toggleIslandWindow() {
  if (!settings.islandEnabled) { toast("Aktifkan Island terlebih dahulu."); return; }
  if (isTauri()) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("toggle_island");
    } catch (e) { console.error(e); toast("Gagal membuka Island: " + e.message); }
  } else {
    // Browser: buka island.html di tab baru
    window.open("island.html", "auraplay-island", "width=460,height=340,popup=yes");
    toast("Island dibuka di tab baru (mode preview)");
  }
}

// ---------- Engine status (yt-dlp) ----------
async function checkEngine() {
  $("engine-status").textContent = "Mengecek yt-dlp…";
  if (!isTauri()) {
    $("engine-status").textContent = "Mode Preview (Browser)";
    $("engine-detail").textContent = "Di aplikasi desktop (Windows), status ini akan menunjukkan yt-dlp asli. Di sini dipakai audio demo + iTunes API.";
    return;
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const ok = await invoke("check_yt_dlp");
    $("engine-status").textContent = ok ? "✓ yt-dlp siap — streaming YouTube aktif" : "✕ yt-dlp tidak ditemukan";
    $("engine-detail").textContent = ok
      ? "Kamu bisa mencari & memutar lagu apa pun dari YouTube tanpa iklan."
      : "Jalankan: npm run download:yt-dlp  lalu build ulang. Lihat docs/CARA-BUILD-WINDOWS.md";
  } catch {
    $("engine-status").textContent = "✕ yt-dlp tidak ditemukan";
  }
}

// ---------- Navigasi & kontrol ----------
function switchView(name) {
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === name));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${name}`));
}
document.querySelectorAll(".nav-item").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));

// Sidebar disimpan per perangkat dan tombol tetap dapat dijangkau saat tertutup.
function applySidebar() {
  const collapsed = !!settings.sidebarCollapsed;
  document.querySelector(".app").classList.toggle("sidebar-collapsed", collapsed);
  const sidebar = document.querySelector(".sidebar");
  sidebar.inert = collapsed;
  sidebar.setAttribute("aria-hidden", String(collapsed));
  $("btn-sidebar").setAttribute("aria-expanded", String(!collapsed));
  $("btn-sidebar").setAttribute("aria-label", collapsed ? "Buka sidebar" : "Tutup sidebar");
}
$("btn-sidebar").addEventListener("click", () => {
  settings = { ...settings, sidebarCollapsed: !settings.sidebarCollapsed };
  store.setSettings(settings);
  applySidebar();
});
function saveSettings() {
  settings = { ...settings, volume: audio.volume, shuffle: player.shuffle, repeat: player.repeat, islandEnabled: $("chk-island").checked };
  store.setSettings(settings);
}

$("btn-search").addEventListener("click", doSearch);
$("search-input").addEventListener("keydown", (e) => { if (e.key === "Enter") doSearch(); });
$("btn-play").addEventListener("click", () => player.toggle());
$("btn-next").addEventListener("click", () => player.next());
$("btn-prev").addEventListener("click", () => player.prev());
$("btn-shuffle").addEventListener("click", () => { player.shuffle = !player.shuffle; saveSettings(); player._emit(); });
$("btn-repeat").addEventListener("click", () => {
  player.repeat = player.repeat === "off" ? "all" : player.repeat === "all" ? "one" : "off";
  saveSettings(); player._emit();
  toast(`Mode ulangi: ${player.repeat === "off" ? "Mati" : player.repeat === "all" ? "Semua" : "Satu lagu"}`);
});
$("progress").addEventListener("input", (e) => player.seek(Number(e.target.value) / 1000));
$("volume").addEventListener("input", (e) => { player.setVolume(Number(e.target.value)); $("island-volume").value = e.target.value; saveSettings(); });
$("btn-fav").addEventListener("click", () => { if (player.current) { store.toggleFavorite(player.current); refreshLists(); player._emit(); } });
$("btn-lyrics").addEventListener("click", () => $("lyrics-panel").classList.toggle("open"));
$("btn-close-lyrics").addEventListener("click", () => $("lyrics-panel").classList.remove("open"));
$("btn-refresh-lyrics").addEventListener("click", () => player.current && loadLyrics(player.current));
$("btn-queue").addEventListener("click", () => $("queue-drawer").classList.toggle("open"));
$("btn-close-queue").addEventListener("click", () => $("queue-drawer").classList.remove("open"));
$("btn-add-local").addEventListener("click", () => $("file-input").click());
$("file-input").addEventListener("change", (e) => addLocalFiles(e.target.files));
$("btn-toggle-island").addEventListener("click", toggleIslandWindow);
$("chk-island").addEventListener("change", async () => {
  saveSettings();
  if (isTauri()) {
    try { const { invoke } = await import("@tauri-apps/api/core"); await invoke("set_island_visible", { visible: $("chk-island").checked }); }
    catch (e) { toast("Pengaturan Island gagal: " + String(e)); }
  }
});
$("btn-check-yt").addEventListener("click", checkEngine);
$("btn-clear-history").addEventListener("click", () => { store.clearHistory(); refreshLists(); });
$("btn-demo").addEventListener("click", () => player.setQueue(DEMO_TRACKS, 0));
$("btn-open-lyrics-hero").addEventListener("click", () => { $("lyrics-panel").classList.add("open"); toast("Lirik dimuat otomatis dari LRCLIB saat lagu diputar"); });

// Drag & drop file audio
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => { e.preventDefault(); if (e.dataTransfer?.files?.length) addLocalFiles(e.dataTransfer.files); });

// Keyboard shortcuts
window.addEventListener("keydown", (e) => {
  if (e.defaultPrevented) return;
  if (["TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable || (e.target.tagName === "INPUT" && e.target.type !== "range")) return;
  if (e.code === "Space") { e.preventDefault(); player.toggle(); }
  if (e.code === "ArrowRight") audio.currentTime += 5;
  if (e.code === "ArrowLeft") audio.currentTime -= 5;
  if (e.code === "ArrowUp") player.setVolume(audio.volume + 0.05);
  if (e.code === "ArrowDown") player.setVolume(audio.volume - 0.05);
});

// Terima perintah dari Dynamic Island window
channel?.addEventListener("message", (ev) => {
  const d = ev.data || {};
  if (d.type === "request-state") player._emit();
  if (d.type === "command") {
    if (d.action === "toggle") player.toggle();
    if (d.action === "next") player.next();
    if (d.action === "prev") player.prev();
    if (d.action === "volume") { player.setVolume(d.value); $("volume").value = d.value; saveSettings(); }
  }
  if (d.type === "island-expanded") {
    islandExpanded = !!d.expanded;
    $("island-preview").classList.toggle("expanded", islandExpanded);
  }
});

// ---------- Init ----------
$("volume").value = settings.volume ?? 0.8;
$("chk-island").checked = settings.islandEnabled !== false;
if (isTauri() && settings.islandEnabled === false) {
  import("@tauri-apps/api/core").then(({ invoke }) => invoke("set_island_visible", { visible: false })).catch(console.error);
}
applyTheme();
applySidebar();
refreshLists();
checkEngine();
loadPopular();
loadRecommendations();
player._emit();
console.log("%cAuraPlay%c siap. Mode:", "background:#8b5cf6;color:#fff;padding:2px 6px;border-radius:4px", "", isTauri() ? "Desktop (Tauri)" : "Preview Browser");
