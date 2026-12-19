// Wazifati AI – one "API key" field: recognise the provider from the key, check the key with a free call (list models),
// and pick a small, cheap model automatically. The provider/model pickers live only under Advanced.

export const KEY_PROVIDERS = {
  gemini: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', modelsUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/models', prefer: [/flash-lite/, /flash/], fallback: 'gemini-3.5-flash-lite', dailyCap: 200 },
  anthropic: { label: 'Anthropic Claude', baseUrl: 'https://api.anthropic.com/v1', modelsUrl: 'https://api.anthropic.com/v1/models', prefer: [/haiku/, /sonnet/], fallback: 'claude-haiku-4-5', dailyCap: 300, headers: { 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', modelsUrl: 'https://openrouter.ai/api/v1/key', prefer: [], fallback: 'openrouter/free', dailyCap: 45, headers: { 'X-Title': 'Wazifati' } },
  groq: { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', modelsUrl: 'https://api.groq.com/openai/v1/models', prefer: [/gpt-oss-20b/, /instant/, /llama/], fallback: 'openai/gpt-oss-20b', dailyCap: 95, extra: { reasoning_effort: 'low' } },
  cerebras: { label: 'Cerebras', baseUrl: 'https://api.cerebras.ai/v1', modelsUrl: 'https://api.cerebras.ai/v1/models', prefer: [/gpt-oss/, /llama/], fallback: 'gpt-oss-120b', dailyCap: 200 },
  xai: { label: 'xAI Grok', baseUrl: 'https://api.x.ai/v1', modelsUrl: 'https://api.x.ai/v1/models', prefer: [/mini/, /fast/, /grok/], fallback: 'grok-3-mini', dailyCap: 300 },
  perplexity: { label: 'Perplexity', baseUrl: 'https://api.perplexity.ai', modelsUrl: '', prefer: [], fallback: 'sonar', dailyCap: 300 },
  nvidia: { label: 'NVIDIA', baseUrl: 'https://integrate.api.nvidia.com/v1', modelsUrl: 'https://integrate.api.nvidia.com/v1/models', prefer: [/llama.*8b/, /llama/], fallback: 'meta/llama-3.1-8b-instruct', dailyCap: 200 },
  huggingface: { label: 'Hugging Face', baseUrl: 'https://router.huggingface.co/v1', modelsUrl: 'https://router.huggingface.co/v1/models', prefer: [/llama.*8b/i, /qwen/i], fallback: 'meta-llama/Llama-3.1-8B-Instruct', dailyCap: 200 },
  together: { label: 'Together AI', baseUrl: 'https://api.together.xyz/v1', modelsUrl: 'https://api.together.xyz/v1/models', prefer: [/llama.*8b.*turbo/i, /llama/i], fallback: 'meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo', dailyCap: 300 },
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', modelsUrl: 'https://api.deepseek.com/models', prefer: [/deepseek-chat/], fallback: 'deepseek-chat', dailyCap: 300 },
  mistral: { label: 'Mistral', baseUrl: 'https://api.mistral.ai/v1', modelsUrl: 'https://api.mistral.ai/v1/models', prefer: [/mistral-small-latest/, /small/], fallback: 'mistral-small-latest', dailyCap: 200 },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', modelsUrl: 'https://api.openai.com/v1/models', prefer: [/^gpt-[\d.]+-mini$/, /^gpt-[\d.]+o?-mini/, /^gpt-.*mini/, /^gpt-.*nano/, /^gpt-/], fallback: 'gpt-4o-mini', dailyCap: 300 },
};

const SKIP_MODEL = /(embed|embedding|tts|audio|realtime|transcribe|whisper|image|dall-e|vision-preview|moderation|search|computer-use|guard|rerank|thinking|live|veo|imagen|learnlm|aqa|instruct-?v|codex|-latest-preview)/i;

/**
 * Providers a key could belong to, most likely first. Prefix rules (2026): AIza… Gemini, sk-ant-… Anthropic, sk-or-…
 * OpenRouter, gsk_… Groq, csk-… Cerebras, xai-… xAI, pplx-… Perplexity, nvapi-… NVIDIA, hf_… Hugging Face, tgp_v1_… Together,
 * sk-proj-/sk-svcacct-/long sk-… OpenAI, sk- + 32 hex DeepSeek, 32-char key without prefix Mistral.
 */
export function detectProvider(key) {
  const k = String(key || '').trim();
  if (!k) return [];
  if (/^AIza[0-9A-Za-z_-]{20,}$/.test(k)) return ['gemini'];
  if (/^sk-ant-/.test(k)) return ['anthropic'];
  if (/^sk-or-/.test(k)) return ['openrouter'];
  if (/^gsk_/.test(k)) return ['groq'];
  if (/^csk-/.test(k)) return ['cerebras'];
  if (/^xai-/.test(k)) return ['xai'];
  if (/^pplx-/.test(k)) return ['perplexity'];
  if (/^nvapi-/.test(k)) return ['nvidia'];
  if (/^hf_/.test(k)) return ['huggingface'];
  if (/^tgp_v1_/.test(k)) return ['together'];
  if (/^sk-(proj|svcacct|admin)-/.test(k)) return ['openai'];
  if (/^sk-[0-9a-f]{32}$/.test(k)) return ['deepseek', 'openai'];
  if (/^sk-/.test(k)) return ['openai', 'deepseek'];
  if (/^[0-9a-f]{64}$/.test(k)) return ['together'];
  if (/^[A-Za-z0-9]{32}$/.test(k)) return ['mistral', 'together'];
  return [];
}

/** Choose a small, cheap chat model from a provider's model list. */
export function pickModel(providerId, ids = []) {
  const p = KEY_PROVIDERS[providerId];
  if (!p) return '';
  const list = ids.map((x) => String(x).replace(/^models\//, '')).filter((x) => x && !SKIP_MODEL.test(x));
  for (const re of p.prefer) {
    const hits = list.filter((x) => re.test(x));
    if (hits.length) return hits.sort((a, b) => scoreModel(b) - scoreModel(a))[0];
  }
  if (list.includes(p.fallback)) return p.fallback;
  return list.length && p.prefer.length ? list[0] : p.fallback;
}
// Prefer stable, non-dated, higher version ids ("gemini-3.5-flash-lite" over "gemini-2.0-flash-lite-preview-02-05").
function scoreModel(id) {
  let s = 0;
  const v = Number((id.match(/(\d+(?:\.\d+)?)/) || [])[1] || 0);
  s += v * 10;
  if (/preview|exp|beta|alpha/i.test(id)) s -= 25;
  if (/\d{4}-?\d{2}-?\d{2}|\d{2}-\d{2}$/.test(id)) s -= 5;
  if (/latest/.test(id)) s += 3;
  return s;
}

function authHeaders(providerId, key) {
  const p = KEY_PROVIDERS[providerId];
  if (providerId === 'anthropic') return { 'x-api-key': key, ...p.headers };
  return { Authorization: `Bearer ${key}`, ...(p.headers || {}) };
}

/**
 * Check a key with a free call (list models / key info) and pick a model.
 * Returns { ok: true, provider, label, model, baseUrl } or { ok: false, reason: 'format'|'rejected'|'network', tried }.
 */
export async function validateKey(key, { fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  const k = String(key || '').trim();
  const candidates = detectProvider(k);
  if (!candidates.length) return { ok: false, reason: 'format', tried: [] };
  const tried = [];
  let sawNetwork = false;
  for (const id of candidates) {
    const p = KEY_PROVIDERS[id];
    if (!p.modelsUrl) return { ok: true, provider: id, label: p.label, model: p.fallback, baseUrl: p.baseUrl, unchecked: true };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(p.modelsUrl, { headers: authHeaders(id, k), credentials: 'omit', signal: ctl.signal });
      tried.push({ id, status: res.status });
      if (res.status === 401 || res.status === 403 || res.status === 400) continue;
      if (!res.ok) { sawNetwork = true; continue; }
      const data = await res.json().catch(() => ({}));
      const ids = (data.data || data.models || []).map((m) => m.id || m.name).filter(Boolean);
      return { ok: true, provider: id, label: p.label, model: id === 'openrouter' ? p.fallback : pickModel(id, ids), baseUrl: p.baseUrl };
    } catch (e) {
      sawNetwork = true;
      tried.push({ id, error: e && e.name === 'AbortError' ? 'timeout' : 'network' });
    } finally { clearTimeout(timer); }
  }
  return { ok: false, reason: sawNetwork ? 'network' : 'rejected', tried };
}

/** The router entry for the saved key (settings.aiKey = {key, provider, model, baseUrl}). */
export function keyProvider(aiKey) {
  if (!aiKey || !aiKey.key || !aiKey.provider) return null;
  const p = KEY_PROVIDERS[aiKey.provider];
  if (!p) return null;
  return { id: `key:${aiKey.provider}`, label: p.label, baseUrl: aiKey.baseUrl || p.baseUrl, model: aiKey.model || p.fallback, apiKey: aiKey.key, headers: aiKey.provider === 'anthropic' ? { ...p.headers, 'x-api-key': aiKey.key } : p.headers, extra: p.extra, dailyCap: p.dailyCap };
}

/** "AIza…f3Qk" – never show a whole key. */
export function maskKey(k) { const s = String(k || ''); return s.length > 10 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s ? '••••' : ''; }
