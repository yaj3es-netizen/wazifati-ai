"""Meta WhatsApp Business Cloud API (official). No personal WhatsApp Web sessions, ever.

Opt-in: the user taps a wa.me link / scans a QR that opens a chat with the OPERATOR's business number with a
prefilled code ("WZ-ABC123"). Their inbound message (free for the business) verifies the number, records consent
and opens a 24h customer-service window. Outside that window only approved templates can be sent."""
from __future__ import annotations

from urllib.parse import quote

from .. import http
from ..config import get_settings


def configured() -> bool:
    s = get_settings()
    return bool(s.whatsapp_token and s.whatsapp_phone_number_id)


def optin_link(code: str, lang: str = "ar") -> str | None:
    num = get_settings().whatsapp_business_number.lstrip("+")
    if not num:
        return None
    text = f"تفعيل وظيفتي {code}" if lang == "ar" else f"Activate Wazifati {code}"
    return f"https://wa.me/{num}?text={quote(text)}"


def _post(payload: dict) -> tuple[bool, dict]:
    s = get_settings()
    url = f"https://graph.facebook.com/{s.whatsapp_graph_version}/{s.whatsapp_phone_number_id}/messages"
    r = http.post(url, json={"messaging_product": "whatsapp", **payload}, headers={"Authorization": f"Bearer {s.whatsapp_token}"})
    if r is None:
        return False, {"error": "network"}
    try:
        data = r.json()
    except ValueError:
        data = {"error": r.text[:200]}
    return r.status_code == 200, data


def send_text(to_e164: str, body: str) -> tuple[bool, dict]:
    """Free-form text: only valid inside the 24h customer-service window."""
    return _post({"to": to_e164.lstrip("+"), "type": "text", "text": {"preview_url": True, "body": body[:4000]}})


def send_template(to_e164: str, name: str, lang: str, params: list[str]) -> tuple[bool, dict]:
    comp = [{"type": "body", "parameters": [{"type": "text", "text": str(p)[:1000]} for p in params]}] if params else []
    return _post({"to": to_e164.lstrip("+"), "type": "template",
                  "template": {"name": name, "language": {"code": "ar" if lang == "ar" else "en"}, "components": comp}})


def parse_inbound(payload: dict) -> list[dict]:
    """Flatten webhook payload -> [{from, text, id, timestamp}]."""
    out = []
    for entry in payload.get("entry", []):
        for ch in entry.get("changes", []):
            val = ch.get("value") or {}
            for m in val.get("messages", []) or []:
                text = ""
                if m.get("type") == "text":
                    text = (m.get("text") or {}).get("body", "")
                elif m.get("type") == "button":
                    text = (m.get("button") or {}).get("text", "")
                elif m.get("type") == "interactive":
                    it = m.get("interactive") or {}
                    text = (it.get("button_reply") or it.get("list_reply") or {}).get("title", "")
                out.append({"from": "+" + m.get("from", ""), "text": text, "id": m.get("id"), "timestamp": m.get("timestamp")})
    return out


# Template bodies the operator submits in WhatsApp Manager (category: UTILITY). Kept here so code + docs agree.
TEMPLATES = {
    "wazifati_daily_digest": {
        "ar": "وظيفتي: وجدنا {{1}} وظيفة جديدة مناسبة لسيرتك اليوم. أفضلها: {{2}}. افتح لوحة التحكم للمراجعة: {{3}}",
        "en": "Wazifati: we found {{1}} new jobs matching your CV today. Top match: {{2}}. Review them here: {{3}}",
    },
    "wazifati_approval_request": {
        "ar": "وظيفتي: لديك {{1}} طلب توظيف جاهز للإرسال. رد بكلمة موافق لإرسالها، أو راجعها هنا: {{2}}",
        "en": "Wazifati: {{1}} applications are ready to send. Reply APPROVE to send them, or review them here: {{2}}",
    },
    "wazifati_interview_reminder": {
        "ar": "وظيفتي: تذكير بموعد مقابلتك مع {{1}} في {{2}}. بالتوفيق!",
        "en": "Wazifati: reminder of your interview with {{1}} on {{2}}. Good luck!",
    },
}
