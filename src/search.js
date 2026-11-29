// search.js — Pencarian lagu "apa pun" tanpa API key
//
// Desktop (Tauri): memakai yt-dlp via Rust command `search_youtube` + `resolve_youtube_audio`
//                  -> streaming audio langsung dari YouTube, tanpa iklan di aplikasi.
// Browser (preview): memakai iTunes Search API untuk metadata + audio demo publik,
//                    supaya UI bisa dicoba langsung tanpa install apa pun.

import { youtubeArt } from "./artwork.js";

const DEMO_TRACKS = [
  { id: "demo-1", title: "Midnight Drive (Demo)", artist: "AuraPlay Demo", artwork: "", source: "demo", url: "https://www.soundhelix.com/examples/audio/SoundHelix-Song-1.mp3" },
  { id: "demo-2", title: "Neon Skyline (Demo)", artist: "AuraPlay Demo", artwork: "", source: "demo", url: "https://www.soundhelix.com/examples/audio/SoundHelix-Song-2.mp3" },
  { id: "demo-3", title: "Ocean Eyes (Demo)", artist: "AuraPlay Demo", artwork: "", source: "demo", url: "https://www.soundhelix.com/examples/audio/SoundHelix-Song-3.mp3" },
  { id: "demo-4", title: "Golden Hour (Demo)", artist: "AuraPlay Demo", artwork: "", source: "demo", url: "https://www.soundhelix.com/examples/audio/SoundHelix-Song-4.mp3" },
];

export function isTauri() {
  return !!(window.__TAURI_INTERNALS__ || window.__TAURI__);
}

async function tauriInvoke(cmd, args) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke(cmd, args);
}

export function uid(prefix = "id") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isYouTubeUrl(text) {
  return /(youtube\.com|youtu\.be)/i.test(text || "");
}

export function extractVideoId(text) {
  const m = String(text).match(/(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/** Cari lagu. Mengembalikan array track: {id,title,artist,artwork,source,videoId,query} */
export async function searchSongs(query) {
  const q = String(query || "").trim();
  if (!q) return [];

  // Link YouTube langsung
  const vid = extractVideoId(q);
  if (vid) {
    return [{ id: `yt-${vid}`, title: q, artist: "YouTube", artwork: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, source: "youtube", videoId: vid, query: vid }];
  }

  // Desktop: cari via yt-dlp (YouTube asli)
  if (isTauri()) {
    try {
      const results = await tauriInvoke("search_youtube", { query: q });
      if (Array.isArray(results) && results.length) {
        return results.map((r) => ({
          id: `yt-${r.id}`,
          title: r.title || q,
          artist: r.uploader || r.channel || "YouTube",
          artwork: r.thumbnail || youtubeArt(r.id),
          source: "youtube",
          videoId: r.id || r.videoId || null,
          duration: r.duration || 0,
          query: `${r.uploader || ""} - ${r.title || q}`,
        }));
      }
    } catch (e) {
      throw new Error(`Pencarian YouTube gagal: ${String(e)}`);
    }
    return [];
  }

  // Fallback / Browser: iTunes Search API (gratis, tanpa key)
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=12&country=ID`;
    const res = await fetch(url);
    const data = await res.json();
    const results = (data.results || []).map((r) => ({
      id: uid("itunes"),
      title: r.trackName,
      artist: r.artistName,
      artwork: (r.artworkUrl100 || "").replace("100x100", "600x600"),
      source: "itunes",
      duration: r.trackTimeMillis ? Math.round(r.trackTimeMillis / 1000) : 0,
      query: `${r.artistName} - ${r.trackName}`,
    }));
    if (results.length) return results;
  } catch (e) {
    console.warn("[search] iTunes gagal:", e);
  }

  // Terakhir: demo tracks (agar preview tetap bisa dicoba offline-ish)
  return DEMO_TRACKS.filter((t) => (t.title + t.artist).toLowerCase().includes(q.toLowerCase().split(" ")[0])).concat(DEMO_TRACKS.slice(0, 2));
}

/**
 * Resolve URL audio yang bisa diputar <audio>.
 * - local  -> objectURL (sudah disiapkan pemanggil)
 * - demo   -> url langsung
 * - youtube/itunes -> di desktop via yt-dlp; di browser via demo fallback
 */
export async function resolveAudioUrl(track) {
  if (track.source === "local") return track.objectUrl || track.url;
  if (track.source === "demo") return track.url;
  if (track.url && track.source !== "youtube") return track.url;

  if (isTauri()) {
    const resolved = await tauriInvoke("resolve_youtube_audio", {
      query: track.videoId || track.query || `${track.artist} - ${track.title}`,
    });
    // Rust mengembalikan { url, title, artist, duration, thumbnail }
    if (typeof resolved === "string") return resolved;
    if (resolved?.url) {
      track.title = resolved.title || track.title;
      track.artist = resolved.artist || track.artist;
      track.duration = resolved.duration || track.duration;
      track.artwork = resolved.thumbnail || track.artwork || youtubeArt(track.videoId);
      return resolved.url;
    }
  }

  // Browser preview: pakai demo audio bergiliran supaya alur putar bisa dites
  const idx = Math.abs([...String(track.id)].reduce((a, c) => a + c.charCodeAt(0), 0)) % DEMO_TRACKS.length;
  return DEMO_TRACKS[idx].url;
}

export { DEMO_TRACKS };
