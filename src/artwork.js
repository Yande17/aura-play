// Cover pengganti untuk file lokal, demo, dan sumber tanpa gambar.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#302758"/><stop offset="1" stop-color="#172f3c"/></linearGradient></defs><rect width="320" height="320" rx="38" fill="url(#g)"/><circle cx="160" cy="160" r="94" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="2"/><circle cx="160" cy="160" r="70" fill="none" stroke="#fff" stroke-opacity=".10" stroke-width="2"/><path d="M174 94v112c0 17-14 28-30 28-13 0-23-8-23-19s10-20 24-20c5 0 10 1 14 3v-91l53-13v22z" fill="#d5ccff"/></svg>`;
export const PLACEHOLDER_ART = `data:image/svg+xml,${encodeURIComponent(svg)}`;
export function youtubeArt(id) {
  return /^[\w-]{11}$/.test(id || "") ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
}
export function artworkFor(track) {
  return track?.artwork || youtubeArt(track?.videoId) || PLACEHOLDER_ART;
}
export function setArtwork(img, url) {
  if (!img) return;
  img.onerror = () => { img.onerror = null; img.src = PLACEHOLDER_ART; };
  const next = url || PLACEHOLDER_ART;
  if (img.getAttribute("src") !== next) img.src = next;
}
