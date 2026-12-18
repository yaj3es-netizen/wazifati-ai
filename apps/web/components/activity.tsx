"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "@/lib/query";
import type { ActivityItem, Lang } from "@/lib/types";
import { IActivity, IAlert, IBriefcase, ICheck, IChat, IMail, IPin, ISearch, ISparkles, IUsers } from "./icons";
import { Button, Empty, ErrorState, SkeletonList, cx } from "./ui";

type P = Record<string, unknown>;
// Values are wrapped in bidi isolates (FSI…PDI) so English names inside Arabic sentences keep their order.
const s = (v: unknown) => (v === null || v === undefined || v === "" ? "" : `\u2068${String(v)}\u2069`);
const n = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);

const agentName: Record<string, { ar: string; en: string }> = {
  location_intelligence: { ar: "تحليل المنطقة", en: "Area mapping" },
  company_research: { ar: "البحث عن جهات العمل", en: "Employer research" },
  job_discovery: { ar: "جمع الوظائف", en: "Job discovery" },
  google_search: { ar: "البحث في الويب", en: "Web search" },
  job_matching: { ar: "المطابقة", en: "Matching" },
  recruiter_finder: { ar: "البحث عن مسؤولي التوظيف", en: "Recruiter search" },
  application_writer: { ar: "تجهيز الطلبات", en: "Application writer" },
  gmail_agent: { ar: "Gmail", en: "Gmail" },
  whatsapp_agent: { ar: "واتساب", en: "WhatsApp" },
};
const metricName: Record<string, { ar: string; en: string }> = {
  pipeline_runs: { ar: "مرات البحث", en: "search runs" },
  emails: { ar: "الرسائل البريدية", en: "emails" },
  whatsapp: { ar: "رسائل واتساب", en: "WhatsApp messages" },
  llm_calls: { ar: "طلبات الذكاء الاصطناعي", en: "AI calls" },
  maps_calls: { ar: "طلبات الخرائط", en: "Maps calls" },
  search_queries: { ar: "عمليات البحث", en: "web searches" },
  company_crawls: { ar: "زيارات مواقع الشركات", en: "company crawls" },
};
const L = (m: Record<string, { ar: string; en: string }>, k: unknown, l: Lang) => m[s(k)]?.[l] ?? s(k);

// Activity kinds from API.md §5, rendered client-side in AR/EN.
const T: Record<string, { icon: typeof IActivity; tone?: "ok" | "bad" | "warn"; ar: (p: P) => string; en: (p: P) => string }> = {
  cv_parsed: { icon: ISparkles, ar: (p) => `تم تحليل السيرة الذاتية: ${n(p.skills)} مهارة و${n(p.titles)} مسمى وظيفي`, en: (p) => `CV analysed: ${n(p.skills)} skills and ${n(p.titles)} job titles` },
  location_set: { icon: IPin, ar: (p) => `تم تحديد منطقة البحث: ${s(p.label)}`, en: (p) => `Search area set to ${s(p.label)}` },
  search_started: { icon: ISearch, ar: () => "جارٍ البحث عن فرص وظيفية…", en: () => "Job search started…" },
  employers_found: { icon: IPin, ar: (p) => `أُضيفت ${n(p.added)} جهة عمل قريبة من الخرائط`, en: (p) => `${n(p.added)} nearby employers added from maps` },
  companies_researched: { icon: IBriefcase, ar: (p) => `تمت دراسة ${n(p.companies)} جهة عمل و${n(p.careers_pages)} صفحة وظائف`, en: (p) => `Researched ${n(p.companies)} employers and ${n(p.careers_pages)} careers pages` },
  jobs_discovered: { icon: IBriefcase, ar: (p) => `تم اكتشاف ${n(p.new)} وظيفة جديدة`, en: (p) => `${n(p.new)} new jobs discovered` },
  search_results: { icon: ISearch, ar: (p) => `${n(p.queries)} عملية بحث في الويب وجدت ${n(p.jobs)} وظيفة`, en: (p) => `${n(p.queries)} web searches found ${n(p.jobs)} jobs` },
  jobs_matched: { icon: ISparkles, tone: "ok", ar: (p) => `${n(p.qualified)} وظيفة مناسبة · الأعلى ${n(p.top_score)}٪ ${p.top_title ? `(${s(p.top_title)})` : ""}`, en: (p) => `${n(p.qualified)} jobs matched · top ${n(p.top_score)}% ${p.top_title ? `(${s(p.top_title)})` : ""}` },
  contacts_found: { icon: IUsers, ar: (p) => `تم العثور على ${n(p.verified)} جهة توظيف موثّقة`, en: (p) => `${n(p.verified)} verified recruiter contacts found` },
  applications_prepared: { icon: ICheck, ar: (p) => `تم تجهيز ${n(p.count)} طلبات${n(p.needs_info) ? ` · ${n(p.needs_info)} تحتاج معلومات` : ""}`, en: (p) => `${n(p.count)} applications prepared${n(p.needs_info) ? ` · ${n(p.needs_info)} need info` : ""}` },
  approval_needed: { icon: IMail, tone: "warn", ar: (p) => `${n(p.count)} رسائل بانتظار موافقتك`, en: (p) => `${n(p.count)} emails waiting for your approval` },
  email_sent: { icon: IMail, tone: "ok", ar: (p) => `أُرسل طلب ${s(p.job_title)} إلى ${s(p.company)}`, en: (p) => `Application for ${s(p.job_title)} sent to ${s(p.company)}` },
  email_failed: { icon: IAlert, tone: "bad", ar: (p) => `تعذّر إرسال الرسالة إلى ${s(p.company)}`, en: (p) => `Couldn't send the email to ${s(p.company)}` },
  application_submitted: { icon: ICheck, tone: "ok", ar: (p) => `تم التقديم على ${s(p.job_title)} لدى ${s(p.company)}`, en: (p) => `Applied for ${s(p.job_title)} at ${s(p.company)}` },
  application_paused: { icon: IAlert, tone: "warn", ar: (p) => `توقف طلب ${s(p.job_title)} لدى ${s(p.company)}`, en: (p) => `Application for ${s(p.job_title)} at ${s(p.company)} paused` },
  reply_received: { icon: IMail, ar: (p) => `رد جديد من ${s(p.company)}`, en: (p) => `New reply from ${s(p.company)}` },
  interview_detected: { icon: ISparkles, tone: "ok", ar: (p) => `دعوة مقابلة من ${s(p.company)} 🎉`, en: (p) => `Interview invitation from ${s(p.company)} 🎉` },
  whatsapp_connected: { icon: IChat, tone: "ok", ar: () => "تم ربط واتساب", en: () => "WhatsApp connected" },
  whatsapp_sent: { icon: IChat, ar: () => "أُرسل تحديث على واتساب", en: () => "WhatsApp update sent" },
  search_paused: { icon: IActivity, ar: () => "تم إيقاف البحث مؤقتًا", en: () => "Search paused" },
  search_finished: { icon: ICheck, ar: (p) => (s(p.status) === "ok" ? "اكتملت جولة البحث" : "اكتملت جولة البحث جزئيًا"), en: (p) => (s(p.status) === "ok" ? "Search run finished" : "Search run partly finished") },
  step_failed: { icon: IAlert, tone: "bad", ar: (p) => `تعذّرت خطوة: ${L(agentName, p.agent, "ar")}`, en: (p) => `Step failed: ${L(agentName, p.agent, "en")}` },
  quota_reached: { icon: IAlert, tone: "warn", ar: (p) => `تم بلوغ الحد اليومي: ${L(metricName, p.metric, "ar")}`, en: (p) => `Daily limit reached: ${L(metricName, p.metric, "en")}` },
};

