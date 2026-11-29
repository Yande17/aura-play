#!/usr/bin/env python3
"""Generate ikon AuraPlay (PNG + ICO) tanpa aset eksternal.
Jalankan: python scripts/generate-icons.py
Butuh: pip install Pillow
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src-tauri" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

def make_icon(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Background rounded square (dark)
    d.rounded_rectangle([0, 0, size, size], radius=int(size * 0.22), fill=(9, 9, 11, 255))
    # Gradient-ish accent bars (simulasi gradasi violet->cyan)
    bar_w = int(size * 0.09)
    gap = int(size * 0.07)
    total_w = bar_w * 4 + gap * 3
    x0 = (size - total_w) // 2
    heights = [0.28, 0.55, 0.75, 0.45]
    colors = [(139, 92, 246), (168, 85, 247), (217, 70, 239), (34, 211, 238)]
    for i, (h_frac, col) in enumerate(zip(heights, colors)):
        h = int(size * h_frac)
        x = x0 + i * (bar_w + gap)
        y = (size - h) // 2
        d.rounded_rectangle([x, y, x + bar_w, y + h], radius=bar_w // 2, fill=col + (255,))
    return img

for size in (32, 128, 256, 512):
    img = make_icon(size)
    img.save(OUT / f"{size}x{size}.png")
    print(f"  {size}x{size}.png")

# Ikon utama untuk Tauri
make_icon(512).save(OUT / "icon.png")
make_icon(256).save(OUT / "128x128@2x.png")
make_icon(512).save(OUT / "icon.ico", sizes=[(32, 32), (64, 64), (128, 128), (256, 256)])
print("  icon.png, icon.ico ✓")

# icon.icns hanya untuk macOS — buat placeholder PNG agar build Windows tidak gagal
make_icon(512).save(OUT / "icon.icns")
print("  icon.icns (placeholder) ✓")
print("Selesai. Ikon tersimpan di src-tauri/icons/")
