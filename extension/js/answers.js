// Wazifati – smart answer bank: the user's own answers to application questions, reused by fuzzy question matching.
import '../content/textmatch.js';

const T = globalThis.__wazifatiText;
export const MAX_ANSWERS = 300;
export const MAX_Q = 300;
export const MAX_A = 3000;

const hasAr = (s) => /[\u0600-\u06FF]/.test(s || '');
const uid = () => `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Never store things that look like secrets or identity numbers. */
export function isSensitive(q, a) {
  const qs = String(q || ''), as = String(a || '');
  if (/password|passcode|pin\b|cvv|cvc|card number|credit card|iban|كلمة (السر|المرور)|رقم البطاقة|الآيبان|ايبان/i.test(qs)) return true;
  if (/\b(?:\d[ -]?){13,19}\b/.test(as)) return true; // card-like numbers
  if (/(national id|iqama|passport|هوية|الهوية|إقامة|الإقامة|جواز).{0,20}(number|no\.?|رقم)|(number|رقم).{0,12}(national id|iqama|passport|الهوية|الإقامة|الجواز)/i.test(qs)) return true;
  if (/^\s*[12]\d{9}\s*$/.test(as)) return true; // Saudi ID / Iqama shape
  return false;
}

/** Add or update an answer (dedupes by near-identical question). Returns {list, item, updated}. */
export function upsertAnswer(list, { q, a, source = 'user' }) {
  const question = String(q || '').replace(/\s+/g, ' ').trim().slice(0, MAX_Q);
  const answer = String(a ?? '').trim().slice(0, MAX_A);
  if (!question || !answer || isSensitive(question, answer)) return { list, item: null, updated: false, rejected: true };
  const now = new Date().toISOString();
  const existing = (list || []).find((x) => T.normalize(x.q) === T.normalize(question) || T.similarity(x.q, question) >= 0.9);
  if (existing) {
    const item = { ...existing, a: answer, updatedAt: now, source: existing.source === 'user' ? 'user' : source };
    return { list: list.map((x) => (x.id === existing.id ? item : x)), item, updated: true };
  }
  const item = { id: uid(), q: question, a: answer, lang: hasAr(question + answer) ? 'ar' : 'en', source, uses: 0, createdAt: now, updatedAt: now };
  const next = [item, ...(list || [])].slice(0, MAX_ANSWERS);
  return { list: next, item, updated: false };
}

export function removeAnswer(list, id) { return (list || []).filter((x) => x.id !== id); }

export function editAnswer(list, id, patch) {
  return (list || []).map((x) => (x.id === id ? { ...x, ...patch, q: String(patch.q ?? x.q).slice(0, MAX_Q), a: String(patch.a ?? x.a).slice(0, MAX_A), updatedAt: new Date().toISOString() } : x));
}

export function findAnswer(list, question, threshold = 0.6) { return T.bestMatch(question, list, threshold); }

export function markUsed(list, ids) {
  const set = new Set(ids);
  return (list || []).map((x) => (set.has(x.id) ? { ...x, uses: (x.uses || 0) + 1, lastUsedAt: new Date().toISOString() } : x));
}

/** Merge an imported list (e.g. from a backup) without duplicates. */
export function mergeAnswers(list, incoming) {
  let out = list || [];
  let added = 0;
  for (const it of incoming || []) { const r = upsertAnswer(out, { q: it.q, a: it.a, source: it.source || 'user' }); if (r.item) { out = r.list; if (!r.updated) added++; } }
  return { list: out, added };
}

/** Starter questions shown in the Answers section, so the common ones can be answered once. */
export const COMMON_QUESTIONS = {
  en: ['Why do you want to work for us?', 'Tell us about yourself', 'What are your strengths?', 'Are you willing to work shifts or weekends?', 'Do you have a valid driving licence?', 'How did you hear about this job?', 'What is your English level?'],
  // neutral wording (no gendered "you"): these are the user's own starter questions
  ar: ['لماذا العمل لدينا؟', 'نبذة عنك', 'ما نقاط قوتك؟', 'هل يمكنك العمل بنظام الورديات أو في عطلة نهاية الأسبوع؟', 'هل لديك رخصة قيادة سارية؟', 'كيف عرفت بهذه الوظيفة؟', 'ما مستوى لغتك الإنجليزية؟'],
};
