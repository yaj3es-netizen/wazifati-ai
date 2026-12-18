"""Wazifati AI toolbar/store icons, drawn from scratch (no third-party artwork).

Mark: deep-green rounded square, a white briefcase (job) with a gold clasp, and a small gold four-point sparkle for "AI". Each size is rendered at 8x and downsampled; 16 px drops the sparkle so
the briefcase stays crisp. Run: python3 tools/make_icons.py
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
EXT = ROOT / "extension"
TOP, BOTTOM = (14, 128, 93), (8, 88, 64)      # gradient of the brand green (#0b6b4e family)
GOLD = (232, 182, 72)
WHITE = (255, 255, 255)


def gradient(size, top=TOP, bottom=BOTTOM):
    g = Image.new("RGB", (1, size))
    for y in range(size):
        t = y / max(1, size - 1)
        g.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    return g.resize((size, size))


def sparkle(draw, cx, cy, r, fill):
    k = r * 0.28
    pts = [(cx, cy - r), (cx + k, cy - k), (cx + r, cy), (cx + k, cy + k), (cx, cy + r), (cx - k, cy + k), (cx - r, cy), (cx - k, cy - k)]
    draw.polygon(pts, fill=fill)


def mark(px, with_sparkle=True, pad_ratio=0.0):
    S = px * 8
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    pad = round(S * pad_ratio)
    inner = S - 2 * pad
    radius = round(inner * 0.24)
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([pad, pad, pad + inner - 1, pad + inner - 1], radius=radius, fill=255)
    bg = gradient(S).convert("RGBA")
    img.paste(bg, (0, 0), mask)
    d = ImageDraw.Draw(img)
    # briefcase (white) – reads as "job" at every size
    u = inner / 100.0
    ox, oy = pad + (2 * u if with_sparkle else 0), pad + (4 * u if with_sparkle else 0)
    small = px <= 16
    bw, bh = (70 if small else 62) * u, (48 if small else 42) * u
    bx = ox + (100 * u - bw) / 2 + (0 if small else 4 * u)
    by = oy + (100 * u - bh) / 2 + (8 if small else 9) * u
    hw, hh, ht = bw * 0.40, (14 if small else 12) * u, (8 if small else 6.5) * u
    hx = bx + (bw - hw) / 2
    d.rounded_rectangle([hx, by - hh, hx + hw, by + ht], radius=ht * 1.1, outline=WHITE, width=round(ht))
    d.rounded_rectangle([bx, by, bx + bw, by + bh], radius=(9 if small else 10) * u, fill=WHITE)
    if not small:
        band_y = by + bh * 0.42
        d.rectangle([bx, band_y, bx + bw, band_y + 3.2 * u], fill=BOTTOM)
        cw, ch = 11 * u, 9 * u
        d.rounded_rectangle([bx + bw / 2 - cw / 2, band_y - ch / 2 + 1.6 * u, bx + bw / 2 + cw / 2, band_y + ch / 2 + 1.6 * u], radius=2.4 * u, fill=GOLD)
    if with_sparkle:
        sparkle(d, pad + inner * 0.24, pad + inner * 0.24, inner * 0.12, GOLD)
    return img.resize((px, px), Image.LANCZOS)


if __name__ == "__main__":
    (EXT / "icons").mkdir(exist_ok=True)
    for px in (16, 32, 48, 128):
        mark(px, with_sparkle=px >= 32).save(EXT / "icons" / f"icon{px}.png", optimize=True)
    mark(512).save(ROOT / "store" / "icon-512.png", optimize=True)
    print("icons written (promo tile: node tools/store-images.mjs)")
