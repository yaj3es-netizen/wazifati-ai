"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { IBriefcase, IExternal, ISearch } from "@/components/icons";
import { JobRow } from "@/components/jobs";
import { Button, Card, Empty, ErrorState, PageHeader, SectionHeader, SkeletonList, cx, inputCls } from "@/components/ui";
import { api } from "@/lib/api";
import type { DictKey } from "@/lib/dict/en";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "@/lib/query";
import type { JobListItem } from "@/lib/types";

const STAGES = ["", "discovered", "qualified", "prepared", "submitted", "interview", "rejected"];
const PAGE = 30;

function JobsInner() {
  const { t, num } = useI18n();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const stage = sp.get("stage") ?? "";
  const qParam = sp.get("q") ?? "";
  const min = Number(sp.get("min") ?? 0) || 0;
  const sort = (sp.get("sort") === "recent" ? "recent" : "score") as "score" | "recent";
  const remote = sp.get("remote") === "1";
  const [text, setText] = useState(qParam);
  const [extra, setExtra] = useState<JobListItem[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);

  const set = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    router.replace(`${path}${p.toString() ? `?${p}` : ""}`, { scroll: false });
  };

  // Debounce free-text search into the URL.
  useEffect(() => {
    const h = setTimeout(() => { if (text !== qParam) set({ q: text || null }); }, 300);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const key = `jobs:list:${stage}:${qParam}:${min}:${sort}:${remote}`;
  const params = { stage: stage || undefined, q: qParam || undefined, min_score: min || undefined, sort, remote: remote || undefined, limit: PAGE };
  const q = useQuery(key, () => api.jobs(params));
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setExtra([]), [key]);

  const items = [...(q.data?.items ?? []), ...extra];
  const total = q.data?.total ?? 0;
  const filtered = !!(stage || qParam || min || remote);

  async function more() {
    setLoadingMore(true);
    try {
      const r = await api.jobs({ ...params, offset: items.length });
      setExtra((x) => [...x, ...r.items]);
    } finally { setLoadingMore(false); }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t("jobs.title")} desc={q.data ? t("jobs.count", { n: num(total) }) : undefined} />
      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto] lg:items-end">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <label htmlFor="jq" className="sr-only">{t("jobs.search")}</label>
            <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-muted"><ISearch size={17} /></span>
            <input id="jq" type="search" dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("jobs.search")} className={cx(inputCls, "ps-9")} />
          </div>
          <div>
            <label htmlFor="jstage" className="mb-1 block text-xs font-medium text-muted">{t("jobs.filterStage")}</label>
            <select id="jstage" value={stage} onChange={(e) => set({ stage: e.target.value || null })} className={inputCls}>
              {STAGES.map((s) => <option key={s} value={s}>{s ? t(`stage.${s}` as DictKey) : t("jobs.allStages")}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="jmin" className="mb-1 block text-xs font-medium text-muted">{t("jobs.minScore")}</label>
            <select id="jmin" value={min} onChange={(e) => set({ min: e.target.value === "0" ? null : e.target.value })} className={inputCls}>
              {[0, 50, 60, 70, 80, 90].map((n) => <option key={n} value={n}>{n ? `≥ ${num(n)}` : "—"}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="jsort" className="mb-1 block text-xs font-medium text-muted">{t("jobs.sort")}</label>
            <select id="jsort" value={sort} onChange={(e) => set({ sort: e.target.value === "recent" ? "recent" : null })} className={inputCls}>
              <option value="score">{t("jobs.sortScore")}</option>
              <option value="recent">{t("jobs.sortRecent")}</option>
            </select>
          </div>
        </div>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={remote} onChange={(e) => set({ remote: e.target.checked ? "1" : null })} className="size-4 accent-[var(--accent)]" />
          {t("jobs.remoteOnly")}
        </label>
      </Card>

      <Card aria-label={t("jobs.title")}>
        {q.loading ? <SkeletonList rows={6} /> : q.error && !q.data ? <ErrorState error={q.error} onRetry={q.refetch} /> :
          !items.length ? (
            filtered
              ? <Empty icon={<ISearch />} title={t("jobs.empty")} desc={t("jobs.emptyDesc")} action={<Button size="sm" onClick={() => { setText(""); router.replace(path); }}>{t("jobs.clear")}</Button>} />
              : <Empty icon={<IBriefcase />} title={t("jobs.emptyAll")} desc={t("jobs.emptyAllDesc")} />
          ) : (
            <>
              <ul className="divide-y divide-line" data-testid="jobs-list">{items.map((i) => <JobRow key={i.job.id} item={i} />)}</ul>
              {items.length < total && (
                <div className="border-t border-line p-3 text-center"><Button variant="ghost" size="sm" loading={loadingMore} onClick={more}>{t("common.loadMore")}</Button></div>
              )}
            </>
          )}
      </Card>
      <PortalLinks />
    </div>
  );
}

function PortalLinks() {
  const { t } = useI18n();
  const q = useQuery("portal-links", api.portalLinks);
  if (!q.data?.links.length) return null;
  return (
    <Card aria-labelledby="portals-h">
      <SectionHeader id="portals-h" title={t("jobs.portals")} desc={t("jobs.portalsDesc")} />
      <ul className="flex flex-wrap gap-2 px-5 pb-5">
        {q.data.links.map((l) => (
          <li key={l.site}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm hover:bg-subtle">
              {l.site}<IExternal size={14} className="text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function JobsPage() {
  return <Suspense><JobsInner /></Suspense>;
}
