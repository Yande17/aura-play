// lyrics.js — Lirik synced untuk SEMUA lagu via LRCLIB (gratis, tanpa API key)
// Docs: https://lrclib.net/docs
// Strategi: coba endpoint /api/get (butuh durasi) -> fallback /api/search -> plain lyrics.

const API = "https://lrclib.net/api";

function parseSynced(text) {
  // Format: [mm:ss.xx] baris lirik
  const lines = [];
  for (const raw of String(text || "").split("\n")) {
    const m = raw.match(/^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]\s*(.*)$/);
    if (!m) continue;
    const time = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3].padEnd(3, "0")) / 1000 : 0);
    const lyric = m[4].trim();
    if (lyric) lines.push({ time, text: lyric });
  }
  return lines.sort((a, b) => a.time - b.time);
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`LRCLIB ${res.status}`);
  return res.json();
}

function cleanTitle(title) {
  // "Judul - Remastered 2011" -> "Judul" agar pencarian lirik lebih akurat
  return String(title || "")
    .replace(/\s*[-–—]\s*(remastered|remaster|live|official.*|lyrics.*|audio).*$/i, "")
    .replace(/\s*\([^)]*(official|lyrics|audio|remaster)[^)]*\)\s*$/i, "")
    .trim();
}

/**
 * Ambil lirik untuk lagu.
 * @returns {{ synced: Array<{time:number,text:string}>, plain: string[], source: string } | null}
 */
export async function fetchLyrics({ title, artist, duration }) {
  const track = cleanTitle(title);
  const singer = String(artist || "").trim();

  // 1) Coba /api/get — paling akurat karena memakai durasi
  if (duration && duration > 0) {
    try {
      const params = new URLSearchParams({
        artist_name: singer || "Unknown",
        track_name: track,
        duration: String(Math.round(duration)),
      });
      const data = await fetchJson(`${API}/get?${params}`);
      if (data && (data.syncedLyrics || data.plainLyrics)) {
        return {
          synced: data.syncedLyrics ? parseSynced(data.syncedLyrics) : [],
          plain: data.plainLyrics ? data.plainLyrics.split("\n").filter(Boolean) : [],
          source: "LRCLIB • exact match",
        };
      }
    } catch { /* lanjut ke fallback */ }
  }

  // 2) Fallback /api/search — cari kandidat terbaik
  try {
    const params = new URLSearchParams({ track_name: track });
    if (singer) params.set("artist_name", singer);
    const data = await fetchJson(`${API}/search?${params}`);
    const results = Array.isArray(data) ? data : data?.results || [];
    // Pilih hasil yang artisnya paling mirip
    const pick =
      results.find((r) => (r.artistName || "").toLowerCase().includes(singer.toLowerCase()) && singer) ||
      results[0];
    if (pick && (pick.syncedLyrics || pick.plainLyrics)) {
      return {
        synced: pick.syncedLyrics ? parseSynced(pick.syncedLyrics) : [],
        plain: pick.plainLyrics ? pick.plainLyrics.split("\n").filter(Boolean) : [],
        source: `LRCLIB • ${pick.artistName || ""} — ${pick.trackName || ""}`,
      };
    }
  } catch { /* tidak ada lirik */ }

  return null;
}

/** Cari indeks baris aktif berdasarkan waktu putar saat ini. */
export function activeLineIndex(synced, currentTime) {
  let idx = -1;
  for (let i = 0; i < synced.length; i++) {
    if (synced[i].time <= currentTime) idx = i;
    else break;
  }
  return idx;
}