export function activityText(item: ActivityItem, lang: Lang) {
  const tpl = T[item.kind];
  return tpl ? tpl[lang](item.params ?? {}).trim() : item.kind.replace(/_/g, " ");
}

function Row({ item }: { item: ActivityItem }) {
  const { lang, ago } = useI18n();
  const tpl = T[item.kind];
  const Icon = tpl?.icon ?? IActivity;
  const tone = tpl?.tone;
  return (
    <li className="flex gap-3 px-5 py-3">
      <span className={cx("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full",
        tone === "ok" ? "bg-ok-soft text-ok" : tone === "bad" ? "bg-bad-soft text-bad" : tone === "warn" ? "bg-warn-soft text-warn" : "bg-subtle text-muted")}>
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm" dir="auto">{activityText(item, lang)}</p>
        <p className="text-xs text-muted"><time dateTime={item.created_at}>{ago(item.created_at)}</time></p>
      </div>
    </li>
  );
}

/** Live activity feed: polls every few seconds (faster while a search is running). */
export function ActivityFeed({ limit = 8, live, paged }: { limit?: number; live?: boolean; paged?: boolean }) {
  const { t } = useI18n();
  const q = useQuery(`activity:${limit}`, () => api.activity(limit), { interval: live ? 4000 : 15000 });
  const [older, setOlder] = useState<ActivityItem[]>([]);
  const [more, setMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  if (q.loading) return <SkeletonList rows={4} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.refetch} compact />;
  const items = [...(q.data?.items ?? []), ...older.filter((o) => !(q.data?.items ?? []).some((i) => i.id === o.id))];
  if (!items.length) return <Empty icon={<IActivity />} title={t("act.empty")} desc={t("act.emptyDesc")} />;

  async function loadMore() {
    const last = items[items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const r = await api.activity(30, last.id);
      setOlder((o) => [...o, ...r.items]);
      if (r.items.length < 30) setMore(false);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <>
      <ol className="divide-y divide-line" aria-live={live ? "polite" : undefined} aria-relevant="additions" data-testid="activity-feed">
        {items.map((i) => <Row key={i.id} item={i} />)}
      </ol>
      {paged && more && items.length >= limit && (
        <div className="border-t border-line p-3 text-center">
          <Button variant="ghost" size="sm" loading={loadingMore} onClick={loadMore}>{t("common.loadMore")}</Button>
        </div>
      )}
    </>
  );
}
