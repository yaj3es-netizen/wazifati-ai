"""Compose the five 1280x800 Chrome Web Store screenshots for Wazifati AI.

Inputs (store/screenshots/raw/): v2-*.png from tests/e2e-v2.mjs (recorded data), raw/live/v2-*.png from
`E2E_LIVE=1 node tests/e2e-v2.mjs` (real public job feeds – preferred for the results list when present),
v11-*.png from tests/e2e-v11.mjs and form-filled.png from tools/screenshots.mjs.
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "store", "screenshots", "raw")
OUT = os.path.join(ROOT, "store", "screenshots")
NOTO = "/usr/share/fonts/truetype/noto/"
B, R, AB = NOTO + "NotoSans-Bold.ttf", NOTO + "NotoSans-Regular.ttf", NOTO + "NotoSansArabic-Bold.ttf"
W, H = 1280, 800
TEAL, INK, SLATE = (8, 94, 88), (15, 23, 42), (51, 65, 85)


def raw(name, prefer_live=False):
    live = os.path.join(RAW, "live", name + ".png")
    p = live if prefer_live and os.path.exists(live) else os.path.join(RAW, name + ".png")
    return Image.open(p).convert("RGB")


def bg():
    im = Image.new("RGB", (W, H))
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(238 - 14 * t), int(248 - 8 * t), int(245 - 6 * t)))
    return im


def fit_h(im, h):
    return im.resize((int(im.width * h / im.height), h), Image.LANCZOS)


def fit_w(im, w):
    return im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)


def shadow_paste(base, im, x, y, r=16):
    sh = Image.new("RGBA", (im.width + 40, im.height + 40), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([20, 26, im.width + 20, im.height + 22], r + 2, fill=(15, 23, 42, 38))
    base.paste(sh, (x - 20, y - 20), sh)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    base.paste(im, (x, y), mask)


def caption(im, title, sub, ar=None):
    d = ImageDraw.Draw(im)
    d.text((48, 26), title, font=ImageFont.truetype(B, 36), fill=TEAL)
    d.text((48, 78), sub, font=ImageFont.truetype(R, 20), fill=SLATE)
    if ar:
        d.text((W - 48, 30), ar, font=ImageFont.truetype(AB, 30), fill=INK, direction="rtl", language="ar", anchor="ra")


def row(im, panels, top=128, h=650, gap=28):
    ps = [fit_h(p, h) for p in panels]
    x = (W - sum(p.width for p in ps) - gap * (len(ps) - 1)) // 2
    for p in ps:
        shadow_paste(im, p, x, top)
        x += p.width + gap


def save(im, n):
    p = os.path.join(OUT, f"store-{n}.png")
    im.save(p, optimize=True)
    assert Image.open(p).size == (W, H)
    print(os.path.relpath(p, ROOT))


# 1 – the promise
im = bg()
caption(im, "One CV, one location, one click", "Reads your CV on your device, builds Arabic + English job titles, ranks live jobs for your city.", "سيرة واحدة، مدينة واحدة، ضغطة واحدة")
row(im, [raw("v2-en-1-first-run"), raw("v2-en-2-results", prefer_live=True), raw("v2-ar-1-first-run")])
save(im, 1)

# 2 – dashboard (English)
im = bg()
caption(im, "Your job search at a glance", "Pipeline by status, follow-ups due, applications per week, top matches, answer bank, export/import.")
dash = raw("v2-en-4-dashboard")
dash = fit_w(dash.crop((0, 0, dash.width, min(dash.height, int(dash.width * 0.66)))), 1160)
shadow_paste(im, dash.crop((0, 0, dash.width, min(dash.height, 640))), 60, 132)
save(im, 2)

# 3 – Arabic first (dark dashboard + Arabic home)
im = bg()
caption(im, "Arabic first – light and dark", "Full right-to-left Arabic interface, Arabic CV parsing and Arabic templates.", "بالعربية أولًا")
dark = raw("v2-ar-4-dashboard-dark")
dark = fit_w(dark.crop((0, 0, dark.width, int(dark.width * 0.62))), 820)
shadow_paste(im, dark.crop((0, 0, dark.width, min(dark.height, 640))), 40, 132)
shadow_paste(im, fit_h(raw("v2-ar-3-home"), 640), 900, 132)
save(im, 3)

# 4 – fill any application form
im = bg()
caption(im, "Fill application forms – you press Submit", "Greenhouse, Lever, Workday, SmartRecruiters, Google Forms, Microsoft Forms and more. Never submits for you.")
form = raw("form-filled")
f = fit_h(form, 640)
shadow_paste(im, f.crop((0, 0, min(f.width, 700), 640)), 80, 132)
shadow_paste(im, fit_h(raw("v2-en-3-home"), 640), 860, 132)
save(im, 4)

# 5 – apply kit, answers, free AI
im = bg()
caption(im, "Apply kit, answer bank, free AI", "Cover letter + screening answers + follow-up email · your answers reused in Arabic and English · optional free AI.")
row(im, [raw("v11-ar-kit"), raw("v11-ar-answers"), raw("v11-ar-settings-ai")])
save(im, 5)
