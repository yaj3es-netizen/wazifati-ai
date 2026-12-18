"use client";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { invalidate, useQuery } from "@/lib/query";
import type { Contact } from "@/lib/types";
import type { DictKey } from "@/lib/dict/en";
import { ICheck, IExternal, IMail, IUsers } from "./icons";
import { Badge, Button, Empty, ErrorState, InlineError, SkeletonList, useAction, useToast } from "./ui";

const host = (u: string) => {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; }
};

export function ContactRow({ c }: { c: Contact }) {
  const { t, num, date } = useI18n();
  const toast = useToast();
  const dnc = useAction(() => api.doNotContact(c.id));
  return (
    <li className="px-5 py-4" data-testid="contact-item">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-subtle text-muted"><IUsers size={17} /></span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium" dir="auto">{c.name || t(`contacts.kind.${c.kind}` as DictKey)}</span>
            {c.verified ? <Badge tone="ok"><ICheck size={12} />{t("common.verified")}</Badge> : <Badge>{t("common.unverified")}</Badge>}
            {c.do_not_contact && <Badge tone="bad">{t("contacts.dncDone")}</Badge>}
          </p>
          <p className="text-sm text-muted" dir="auto">{[c.role, c.company_name].filter(Boolean).join(" · ")}</p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1.5 text-accent hover:underline"><IMail size={14} /><bdi>{c.email}</bdi></a>}
            {c.phone && <a href={`tel:${c.phone}`} className="ltr-nums text-accent hover:underline">{c.phone}</a>}
            <span className="text-xs text-muted">{t("contacts.confidence", { n: num(Math.round(c.confidence * 100)) })}</span>
          </div>
          {c.evidence?.length > 0 && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-xs font-medium text-muted hover:text-fg">{t("contacts.evidence")} ({num(c.evidence.length)})</summary>
              <ul className="mt-2 space-y-2">
                {c.evidence.map((e, i) => (
                  <li key={i} className="rounded-[10px] border border-line bg-subtle/50 px-3 py-2">
                    <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <Badge tone="accent">{t(`src.${e.source_type}` as DictKey) === `src.${e.source_type}` ? e.source_type : t(`src.${e.source_type}` as DictKey)}</Badge>
                      <a href={e.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline"><bdi>{host(e.source_url)}</bdi><IExternal size={12} /></a>
                      {e.verification && <span>· {e.verification}</span>}
                      <span>· {t("contacts.found", { date: date(e.found_at) })}</span>
                    </p>
                    {e.snippet && <p className="mt-1 text-xs leading-relaxed" dir="auto">“{e.snippet}”</p>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {!c.do_not_contact && (
            <Button variant="ghost" size="sm" className="-ms-3 mt-1 text-muted" loading={dnc.pending} onClick={async () => {
              if (await dnc.run()) { toast(t("contacts.dncDone")); invalidate("contacts"); }
            }}>{t("contacts.dnc")}</Button>
          )}
        </div>
      </div>
      <InlineError error={dnc.error} />
    </li>
  );
}

export function ContactList({ limit = 50, verified }: { limit?: number; verified?: boolean }) {
  const { t } = useI18n();
  const q = useQuery(`contacts:${limit}:${verified ? 1 : 0}`, () => api.contacts({ limit, verified: verified || undefined }));
  if (q.loading) return <SkeletonList rows={3} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.refetch} compact />;
  if (!q.data!.items.length) return <Empty icon={<IUsers />} title={t("contacts.empty")} desc={t("contacts.emptyDesc")} />;
  return <ul className="divide-y divide-line border-t border-line">{q.data!.items.map((c) => <ContactRow key={c.id} c={c} />)}</ul>;
}
