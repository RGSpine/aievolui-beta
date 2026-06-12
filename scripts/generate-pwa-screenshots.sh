#!/usr/bin/env bash
# Gera screenshots do manifest PWA a partir dos assets da landing.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VENV="$ROOT/.venv-pwa"
OUT="$ROOT/public/icons/screenshots"
BG="#0f172a"

if [[ ! -d "$VENV" ]]; then
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q pillow
fi

mkdir -p "$OUT"

"$VENV/bin/python" << PY
from PIL import Image
import os

root = """$ROOT"""
out = """$OUT"""
bg_hex = """$BG"""

def hex_to_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))

bg = hex_to_rgb(bg_hex)

def fit_canvas(src_path: str, canvas_w: int, canvas_h: int, out_name: str, label: str) -> None:
    if not os.path.isfile(src_path):
        print("⚠ ignorado (não encontrado):", src_path)
        return
    img = Image.open(src_path).convert("RGBA")
    canvas = Image.new("RGBA", (canvas_w, canvas_h), bg + (255,))
    scale = min((canvas_w - 48) / img.width, (canvas_h - 48) / img.height)
    nw, nh = max(1, int(img.width * scale)), max(1, int(img.height * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    x = (canvas_w - nw) // 2
    y = (canvas_h - nh) // 2
    canvas.paste(resized, (x, y), resized)
    path = os.path.join(out, out_name)
    canvas.convert("RGB").save(path, "PNG", optimize=True)
    print("✓", out_name, f"({canvas_w}x{canvas_h})", "←", label)

# Portrait — rich install UI (Android / Chrome)
fit_canvas(
    os.path.join(root, "public/images/landing/screenshots/dark/3- gravando dark.png"),
    1080, 1920, "narrow-recording.png", "gravando",
)
fit_canvas(
    os.path.join(root, "public/images/landing/screenshots/dark/13 gerar evolução dark.png"),
    1080, 1920, "narrow-dashboard.png", "dashboard",
)

# Landscape — desktop install dialog
fit_canvas(
    os.path.join(root, "public/images/landing/screenshots/dark/15 pág do paciente dark.png"),
    1280, 720, "wide-patient.png", "paciente",
)
PY
