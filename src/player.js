// player.js — Mesin pemutar: antrean, putar/jeda, shuffle/repeat, progress, volume
// Komunikasi antar-window (main <-> Dynamic Island) memakai BroadcastChannel,
// sehingga bekerja sama baik di browser maupun di Tauri (2 webview terpisah).
import { resolveAudioUrl } from "./search.js";
import { artworkFor } from "./artwork.js";

export const channel = ("BroadcastChannel" in window) ? new BroadcastChannel("auraplay") : null;

export function broadcast(type, payload = {}) {
  try { channel?.postMessage({ type, ...payload }); } catch {}
}

export function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export class Player {
  constructor(audioEl, { onState, onTrackChange, onQueueChange } = {}) {
    this.audio = audioEl;
    this.queue = [];
    this.index = -1;
    this.shuffle = false;
    this.repeat = "off"; // off | all | one
    this.onState = onState || (() => {});
    this.onTrackChange = onTrackChange || (() => {});
    this.onQueueChange = onQueueChange || (() => {});
    this._playRequest = 0;

    this.audio.addEventListener("ended", () => this._onEnded());
    this.audio.addEventListener("timeupdate", () => this._emit());
    this.audio.addEventListener("loadedmetadata", () => this._emit());
    this.audio.addEventListener("play", () => this._emit());
    this.audio.addEventListener("pause", () => this._emit());
    this.audio.addEventListener("error", () => {
      if (this.audio.src) this.onState({ error: "Gagal memutar audio. Cek koneksi / yt-dlp." });
    });
  }

  get current() { return this.index >= 0 ? this.queue[this.index] : null; }
  get playing() { return !this.audio.paused && !this.audio.ended; }

  setQueue(tracks, startIndex = 0) {
    this.queue = [...tracks];
    this.index = startIndex;
    this.onQueueChange(this.queue, this.index);
    if (this.queue.length) this.playAt(startIndex);
  }

  enqueue(track) {
    this.queue.push(track);
    this.onQueueChange(this.queue, this.index);
    if (this.index === -1) this.playAt(0);
  }

  async playAt(index) {
    if (index < 0 || index >= this.queue.length) return;
    this.index = index;
    const track = this.queue[index];
    this.audio.pause();
    this.onQueueChange(this.queue, this.index);
    this.onTrackChange(track);
    this._emit();

    const request = ++this._playRequest;
    try {
      const before = `${track.title}|${track.artist}|${track.duration || 0}`;
      const url = await resolveAudioUrl(track);
      if (request !== this._playRequest) return; // user sudah pindah lagu
      if (`${track.title}|${track.artist}|${track.duration || 0}` !== before) this.onTrackChange(track);
      this.audio.src = url;
      await this.audio.play();
    } catch (e) {
      console.error(e);
      if (request === this._playRequest) this.onState({ error: `Tidak bisa memutar "${track.title}". Pastikan sumber dan koneksi tersedia.` });
    }
  }

  toggle() {
    if (!this.current) { if (this.queue.length) this.playAt(0); return; }
    if (this.playing) this.audio.pause();
    else this.audio.play().catch(() => {});
  }

  next(auto = false) {
    if (!this.queue.length) return;
    if (this.repeat === "one" && auto) { this.audio.currentTime = 0; this.audio.play(); return; }
    let n;
    if (this.shuffle && this.queue.length > 1) {
      do { n = Math.floor(Math.random() * this.queue.length); } while (n === this.index);
    } else {
      n = this.index + 1;
      if (n >= this.queue.length) {
        if (this.repeat === "all" || !auto) n = 0;
        else return;
      }
    }
    this.playAt(n);
  }

  prev() {
    if (this.audio.currentTime > 3) { this.audio.currentTime = 0; return; }
    this.playAt(this.index - 1 >= 0 ? this.index - 1 : 0);
  }

  seek(ratio) {
    if (this.audio.duration) this.audio.currentTime = ratio * this.audio.duration;
  }

  setVolume(v) { this.audio.volume = Math.min(1, Math.max(0, v)); this._emit(); }

  _onEnded() { this.next(true); }

  _emit() {
    const t = this.current;
    const state = {
      title: t?.title || "AuraPlay",
      artist: t?.artist || "Pilih lagu untuk mulai",
      artwork: artworkFor(t),
      playing: this.playing,
      currentTime: this.audio.currentTime || 0,
      duration: this.audio.duration || t?.duration || 0,
      volume: this.audio.volume,
      shuffle: this.shuffle,
      repeat: this.repeat,
      hasTrack: !!t,
    };
    this.onState(state);
    broadcast("state", state);
  }
}
