"""Generate the Wazifati AI icons (16/32/48/128), a 512 px brand mark and the 440x280 store promo tile with Pillow.

Mark: a rounded square (deep teal -> emerald, diagonal) with a bold geometric white "W" (wazifa = job) and a gold dot,
the "one click". Shapes are simple enough to stay crisp at 16 px.
"""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 1024
TEAL, EMERALD, GOLD, INK = (8, 94, 88), (16, 185, 129), (251, 191, 36), (15, 23, 42)


def gradient(size, a, b):
    g = Image.new("RGBA", (size, size))
    px = g.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)) + (255,)
    return g


def mark(size=S, small=False):
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    k = size / S
    pad = int((24 if small else 48) * k)
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([pad, pad, size - pad, size - pad], radius=int(230 * k), fill=255)
    im.paste(gradient(size, TEAL, EMERALD), (0, 0), mask)
    d = ImageDraw.Draw(im)
    w = int((128 if small else 104) * k)  # stroke width (thicker for the tiny sizes)
    pts = [(250, 330), (385, 735), (512, 450), (639, 735), (774, 330)]
    pts = [(int(x * k), int(y * k)) for x, y in pts]
    d.line(pts, fill=(255, 255, 255, 255), width=w, joint="curve")
    r = w // 2
    for x, y in (pts[0], pts[-1], pts[1], pts[3]):
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 255))
    gx, gy, gr = int(774 * k), int(196 * k), int((88 if small else 70) * k)
    d.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], fill=GOLD + (255,))
    return im


def main():
    out = os.path.join(ROOT, "extension", "icons")
    os.makedirs(out, exist_ok=True)
    big, small = mark(), mark(small=True)
    for n in (16, 32, 48, 128):
        src = small if n <= 32 else big
        src.resize((n, n), Image.LANCZOS).save(os.path.join(out, f"icon{n}.png"), optimize=True)
    os.makedirs(os.path.join(ROOT, "store"), exist_ok=True)
    big.resize((512, 512), Image.LANCZOS).save(os.path.join(ROOT, "store", "icon-512.png"), optimize=True)

    # Store promo tile 440x280
    tile = Image.new("RGB", (440, 280), (240, 250, 247))
    d = ImageDraw.Draw(tile)
    for y in range(280):  # soft vertical wash
        t = y / 279
        d.line([(0, y), (440, y)], fill=(int(240 - 8 * t), int(250 - 6 * t), int(247 - 4 * t)))
    m = big.resize((132, 132), Image.LANCZOS)
    tile.paste(m, (28, 74), m)
    noto = "/usr/share/fonts/truetype/noto/"
    lat_b = ImageFont.truetype(noto + "NotoSans-Bold.ttf", 34)
    lat = ImageFont.truetype(noto + "NotoSans-Regular.ttf", 15)
    ar_b = ImageFont.truetype(noto + "NotoSansArabic-Bold.ttf", 26)
    d.text((180, 70), "Wazifati AI", font=lat_b, fill=TEAL)
    d.text((180, 116), "وظيفتي", font=ar_b, fill=INK, direction="rtl", language="ar")
    d.text((180, 164), "One CV, one location, one click.", font=lat, fill=(30, 41, 59))
    d.text((180, 186), "Jobs in Saudi Arabia & the GCC", font=lat, fill=(71, 85, 105))
    tile.save(os.path.join(ROOT, "store", "promo-small-440x280.png"))
    print("icons ok")


if __name__ == "__main__":
    main()
