"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { ActivityFeed } from "@/components/activity";
import { ApprovalList, ApproveAllButton, useApprovals } from "@/components/approvals";
import { ContactList } from "@/components/contacts";
import { IAlert, IBriefcase, ICheck, IPause, IPlay, IRefresh } from "@/components/icons";
import { JobRow } from "@/components/jobs";
import { MissingFacts } from "@/components/missing-facts";
import { Badge, Button, Card, Empty, ErrorState, SectionHeader, Skeleton, SkeletonList, Spinner, cx, useAction, useToast, useErrorText } from "@/components/ui";
import { api } from "@/lib/api";
import type { DictKey } from "@/lib/dict/en";
import { useI18n } from "@/lib/i18n";
import { invalidate, useQuery } from "@/lib/query";
import { useMe } from "@/lib/session";
import type { Stage } from "@/lib/types";

const STAGES: Stage[] = ["discovered", "qualified", "prepared", "submitted", "interview"];

function useSearchStatus(fast: boolean) {
  return useQuery("search", api.searchStatus, { interval: fast ? 3000 : 20000 });
}

function StatusBar() {
  const { t, ago } = useI18n();
  const me = useMe();
  const toast = useToast();
  const errText = useErrorText();
  const running = me.data?.search_status === "running";
  const s = useSearchStatus(running);
  const status = s.data?.search_status ?? me.data?.search_status ?? "idle";
  const live = status === "running" || s.data?.pipeline?.status === "running" || s.data?.pipeline?.status === "queued";

  const after = () => invalidate("me", "search", "stats", "pipeline", "activity");
  const pause = useAction(api.pauseSearch);
  const resume = useAction(api.resumeSearch);
  const start = useAction(api.startSearch);
  const err = pause.error || resume.error || start.error;

  // While a run is live, keep the numbers moving; when it ends, refresh everything once.
  const wasLive = useRef(false);
  useEffect(() => {
    if (live) {
      wasLive.current = true;
      const h = setInterval(() => invalidate("stats", "pipeline", "jobs", "approvals", "contacts"), 5000);
      return () => clearInterval(h);
    }
    if (wasLive.current) {
      wasLive.current = false;
      invalidate("me", "stats", "pipeline", "jobs", "activity", "approvals", "contacts", "questions");
    }
  }, [live]);

  const tone = status === "paused" ? "warn" : live ? "accent" : status === "active" ? "ok" : "neutral";
  const steps = s.data?.pipeline?.steps ?? [];

  return (
    <Card aria-labelledby="status-h" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className={cx("relative grid size-9 place-items-center rounded-full",
            tone === "ok" ? "bg-ok-soft text-ok" : tone === "warn" ? "bg-warn-soft text-warn" : tone === "accent" ? "bg-accent-soft text-accent" : "bg-subtle text-muted")}>
            {live ? <Spinner /> : status === "paused" ? <IPause size={16} /> : <ICheck size={16} />}
          </span>
          <div className="min-w-0">
            <h2 id="status-h" className="font-medium" data-testid="search-status">{t(`home.status.${live ? "running" : status}` as DictKey)}</h2>
            <p className="text-sm text-muted">{t("home.lastRun", { time: ago(s.data?.last_run_at ?? me.data?.last_run_at) })}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {status === "paused" ? (
            <Button variant="primary" size="sm" loading={resume.pending} onClick={async () => { if (await resume.run()) after(); }}><IPlay size={15} />{t("home.resume")}</Button>
          ) : (
            <>
              {!live && status !== "idle" && (
                <Button size="sm" loading={start.pending} onClick={async () => { if (await start.run()) { after(); toast(t("home.status.running")); } }}><IRefresh size={15} />{t("home.runNow")}</Button>
              )}
              {status !== "idle" && <Button variant="ghost" size="sm" loading={pause.pending} onClick={async () => { if (await pause.run()) after(); }}><IPause size={15} />{t("home.pause")}</Button>}
            </>
          )}
        </div>
      </div>
      {err ? <p role="alert" className="flex items-center gap-2 border-t border-line px-5 py-2.5 text-sm text-bad"><IAlert size={16} />{errText(err)}</p> : null}
      {live && steps.length > 0 && (
        <div className="border-t border-line px-5 py-4">
          <p className="mb-3 text-xs font-medium text-muted">{t("home.steps")}</p>
          <ol className="grid gap-2 sm:grid-cols-3" data-testid="pipeline-steps">
            {steps.map((st) => (
              <li key={st.agent} className="flex items-center gap-2 text-sm">
                <span className={cx("grid size-5 shrink-0 place-items-center rounded-full",
                  st.status === "ok" ? "bg-ok-soft text-ok" : st.status === "error" ? "bg-bad-soft text-bad" : st.status === "running" ? "text-accent" : "bg-subtle text-muted")}>
                  {st.status === "ok" ? <ICheck size={12} /> : st.status === "error" ? <IAlert size={12} /> : st.status === "running" ? <Spinner className="size-3.5" /> : <span className="size-1.5 rounded-full bg-current" />}
                </span>
                <span className={st.status === "running" ? "font-medium" : st.status === "ok" ? "" : "text-muted"}>{t(`agent.${st.agent}` as DictKey)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Card>
  );
}

function Counters() {
  const { t, num } = useI18n();
  const me = useMe();
  const q = useQuery("stats", api.stats, { interval: me.data?.search_status === "running" ? 5000 : 30000 });
  if (q.error && !q.data) return <Card><ErrorState error={q.error} onRetry={q.refetch} compact /></Card>;
  const d = q.data;
  const items: { label: string; value?: number; sub?: string; href: string }[] = [
    { label: t("home.c.discovered"), value: d?.jobs_discovered, sub: d ? t("home.c.employersSub", { n: num(d.employers_nearby) }) : undefined, href: "/jobs?stage=discovered" },
    { label: t("home.c.matched"), value: d?.jobs_qualified, href: "/jobs?stage=qualified" },
    { label: t("home.c.applications"), value: d?.applications_submitted, sub: d ? t("home.c.applicationsSub", { prepared: num(d.applications_prepared) }) : undefined, href: "/jobs?stage=submitted" },
    { label: t("home.c.contacts"), value: d?.verified_contacts, href: "/contacts" },
  ];
  return (
    <section aria-label={t("home.counters")}>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="counters">
        {items.map((i) => (
          <li key={i.label}>
            <Link href={i.href} className="block h-full rounded-[var(--radius-card)] border border-line bg-surface p-4 transition-colors hover:bg-subtle/60">
              <p className="text-sm text-muted">{i.label}</p>
              {i.value === undefined ? <Skeleton className="mt-2 h-8 w-16" /> : <p className="mt-1 text-[28px] font-semibold leading-tight tabular">{num(i.value)}</p>}
              {i.sub && <p className="mt-0.5 truncate text-xs text-muted">{i.sub}</p>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Pipeline() {
  const { t, num } = useI18n();
  const q = useQuery("pipeline", api.pipeline, { interval: 30000 });
  const counts = new Map(q.data?.stages.map((s) => [s.key, s.count]));
  const max = Math.max(1, ...(q.data?.stages.map((s) => s.count) ?? [1]));
  return (
    <Card aria-labelledby="pipe-h">
      <SectionHeader id="pipe-h" title={t("home.pipeline")} action={q.data && (q.data.paused > 0 || q.data.needs_info > 0) ? (
        <div className="flex gap-2">
          {q.data.needs_info > 0 && <Badge tone="warn">{t("home.pipeline.needsInfo", { n: num(q.data.needs_info) })}</Badge>}
          {q.data.paused > 0 && <Badge>{t("home.pipeline.paused", { n: num(q.data.paused) })}</Badge>}
        </div>
      ) : undefined} />
      {q.error && !q.data ? <ErrorState error={q.error} onRetry={q.refetch} compact /> : (
        <ol className="grid grid-cols-5 gap-px overflow-hidden rounded-b-[var(--radius-card)] border-t border-line bg-line" data-testid="pipeline">
          {STAGES.map((s, i) => {
            const c = counts.get(s);
            return (
              <li key={s} className="bg-surface">
                <Link href={`/jobs?stage=${s}`} className="block h-full px-2 py-3 text-center hover:bg-subtle/60 sm:px-4 sm:text-start">
                  <span className="hidden text-[11px] text-muted tabular sm:block">{num(i + 1)}</span>
                  <span className="block truncate text-[11px] font-medium sm:text-sm">{t(`stage.${s}` as DictKey)}</span>
                  {c === undefined ? <Skeleton className="mx-auto mt-1.5 h-6 w-8 sm:mx-0" /> : <span className="mt-0.5 block text-xl font-semibold tabular">{num(c)}</span>}
                  <span className="mt-2 hidden h-1 overflow-hidden rounded-full bg-subtle sm:block" aria-hidden="true">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${c ? Math.max(4, (c / max) * 100) : 0}%` }} />
                  </span>
                  <span className="mt-1.5 hidden truncate text-xs text-muted lg:block">{t(`stage.${s}.desc` as DictKey)}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function TopMatches() {
  const { t } = useI18n();
  const q = useQuery("jobs:top", () => api.jobs({ sort: "score", limit: 5 }), { interval: 60000 });
  return (
    <Card aria-labelledby="top-h">
      <SectionHeader id="top-h" title={t("home.topMatches")} action={<Link href="/jobs" className="text-sm font-medium text-accent hover:underline">{t("common.viewAll")}</Link>} />
      {q.loading ? <SkeletonList rows={4} /> : q.error && !q.data ? <ErrorState error={q.error} onRetry={q.refetch} compact /> :
        !q.data!.items.length ? <Empty icon={<IBriefcase />} title={t("home.noMatches")} desc={t("home.noMatchesDesc")} /> : (
          <ul className="divide-y divide-line border-t border-line" data-testid="top-matches">{q.data!.items.map((i) => <JobRow key={i.job.id} item={i} />)}</ul>
        )}
    </Card>
  );
}

function ApprovalsPreview() {
  const { t } = useI18n();
  const q = useApprovals();
  if (!q.data?.items.length) return null;
  return (
    <Card aria-labelledby="appr-h">
      <SectionHeader id="appr-h" title={t("home.approvals")} desc={t("appr.cap", { sent: q.data.sent_today, cap: q.data.daily_cap, remaining: q.data.remaining })}
        action={<ApproveAllButton data={q.data} />} />
      <ApprovalList limit={3} />
      {q.data.items.length > 3 && <div className="border-t border-line px-5 py-3"><Link href="/approvals" className="text-sm font-medium text-accent hover:underline">{t("common.viewAll")}</Link></div>}
    </Card>
  );
}

export default function HomePage() {
  const { t } = useI18n();
  const me = useMe();
  const name = me.data?.display_name?.split(" ")[0];
  const running = me.data?.search_status === "running";
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight" dir="auto">{name ? t("home.greetingName", { name }) : t("home.greeting")}</h1>
        <p className="mt-1 text-sm text-muted">{t("home.sub")}</p>
      </header>
      <StatusBar />
      <Counters />
      <Pipeline />
      <MissingFacts />
      <ApprovalsPreview />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3"><TopMatches /></div>
        <Card aria-labelledby="act-h" className="lg:col-span-2">
          <SectionHeader id="act-h" title={<span className="inline-flex items-center gap-2">{t("home.activity")}{running && <Badge tone="accent"><span className="size-1.5 animate-pulse rounded-full bg-current" />{t("act.live")}</Badge>}</span>}
            action={<Link href="/activity" className="text-sm font-medium text-accent hover:underline">{t("common.viewAll")}</Link>} />
          <div className="border-t border-line"><ActivityFeed limit={8} live={running} /></div>
        </Card>
      </div>
      <Card aria-labelledby="contacts-h">
        <SectionHeader id="contacts-h" title={t("home.contacts")} desc={t("contacts.desc")} action={<Link href="/contacts" className="text-sm font-medium text-accent hover:underline">{t("common.viewAll")}</Link>} />
        <ContactList limit={3} verified />
      </Card>
    </div>
  );
}
