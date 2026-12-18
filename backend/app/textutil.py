"""Arabic/English text helpers: normalisation, Saudi/GCC phone numbers, Hijri/Gregorian dates."""
from __future__ import annotations

import datetime as dt
import math
import re
import unicodedata
from functools import lru_cache

AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
ARABIC_RE = re.compile(r"[\u0600-\u06FF]")


def has_arabic(s: str | None) -> bool:
    return bool(ARABIC_RE.search(s or ""))


def normalize_text(text: str | None) -> str:
    t = unicodedata.normalize("NFKC", text or "").translate(AR_DIGITS)
    t = re.sub(r"[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u0640]", "", t)
    t = t.replace("\r\n", "\n").replace("\r", "\n")
    t = re.sub(r"[\t\f\v\u00A0]+", " ", t)
    t = re.sub(r" {2,}", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def normalize_arabic(s: str | None) -> str:
    s = re.sub(r"[\u064B-\u065F\u0670]", "", s or "")
    return (s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ٱ", "ا")
             .replace("ى", "ي").replace("ة", "ه").replace("ؤ", "و").replace("ئ", "ي"))


def norm(s: str | None) -> str:
    """Lower-case, Arabic-normalised, punctuation-collapsed key for matching."""
    t = normalize_arabic(normalize_text(s).lower())
    t = re.sub(r"[^\w\u0600-\u06FF+#.& ]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def tokens(s: str | None) -> list[str]:
    return [w for w in re.split(r"[^\w\u0600-\u06FF+#]+", norm(s)) if len(w) > 1]


@lru_cache(maxsize=20000)
def _term_pattern(term: str):
    t = norm(term)
    if not t:
        return None
    if re.fullmatch(r"[a-z0-9 .+#&]+", t):
        return re.compile(rf"(^|[^a-z0-9]){re.escape(t)}($|[^a-z0-9])")
    return t   # Arabic: substring (attached prefixes like ال/و/ب are common)


def contains_term(hay_norm: str, term: str) -> bool:
    p = _term_pattern(term)
    if p is None:
        return False
    return (p in hay_norm) if isinstance(p, str) else p.search(hay_norm) is not None


# ---------------------------------------------------------------- phones
GCC_CODES = {"966": "sa", "971": "ae", "974": "qa", "965": "kw", "973": "bh", "968": "om"}


def normalize_phone(raw: str | None, default_cc: str = "966") -> str | None:
    """Return E.164 (+9665XXXXXXXX) or None. Handles 05…, 5…, 009665…, Arabic digits, spaces."""
    if not raw:
        return None
    d = re.sub(r"[^\d+]", "", str(raw).translate(AR_DIGITS))
    if d.startswith("00"):
        d = "+" + d[2:]
    bare = d.lstrip("+")
    if d.startswith("+"):
        return "+" + bare if 8 <= len(bare) <= 15 else None
    if re.fullmatch(r"05\d{8}", bare):
        return "+966" + bare[1:]
    if re.fullmatch(r"5\d{8}", bare) and default_cc == "966":
        return "+966" + bare
    if re.fullmatch(r"9665\d{8}", bare):
        return "+" + bare
    for cc in GCC_CODES:
        if bare.startswith(cc) and 10 <= len(bare) <= 12:
            return "+" + bare
    if re.fullmatch(r"0\d{8,9}", bare) and default_cc:
        return "+" + default_cc + bare[1:]
    return None


def is_saudi_mobile(e164: str | None) -> bool:
    return bool(e164 and re.fullmatch(r"\+9665\d{8}", e164))


# ---------------------------------------------------------------- dates (Gregorian + Hijri)
HIJRI_MONTHS = {
    "محرم": 1, "صفر": 2, "ربيع الاول": 3, "ربيع الأول": 3, "ربيع الثاني": 4, "ربيع الآخر": 4, "ربيع الاخر": 4,
    "جمادى الاولى": 5, "جمادى الأولى": 5, "جمادى الاخرة": 6, "جمادى الآخرة": 6, "جمادى الثانية": 6,
    "رجب": 7, "شعبان": 8, "رمضان": 9, "شوال": 10, "ذو القعدة": 11, "ذي القعدة": 11, "ذو الحجة": 12, "ذي الحجة": 12,
}
G_MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}
G_MONTHS_AR = {"يناير": 1, "فبراير": 2, "مارس": 3, "ابريل": 4, "أبريل": 4, "مايو": 5, "يونيو": 6, "يوليو": 7,
               "اغسطس": 8, "أغسطس": 8, "سبتمبر": 9, "اكتوبر": 10, "أكتوبر": 10, "نوفمبر": 11, "ديسمبر": 12}


def hijri_to_gregorian(y: int, m: int = 1, d: int = 1) -> dt.date | None:
    try:
        from hijridate import Hijri
        return Hijri(y, m, d).to_gregorian()
    except Exception:
        # arithmetic approximation outside the Umm al-Qura table range
        try:
            return dt.date(int(y * 0.970224 + 621.5774), max(1, min(12, m)), 1)
        except ValueError:
            return None


def year_to_gregorian(y: int) -> int:
    """1440 -> 2018/2019 etc. Years 1300-1500 are treated as Hijri."""
    if 1300 <= y <= 1500:
        g = hijri_to_gregorian(y, 1, 1)
        return g.year if g else y
    return y


def parse_date(s: str | None) -> dt.date | None:
    """Best-effort: '2024-05-01', '05/2023', 'May 2021', 'مايو 2022', '1444/09/15 هـ', 'رمضان 1445'."""
    if not s:
        return None
    t = normalize_text(s).lower()
    is_hijri = bool(re.search(r"هـ|ه\b|\bh\b|hijri|هجري", t))
    m = re.search(r"(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?", t)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3) or 1)
        if is_hijri or 1300 <= y <= 1500:
            return hijri_to_gregorian(y, mo, d)
        try:
            return dt.date(y, mo, d)
        except ValueError:
            return None
    m = re.search(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", t)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if is_hijri or 1300 <= y <= 1500:
            return hijri_to_gregorian(y, mo, d)
        try:
            return dt.date(y, mo, d)
        except ValueError:
            return None
    m = re.search(r"(\d{1,2})[-/.](\d{4})", t)
    if m:
        mo, y = int(m.group(1)), int(m.group(2))
        if 1 <= mo <= 12:
            return hijri_to_gregorian(y, mo, 1) if (is_hijri or 1300 <= y <= 1500) else dt.date(y, mo, 1)
    tn = normalize_arabic(t)
    for name, mo in HIJRI_MONTHS.items():
        if normalize_arabic(name) in tn:
            y = re.search(r"(1[34]\d{2})", t)
            if y:
                return hijri_to_gregorian(int(y.group(1)), mo, 1)
    for name, mo in list(G_MONTHS_AR.items()):
        if normalize_arabic(name) in tn:
            y = re.search(r"((?:19|20)\d{2})", t)
            if y:
                return dt.date(int(y.group(1)), mo, 1)
    m = re.search(r"\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+((?:19|20)\d{2})", t)
    if m:
        return dt.date(int(m.group(2)), G_MONTHS[m.group(1)], 1)
    m = re.search(r"\b((?:19|20)\d{2}|1[34]\d{2})\b", t)
    if m:
        y = year_to_gregorian(int(m.group(1)))
        return dt.date(y, 1, 1)
    return None


PRESENT_RE = re.compile(r"present|current|now|to date|حتى الآن|حتى الان|الآن|الان|حاليا|حاليًا|للآن", re.I)
RANGE_RE = re.compile(
    r"((?:[A-Za-z\u0600-\u06FF]+\.?\s+)?\d{1,4}(?:[-/.]\d{1,2}){0,2}(?:\s*هـ)?)\s*(?:-|–|—|to|الى|إلى|حتى)\s*"
    r"((?:[A-Za-z\u0600-\u06FF]+\.?\s+)?\d{1,4}(?:[-/.]\d{1,2}){0,2}(?:\s*هـ)?|present|current|now|حتى الآن|الآن|حاليا|حاليًا)",
    re.I)


def years_of_experience(lines: list[str], today: dt.date | None = None) -> float:
    """Sum non-overlapping date ranges found in experience lines (Gregorian or Hijri)."""
    today = today or dt.date.today()
    spans: list[tuple[dt.date, dt.date]] = []
    for line in lines:
        for a, b in RANGE_RE.findall(normalize_text(line)):
            start = parse_date(a)
            end = today if PRESENT_RE.search(b) else parse_date(b)
            if start and end and start <= end <= today + dt.timedelta(days=31) and start.year > 1960:
                spans.append((start, end))
    spans.sort()
    total, cur_s, cur_e = 0.0, None, None
    for s, e in spans:
        if cur_e is None or s > cur_e:
            if cur_e is not None:
                total += (cur_e - cur_s).days
            cur_s, cur_e = s, e
        else:
            cur_e = max(cur_e, e)
    if cur_e is not None:
        total += (cur_e - cur_s).days
    return round(total / 365.25, 1)


# ---------------------------------------------------------------- geo
def haversine_km(lat1, lon1, lat2, lon2) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")


def domain_of(url: str | None) -> str | None:
    if not url:
        return None
    m = re.match(r"^(?:https?://)?(?:www\.)?([^/:?#]+)", url.strip().lower())
    return m.group(1) if m else None
