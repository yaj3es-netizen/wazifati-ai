"use client";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/dict/en";
import type { BreakdownKey, Job, JobListItem, Match } from "@/lib/types";
import { IExternal, IPin } from "./icons";
import { Badge, ScoreBadge, cx, scoreTone } from "./ui";

export const BD_KEYS: BreakdownKey[] = ["skills", "experience", "title", "location", "salary", "education", "eligibility"];

/** Map known missing-fact keys to readable labels. */
export function missingLabel(key: string, lang: "ar" | "en") {
  const m: Record<string, [string, string]> = {
    work_authorization: ["الوضع النظامي للعمل", "work authorisation"],
    nationality: ["الجنسية", "nationality"],
    professional_license: ["الترخيص المهني", "professional licence"],
    min_salary_sar: ["الحد الأدنى للراتب", "minimum salary"],
    sponsorship: ["الكفالة", "sponsorship"],
  };
  const v = m[key];
  return v ? (lang === "ar" ? v[0] : v[1]) : key.replace(/_/g, " ");
}

const cleanPlace = (s: string | null) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean).join(", ") : "");

export function JobMeta({ job }: { job: Job }) {
  const { t, ago } = useI18n();
  const place = cleanPlace(job.location) || cleanPlace(job.city);
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
      <span className="truncate font-medium text-fg" dir="auto">{job.company_name}</span>
      {place && <span className="inline-flex items-center gap-1" dir="auto"><IPin size={14} />{place}</span>}
      {job.remote && <Badge tone="accent">{t("common.remote")}</Badge>}
      {job.posted_at && <span>{t("job.posted", { date: ago(job.posted_at) })}</span>}
    </p>
  );
}

export function JobRow({ item }: { item: JobListItem }) {
  const { t } = useI18n();
  const { job, match } = item;
  return (
    <li className="group relative flex items-center gap-4 px-5 py-4 hover:bg-subtle/60">
      <ScoreBadge score={match.score} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-medium" dir="auto">
          <Link href={`/jobs/${job.id}`} className="after:absolute after:inset-0 focus-visible:outline-none group-focus-within:underline">{job.title}</Link>
        </h3>
        <JobMeta job={job} />
      </div>
      <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
        <Badge tone={match.stage === "interview" || match.stage === "submitted" ? "ok" : match.stage === "prepared" ? "accent" : "neutral"}>{t(`stage.${match.stage}` as DictKey)}</Badge>
        {match.eligibility === "unknown" && <Badge tone="warn">{t("job.elig.unknown")}</Badge>}
      </div>
    </li>
  );
}

export function Breakdown({ match }: { match: Match }) {
  const { t, num } = useI18n();
  return (
    <dl className="space-y-3">
      {BD_KEYS.map((k) => {
        const b = match.breakdown[k];
        if (!b) return null;
        const pct = b.max ? Math.round((b.score / b.max) * 100) : 0;
        const tone = scoreTone(pct);
        return (
          <div key={k} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3">
            <dt className="text-sm font-medium">{t(`bd.${k}` as DictKey)}</dt>
            <dd className="text-sm tabular text-muted"><span className="ltr-nums">{num(b.score)}/{num(b.max)}</span></dd>
            <dd className="col-span-2">
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
                <div className={cx("h-full rounded-full", tone === "ok" ? "bg-ok" : tone === "accent" ? "bg-accent" : "bg-warn")} style={{ width: `${pct}%` }} />
              </div>
              {b.detail && <p className="mt-1 text-xs text-muted" dir="auto">{b.detail}</p>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function OfficialLink({ job, className }: { job: Job; className?: string }) {
  const { t } = useI18n();
  return (
    <a href={job.url} target="_blank" rel="noopener noreferrer" className={cx("inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline", className)}>
      {t("jobs.official")}<IExternal size={14} />
    </a>
  );
}
