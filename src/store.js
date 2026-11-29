// store.js — Penyimpanan lokal (favorit, riwayat, pengaturan) via localStorage
const KEYS = {
  favorites: "auraplay:favorites",
  history: "auraplay:history",
  settings: "auraplay:settings",
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export const store = {
  getFavorites: () => read(KEYS.favorites, []),
  setFavorites: (list) => write(KEYS.favorites, list),
  isFavorite: (id) => store.getFavorites().some((f) => f.id === id),
  toggleFavorite(track) {
    let list = store.getFavorites();
    if (list.some((f) => f.id === track.id)) {
      list = list.filter((f) => f.id !== track.id);
    } else {
      list.unshift({ id: track.id, title: track.title, artist: track.artist, artwork: track.artwork, source: track.source, videoId: track.videoId || null, query: track.query || null, url: track.source === "demo" ? track.url : null });
    }
    store.setFavorites(list);
    return list;
  },
  getHistory: () => read(KEYS.history, []),
  addHistory(track) {
    let list = store.getHistory().filter((h) => h.id !== track.id);
    list.unshift({ id: track.id, title: track.title, artist: track.artist, artwork: track.artwork, source: track.source, videoId: track.videoId || null, query: track.query || null, url: track.source === "demo" ? track.url : null, playedAt: Date.now() });
    list = list.slice(0, 50);
    write(KEYS.history, list);
    return list;
  },
  clearHistory: () => write(KEYS.history, []),
  getSettings: () => read(KEYS.settings, { volume: 0.8, shuffle: false, repeat: "off", islandEnabled: true, theme: "dark", accent: "violet" }),
  setSettings: (s) => write(KEYS.settings, s),
};
