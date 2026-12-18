"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ContactRow } from "@/components/contacts";
import { IArrow, ICheck, IExternal, IInfo } from "@/components/icons";
import { Breakdown, JobMeta, OfficialLink, missingLabel } from "@/components/jobs";
import { Badge, Button, Card, Empty, ErrorState, InlineError, ScoreBadge, SectionHeader, Skeleton, cx, inputCls, useAction, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import type { DictKey } from "@/lib/dict/en";
import { useI18n } from "@/lib/i18n";
import { invalidate, setData, useQuery } from "@/lib/query";
import type { Application, JobDetail } from "@/lib/types";

function ApplicationPanel({ detail }: { detail: JobDetail }) {
  const { t, date, lang } = useI18n();
  const toast = useToast();
  const key = `job:${detail.job.id}`;
  const app = detail.application;
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const prepare = useAction(() => api.prepareJob(detail.job.id, lang));
  const saveAnswers = useAction((id: string, a: { id: string; answer: string }[]) => api.answerApplication(id, a));
  const status = useAction((id: string, s: string) => api.setApplicationStatus(id, s));
  const submitted = useAction((id: string) => api.markSubmitted(id));
  const update = (a: Application) => { setData<JobDetail>(key, (p) => p && { ...p, application: a }); invalidate("stats", "pipeline", "jobs", "activity"); };

  if (detail.job.apply_mode === "external_only" && !app) {
    return (
      <Card aria-labelledby="app-h">
        <SectionHeader id="app-h" title={t("job.application")} />
        <div className="space-y-3 px-5 pb-5">
          <p className="text-sm text-muted">{t("error.external_only")}</p>
          <a href={detail.job.apply_url || detail.job.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-accent px-4 text-sm font-medium text-accent-fg">
            {t("job.applyMode.external_only")}<IExternal size={15} />
          </a>
        </div>
      </Card>
    );
  }

  if (!app) {
    return (
      <Card aria-labelledby="app-h">
        <SectionHeader id="app-h" title={t("job.application")} desc={t(`job.applyMode.${detail.job.apply_mode}` as DictKey)} />
        <div className="px-5 pb-5">
          <Button variant="primary" loading={prepare.pending} onClick={async () => { const r = await prepare.run(); if (r) update(r.application); }}>{t("job.prepare")}</Button>
          <InlineError error={prepare.error} />
        </div>
      </Card>
    );
  }

  const needs = app.answers.filter((a) => a.needs_user);
  const closed = ["submitted", "interview", "rejected", "offer", "withdrawn"].includes(app.status);
  return (
    <Card aria-labelledby="app-h">
      <SectionHeader id="app-h" title={t("job.application")}
        action={<Badge tone={app.status === "needs_info" || app.status === "paused" ? "warn" : closed ? "ok" : "accent"}>{t(`status.${app.status}` as DictKey)}</Badge>}
        desc={app.submitted_at ? t("job.submittedAt", { date: date(app.submitted_at) }) : t(`job.applyMode.${app.route}` as DictKey)} />
      <div className="space-y-5 px-5 pb-5">
        {app.pause_reason && (
          <p className="flex items-center gap-2 rounded-[10px] bg-warn-soft px-3 py-2 text-sm text-warn">
            <IInfo size={16} />{t("job.pauseReason", { reason: t(`pause.${app.pause_reason}` as DictKey).startsWith("pause.") ? app.pause_reason : t(`pause.${app.pause_reason}` as DictKey) })}
          </p>
        )}
        {app.claim_check?.checked > 0 && (
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <ICheck size={16} className="text-ok" />{t("job.claimCheck", { checked: app.claim_check.checked })}
            {app.claim_check.removed?.length > 0 && <Badge tone="warn">{t("job.claimRemoved", { n: app.claim_check.removed.length })}</Badge>}
          </p>
        )}

        {needs.length > 0 && !closed && (
          <form className="space-y-3 rounded-[12px] border border-warn/40 p-4" onSubmit={async (e) => {
            e.preventDefault();
            const list = needs.map((a) => ({ id: a.id, answer: (answers[a.id] ?? "").trim() })).filter((a) => a.answer);
            if (!list.length) return;
            const r = await saveAnswers.run(app.id, list);
            if (r) { update(r); setAnswers({}); toast(t("common.saved")); }
          }}>
            <p className="text-sm font-medium text-warn">{t("job.answerNeeded")}</p>
            {needs.map((a) => (
              <div key={a.id}>
                <label htmlFor={`ans-${a.id}`} className="mb-1 block text-sm" dir="auto">{a.question}</label>
                <input id={`ans-${a.id}`} dir="auto" value={answers[a.id] ?? ""} onChange={(e) => setAnswers((x) => ({ ...x, [a.id]: e.target.value }))} className={inputCls} />
              </div>
            ))}
            <Button type="submit" variant="primary" size="sm" loading={saveAnswers.pending}>{t("job.saveAnswers")}</Button>
            <InlineError error={saveAnswers.error} />
          </form>
        )}

        {app.cover_letter && (
          <details className="rounded-[12px] border border-line" open={!closed}>
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">{t("job.coverLetter")}{app.cover_letter.title && <span className="font-normal text-muted"> · <bdi>{app.cover_letter.title}</bdi></span>}</summary>
            <p className="natural whitespace-pre-wrap border-t border-line px-4 py-3 text-sm leading-relaxed" dir="auto" lang={app.cover_letter.lang}>{app.cover_letter.content}</p>
          </details>
        )}

        {app.answers.filter((a) => !a.needs_user).length > 0 && (
          <details className="rounded-[12px] border border-line">
            <summary className="cursor-pointer px-4 py-3 text-sm font-medium">{t("job.answers")}</summary>
            <dl className="divide-y divide-line border-t border-line">
              {app.answers.filter((a) => !a.needs_user).map((a) => (
                <div key={a.id} className="px-4 py-3 text-sm">
                  <dt className="text-muted" dir="auto">{a.question}</dt>
                  <dd className="mt-0.5" dir="auto">{a.answer}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}

        <div className="flex flex-wrap gap-2">
          {!closed && (
            <Button size="sm" loading={submitted.pending} onClick={async () => { const r = await submitted.run(app.id); if (r) update(r); }}>{t("job.markSubmitted")}</Button>
          )}
          {(app.status === "submitted" || app.status === "approved") && (
            <>
              <Button size="sm" loading={status.pending} onClick={async () => { const r = await status.run(app.id, "interview"); if (r) update(r); }}>{t("job.markInterview")}</Button>
              <Button variant="ghost" size="sm" onClick={async () => { const r = await status.run(app.id, "rejected"); if (r) update(r); }}>{t("job.markRejected")}</Button>
            </>
          )}
        </div>
        <InlineError error={submitted.error || status.error} />
      </div>
    </Card>
  );
}

export default function JobPage() {
  const { t, lang, date, num } = useI18n();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const q = useQuery(`job:${id}`, () => api.job(id));
  const dismiss = useAction(() => api.dismissJob(id));

  const back = (
    <Link href="/jobs" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
      <IArrow size={15} className="rotate-180" />{t("job.back")}
    </Link>
  );

  if (q.loading) {
    return <div>{back}<Card className="space-y-3 p-6" aria-label={t("common.loading")}><Skeleton className="h-7 w-2/3" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-32 w-full" /></Card></div>;
  }
  if (q.error && !q.data) {
    return <div>{back}<Card>{q.error.status === 404 ? <Empty title={t("job.notFound")} /> : <ErrorState error={q.error} onRetry={q.refetch} />}</Card></div>;
  }
  const d = q.data!;
  const { job, match } = d;
  const salary = job.salary?.min || job.salary?.max ? `${num(job.salary.min)}–${num(job.salary.max)} ${job.salary.currency ?? ""}` : null;

  return (
    <div>
      {back}
      <div className="mb-6 flex flex-wrap items-start gap-4">
        <ScoreBadge score={match.score} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold tracking-tight" dir="auto">{job.title}</h1>
          <div className="mt-1"><JobMeta job={job} /></div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <OfficialLink job={job} />
            {job.apply_url && job.apply_url !== job.url && (
              <a href={job.apply_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg hover:underline">{t("jobs.apply")}<IExternal size={14} /></a>
            )}
            {job.deadline && <Badge tone="warn">{t("job.deadline", { date: date(job.deadline) })}</Badge>}
            {salary && <Badge>{t("job.salary")}: <span className="ltr-nums">{salary}</span></Badge>}
            <Button variant="ghost" size="sm" className="ms-auto" loading={dismiss.pending} onClick={async () => {
              if (await dismiss.run()) { toast(t("jobs.dismissed")); invalidate("jobs", "stats", "pipeline"); router.push("/jobs"); }
            }}>{t("jobs.dismiss")}</Button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <ApplicationPanel detail={d} />
          {job.description && (
            <Card aria-labelledby="desc-h">
              <SectionHeader id="desc-h" title={t("job.description")} />
              <p className="natural whitespace-pre-line px-5 pb-5 text-sm leading-relaxed" dir="auto">{job.description}</p>
            </Card>
          )}
          {d.contacts.length > 0 && (
            <Card aria-labelledby="jc-h">
              <SectionHeader id="jc-h" title={t("home.contacts")} />
              <ul className="divide-y divide-line border-t border-line">{d.contacts.map((c) => <ContactRow key={c.id} c={c} />)}</ul>
            </Card>
          )}
        </div>
        <div className="space-y-6 lg:col-span-2">
          <Card aria-labelledby="bd-h">
            <SectionHeader id="bd-h" title={t("job.breakdown")} action={<span className="text-sm font-semibold tabular"><span className="ltr-nums">{num(match.score)}/100</span></span>} />
            <div className="px-5 pb-5"><Breakdown match={match} /></div>
          </Card>
          <Card aria-labelledby="el-h">
            <SectionHeader id="el-h" title={t("job.eligibility")} action={<Badge tone={match.eligibility === "ok" ? "ok" : match.eligibility === "fail" ? "bad" : "warn"}>{t(`job.elig.${match.eligibility}` as DictKey)}</Badge>} />
            <div className="space-y-3 px-5 pb-5 text-sm">
              {match.missing.length > 0 && (
                <p className="text-warn">{t("job.missing", { items: match.missing.map((m) => missingLabel(m, lang)).join("، ") })} · <Link href="/home" className="underline">{t("common.edit")}</Link></p>
              )}
              {match.reasons.length > 0 && (
                <div>
                  <p className="mb-1.5 font-medium">{t("job.reasons")}</p>
                  <ul className="space-y-1.5">
                    {match.reasons.map((r) => <li key={r} className="flex gap-2" dir="auto"><ICheck size={15} className="mt-1 shrink-0 text-ok" />{r}</li>)}
                  </ul>
                </div>
              )}
            </div>
          </Card>
          {d.company && (
            <Card aria-labelledby="co-h">
              <SectionHeader id="co-h" title={t("job.company")} />
              <dl className="space-y-2 px-5 pb-5 text-sm">
                <div><dt className="text-muted">{t("job.company")}</dt><dd dir="auto" className="font-medium">{d.company.name}</dd></div>
                {d.company.website && <div><dt className="text-muted">{t("job.website")}</dt><dd><a href={d.company.website} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline"><bdi>{d.company.website.replace(/^https?:\/\//, "")}</bdi></a></dd></div>}
                {d.company.careers_url && <div><dt className="text-muted">{t("job.careers")}</dt><dd><a href={d.company.careers_url} target="_blank" rel="noopener noreferrer" className={cx("text-accent hover:underline", "break-all")}><bdi>{d.company.careers_url.replace(/^https?:\/\//, "")}</bdi></a></dd></div>}
                {d.company.phone && <div><dt className="text-muted">☎</dt><dd className="ltr-nums">{d.company.phone}</dd></div>}
              </dl>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
