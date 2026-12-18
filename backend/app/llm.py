"""LLM access through OpenAI-compatible endpoints on free tiers (Gemini, Groq, OpenRouter), with
rotation + cooldown on 429/5xx. Every caller has a rule-based fallback, so no key is required."""
from __future__ import annotations

import json
import re
import time

from .config import get_settings
from . import http

PROVIDERS = {
    "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai", "gemini_api_key", "gemini_model"),
    "groq": ("https://api.groq.com/openai/v1", "groq_api_key", "groq_model"),
    "openrouter": ("https://openrouter.ai/api/v1", "openrouter_api_key", "openrouter_model"),
}
_cooldown: dict[str, float] = {}


def available() -> list[str]:
    s = get_settings()
    order = [p.strip() for p in s.llm_order.split(",") if p.strip() in PROVIDERS]
    return [p for p in order if getattr(s, PROVIDERS[p][1])]


def _extract_json(text: str):
    text = text.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    try:
        return json.loads(text)
    except ValueError:
        m = re.search(r"\{.*\}|\[.*\]", text, re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except ValueError:
                return None
    return None


def chat(messages: list[dict], *, json_mode: bool = False, max_tokens: int = 1200, temperature: float = 0.2) -> str | None:
    s = get_settings()
    for name in available():
        if _cooldown.get(name, 0) > time.time():
            continue
        base, key_attr, model_attr = PROVIDERS[name]
        body = {"model": getattr(s, model_attr), "messages": messages, "max_tokens": max_tokens, "temperature": temperature}
        if json_mode:
            body["response_format"] = {"type": "json_object"}
        r = http.post(f"{base}/chat/completions", json=body, timeout=60,
                      headers={"Authorization": f"Bearer {getattr(s, key_attr)}"})
        if r is None or r.status_code in (429, 500, 502, 503, 504):
            _cooldown[name] = time.time() + 60
            continue
        if r.status_code != 200:
            _cooldown[name] = time.time() + 600
            continue
        try:
            return r.json()["choices"][0]["message"]["content"]
        except (KeyError, IndexError, ValueError):
            continue
    return None


def chat_json(system: str, user: str, **kw):
    out = chat([{"role": "system", "content": system}, {"role": "user", "content": user}], json_mode=True, **kw)
    return _extract_json(out) if out else None


def embed(texts: list[str]) -> list[list[float]] | None:
    """Gemini embeddings via the OpenAI-compatible endpoint. Returns None without a key."""
    s = get_settings()
    if not s.gemini_api_key or not texts:
        return None
    r = http.post(f"{PROVIDERS['gemini'][0]}/embeddings", timeout=60,
                  json={"model": s.embedding_model, "input": [t[:6000] for t in texts], "dimensions": s.embedding_dim},
                  headers={"Authorization": f"Bearer {s.gemini_api_key}"})
    if r is None or r.status_code != 200:
        return None
    try:
        data = r.json()["data"]
        return [d["embedding"][: s.embedding_dim] for d in data]
    except (KeyError, ValueError):
        return None
