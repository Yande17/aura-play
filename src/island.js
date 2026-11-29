// island.js — Logika Dynamic Island (window terpisah di Tauri / tab terpisah di browser)
// Menerima state dari jendela utama via BroadcastChannel, mengirim perintah balik.
import { setArtwork } from "./artwork.js";
const $ = (id) => document.getElementById(id);
const channel = ("BroadcastChannel" in window) ? new BroadcastChannel("auraplay") : null;
let expanded = false;
let state = { title: "AuraPlay", artist: "Dynamic Island", playing: false, currentTime: 0, duration: 0, volume: 0.8 };

function fmt(sec) {
  if (!isFinite(sec) || sec < 0) return "0:00";
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}

function render() {
  $("title").textContent = state.title;
  $("artist").textContent = state.artist;
  setArtwork($("art"), state.artwork);
  $("btn-play").textContent = state.playing ? "⏸" : "▶";
  document.body.classList.toggle("playing", !!state.playing);
  $("island").classList.toggle("playing", !!state.playing);
  const ratio = state.duration ? state.currentTime / state.duration : 0;
  $("progress-bar").style.width = `${ratio * 100}%`;
  $("time").textContent = `${fmt(state.currentTime)} / ${fmt(state.duration)}`;
  $("volume").value = state.volume ?? 0.8;
}

function send(action, extra = {}) {
  channel?.postMessage({ type: "command", action, ...extra });
}

$("island").addEventListener("click", (e) => {
  if (e.target.closest("button") || e.target.closest("input")) return;
  expanded = !expanded;
  $("island").classList.toggle("expanded", expanded);
  channel?.postMessage({ type: "island-expanded", expanded });
  // Di desktop, beri tahu Rust untuk mengubah ukuran window Island
  if (window.__TAURI_INTERNALS__) {
    import("@tauri-apps/api/core").then(({ invoke }) => {
      invoke("set_island_expanded", { expanded }).catch(() => {});
    });
  }
});
$("btn-play").addEventListener("click", () => send("toggle"));
$("btn-next").addEventListener("click", () => send("next"));
$("btn-prev").addEventListener("click", () => send("prev"));
$("volume").addEventListener("input", (e) => send("volume", { value: Number(e.target.value) }));

channel?.addEventListener("message", (ev) => {
  const d = ev.data || {};
  if (d.type === "state") { state = { ...state, ...d }; render(); }
  if (d.type === "lyric-line") $("lyric").textContent = d.text;
});

render();

channel?.postMessage({ type: "request-state" });
