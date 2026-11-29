// LRCLIB: lirik tersedia bergantung pada katalog; tidak menjamin setiap lagu.
const API = "https://lrclib.net/api";

export function parseSynced(text) {
  const lines = [];
  for (const raw of String(text || "").split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const lyric = raw.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim();
    for (const m of tags) {
      const time = Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3].padEnd(3, "0")) / 1000 : 0);
      if (lyric) lines.push({ time, text: lyric });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}
export function customLyrics(text) {
  return { synced: parseSynced(text), plain: String(text).split(/\r?\n/).filter(Boolean), source: "Lirik sendiri" };
}
function clean(s) {
  return String(s || "").replace(/\s*\([^)]*(official|lyrics?|audio|video|remaster|visualizer)[^)]*\)/gi, "")
    .replace(/\s*\[[^\]]*(official|lyrics?|audio|video|remaster|visualizer)[^\]]*\]/gi, "")
    .replace(/\s*[-–—]\s*(official|lyrics?|audio|video|remaster|visualizer).*$/i, "").trim();
}
function normal(s) { return clean(s).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim(); }
function similarity(a, b) {
  a = normal(a); b = normal(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const x = new Set(a.split(" ")), y = new Set(b.split(" "));
  const overlap = [...x].filter(w => y.has(w)).length;
  return 2 * overlap / (x.size + y.size);
}
async function json(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } finally { clearTimeout(timer); }
}
function convert(row) {
  return { synced: parseSynced(row.syncedLyrics), plain: String(row.plainLyrics || "").split(/\r?\n/).filter(Boolean), source: `LRCLIB · ${row.artistName || ""} — ${row.trackName || ""}` };
}
export async function fetchLyrics({ title, artist, duration }) {
  let track = clean(title), singer = clean(artist);
  // Video uploader sering bukan nama artis. Gunakan pola "artis - judul" jika ada.
  const parts = track.split(/\s+[-–—]\s+/);
  if (parts.length >= 2 && (!singer || /^(youtube|file lokal|unknown)$/i.test(singer) || /topic$/i.test(singer))) {
    singer = parts.shift(); track = parts.join(" - ");
  }
  singer = singer.replace(/\s*-?\s*topic$/i, "").trim();
  if (/^(youtube|file lokal|unknown)$/i.test(singer)) singer = "";
  if (!track) return null;
  if (singer && duration > 0) {
    try {
      const q = new URLSearchParams({ artist_name: singer, track_name: track, duration: String(Math.round(duration)) });
      const row = await json(`${API}/get?${q}`);
      if (row && (row.syncedLyrics || row.plainLyrics)) return convert(row);
    } catch {}
  }
  const queries = [];
  if (singer) queries.push(new URLSearchParams({ track_name: track, artist_name: singer }));
  queries.push(new URLSearchParams({ track_name: track }));
  for (const query of queries) {
    try {
      const data = await json(`${API}/search?${query}`);
      const candidates = (Array.isArray(data) ? data : []).filter(r => r.syncedLyrics || r.plainLyrics)
        .map(r => ({ r, title: similarity(track, r.trackName), artist: singer ? similarity(singer, r.artistName) : 0 }))
        .filter(x => x.title >= 0.6 && (!singer || x.artist >= 0.25))
        .sort((a, b) => (b.title * 2 + b.artist) - (a.title * 2 + a.artist));
      if (candidates.length) return convert(candidates[0].r);
    } catch {}
  }
  return null;
}
export function activeLineIndex(synced, currentTime) {
  let idx = -1;
  for (let i = 0; i < synced.length; i++) {
    if (synced[i].time <= currentTime) idx = i; else break;
  }
  return idx;
}
