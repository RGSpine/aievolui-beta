#!/usr/bin/env bash
# Gera public/og-image.png (1200×630) para Open Graph / WhatsApp link preview.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VENV="$ROOT/.venv-pwa"
LOGO="${1:-$ROOT/public/logo-dark.png}"
OUT="$ROOT/public/og-image.png"

if [[ ! -d "$VENV" ]]; then
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install -q pillow
fi

if [[ ! -f "$LOGO" ]]; then
  echo "Logo não encontrado: $LOGO" >&2
  exit 1
fi

"$VENV/bin/python" << PY
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os

logo_path = """$LOGO"""
out_path = """$OUT"""
W, H = 1200, 630

# Tokens Clinical Calm (dark landing)
BG_TOP = (12, 18, 34)       # #0c1222
BG_BOTTOM = (17, 24, 39)    # #111827
PRIMARY = (59, 130, 246)    # #3b82f6
ACCENT = (20, 184, 166)     # #14b8a6
TEXT = (241, 245, 249)      # #f1f5f9
MUTED = (148, 163, 184)     # #94a3b8

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

canvas = Image.new("RGBA", (W, H))
draw = ImageDraw.Draw(canvas)

for y in range(H):
    t = y / max(H - 1, 1)
    color = lerp(BG_TOP, BG_BOTTOM, t)
    draw.line([(0, y), (W, y)], fill=color + (255,))

# Glow sutil (hero landing dark: primary/20)
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
gdraw = ImageDraw.Draw(glow)
gdraw.ellipse([W * 0.15, -H * 0.35, W * 0.95, H * 0.85], fill=PRIMARY + (38,))
glow = glow.filter(ImageFilter.GaussianBlur(radius=90))
canvas = Image.alpha_composite(canvas.convert("RGBA"), glow)

draw = ImageDraw.Draw(canvas)
draw.rectangle([0, 0, 6, H], fill=PRIMARY + (255,))

logo = Image.open(logo_path).convert("RGBA")
bbox = logo.getbbox()
if bbox:
    logo = logo.crop(bbox)

logo_h = 168
scale = logo_h / logo.height
logo_w = max(1, int(logo.width * scale))
logo = logo.resize((logo_w, logo_h), Image.Resampling.LANCZOS)

font_candidates_bold = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
]
font_candidates_reg = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/TTF/DejaVuSans.ttf",
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/Library/Fonts/Arial.ttf",
]

def load_font(candidates, size):
    for path in candidates:
        if os.path.isfile(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()

title_font = load_font(font_candidates_bold, 72)
subtitle_font = load_font(font_candidates_reg, 34)

title = "AI.Evolui"
subtitle = "Prontuário eletrônico com IA para profissionais de saúde"

title_bbox = draw.textbbox((0, 0), title, font=title_font)
title_w = title_bbox[2] - title_bbox[0]
title_h = title_bbox[3] - title_bbox[1]

sub_lines = []
words = subtitle.split()
line = ""
for word in words:
    test = (line + " " + word).strip()
    tb = draw.textbbox((0, 0), test, font=subtitle_font)
    if tb[2] - tb[0] > 620 and line:
        sub_lines.append(line)
        line = word
    else:
        line = test
if line:
    sub_lines.append(line)

sub_heights = []
sub_widths = []
for ln in sub_lines:
    tb = draw.textbbox((0, 0), ln, font=subtitle_font)
    sub_widths.append(tb[2] - tb[0])
    sub_heights.append(tb[3] - tb[1])

gap_logo_text = 48
content_w = logo_w + gap_logo_text + max(title_w, max(sub_widths or [0]))
content_h = logo_h
start_x = (W - content_w) // 2
logo_x = start_x
logo_y = (H - logo_h) // 2
text_x = logo_x + logo_w + gap_logo_text

text_block_h = title_h + 16 + sum(sub_heights) + max(0, len(sub_lines) - 1) * 8
text_y = (H - text_block_h) // 2

canvas.paste(logo, (logo_x, logo_y), logo)
draw.text((text_x, text_y), title, font=title_font, fill=TEXT + (255,))

y = text_y + title_h + 16
for i, ln in enumerate(sub_lines):
    draw.text((text_x, y), ln, font=subtitle_font, fill=MUTED + (255,))
    y += sub_heights[i] + 8

canvas.convert("RGB").save(out_path, "PNG", optimize=True)
print("✓", out_path, f"({W}x{H})")
PY
