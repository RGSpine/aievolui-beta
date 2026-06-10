#!/usr/bin/env bash
# Gera PNGs PWA em public/icons/ a partir do logo oficial (logo-light.png).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VENV="$ROOT/.venv-pwa"
SRC="${1:-$ROOT/public/logo-light.png}"
BG="#0f172a"

if [[ ! -d "$VENV" ]]; then
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q pillow
fi

if [[ ! -f "$SRC" ]]; then
  echo "Fonte não encontrada: $SRC" >&2
  exit 1
fi

"$VENV/bin/python" << PY
from PIL import Image
import os

src = """$SRC"""
out = "$ROOT/public/icons"
public_root = "$ROOT/public"
bg_hex = """$BG"""
os.makedirs(out, exist_ok=True)

def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))

logo = Image.open(src).convert("RGBA")
bbox = logo.getbbox()
if bbox:
    logo = logo.crop(bbox)

bg = hex_to_rgb(bg_hex)

def compose(size: int, padding_ratio: float) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), bg + (255,))
    pad = int(size * padding_ratio)
    inner = size - pad * 2
    lw, lh = logo.size
    scale = min(inner / lw, inner / lh)
    nw, nh = max(1, int(lw * scale)), max(1, int(lh * scale))
    resized = logo.resize((nw, nh), Image.Resampling.LANCZOS)
    x = (size - nw) // 2
    y = (size - nh) // 2
    canvas.paste(resized, (x, y), resized)
    return canvas

variants = [
    ("icon-128.png", 128, 0.12),
    ("icon-192.png", 192, 0.14),
    ("icon-256.png", 256, 0.14),
    ("icon-512.png", 512, 0.14),
    ("apple-touch-icon.png", 180, 0.12),
    # Maskable: ~80% safe zone (logo menor, mais margem)
    ("icon-maskable-512.png", 512, 0.22),
]

for name, size, pad in variants:
    compose(size, pad).convert("RGB").save(os.path.join(out, name), "PNG")
    print("✓", name)

# Windows usa ICO multi-tamanho para atalhos na área de trabalho
ico_sizes = [16, 32, 48, 256]
ico_images = [compose(s, 0.10 if s <= 32 else 0.14) for s in ico_sizes]
ico_path = os.path.join(public_root, "favicon.ico")
ico_images[0].save(
    ico_path,
    format="ICO",
    sizes=[(s, s) for s in ico_sizes],
    append_images=ico_images[1:],
)
print("✓ favicon.ico")

compose(512, 0.14).save(os.path.join(out, "icon-source.png"), "PNG")
print("✓ icon-source.png (preview)")
PY
