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
TEAL, INK, SLATE = (13, 122, 109), (17, 20, 24), (86, 93, 104)


def raw(name, prefer_live=False):
    live = os.path.join(RAW, "live", name + ".png")
    p = live if prefer_live and os.path.exists(live) else os.path.join(RAW, name + ".png")
    return Image.open(p).convert("RGB")


def bg():
    # calm, neutral canvas (v2.1 design system: neutral greys, one accent)
    return Image.new("RGB", (W, H), (243, 244, 246))


def fit_h(im, h):
    return im.resize((int(im.width * h / im.height), h), Image.LANCZOS)


def fit_w(im, w):
    return im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)


def shadow_paste(base, im, x, y, r=16):
    sh = Image.new("RGBA", (im.width + 40, im.height + 40), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle([20, 24, im.width + 20, im.height + 22], r + 2, fill=(17, 20, 24, 26))
    base.paste(sh, (x - 20, y - 20), sh)
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    base.paste(im, (x, y), mask)


def caption(im, title, sub, ar=None):
    d = ImageDraw.Draw(im)
    d.text((48, 34), title, font=ImageFont.truetype(B, 34), fill=INK)
    d.text((48, 84), sub, font=ImageFont.truetype(R, 19), fill=SLATE)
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


def top(name, h=860):
    im = raw(name)
    return im.crop((0, 0, im.width, min(im.height, h)))


# 1 – jobs in your city (EN light, AR dark)
im = bg()
caption(im, "Jobs in your city", "Company sites, LinkedIn, remote boards and hiring posts. Your CV stays on your device.", "وظائف في مدينتك")
row(im, [top("v22-en-1-first-run"), top("v22-en-3c-results-nearby"), top("v22-ar-3-results")])
save(im, 1)

# 2 – the job page: keyword match, interview prep
im = bg()
caption(im, "See how you match", "Skills you have, skills you are missing, and questions to prepare.", "تطابق المهارات")
row(im, [top("v22-en-4-job"), top("v22-en-4b-prep"), top("v22-ar-4-job")])
save(im, 2)

# 3 – tracking
im = bg()
caption(im, "Track every application", "Pipeline, follow-ups and weekly progress.", "تابع طلباتك")
row(im, [top("v22-en-8-dashboard"), top("v22-ar-8-dashboard"), top("v22-en-6-settings")])
save(im, 3)

# 4 – sending with a confirm step
im = bg()
caption(im, "Send from your own Gmail or WhatsApp", "Your CV attached. Nothing goes out until you confirm.", "أرسل بعد التأكيد")
row(im, [top("v22-en-7-messages"), top("v22-en-5-gmail-confirm"), top("v22-ar-5-gmail-confirm")])
save(im, 4)

# 5 – fill any application form
im = bg()
caption(im, "Fill the form. You press Submit.", "Greenhouse, Lever, Workday, SmartRecruiters, Google and Microsoft Forms.")
form = raw("form-filled")
f = fit_h(form, 640)
shadow_paste(im, f.crop((0, 0, min(f.width, 700), 640)), 80, 132)
shadow_paste(im, fit_h(top("v22-en-2b-tour-last"), 640), 860, 132)
save(im, 5)
