"use client";
import { useState } from "react";
import { api, type ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { invalidate, setData, useQuery } from "@/lib/query";
import type { ApprovalItem, ApprovalsList, ApproveResult } from "@/lib/types";
import { IFile, IGoogle, IInbox, IMail } from "./icons";
import { Badge, Button, ButtonLink, Empty, ErrorState, InlineError, SkeletonList, cx, inputCls, useAction, useToast } from "./ui";

export function useApprovals() {
  return useQuery("approvals", api.approvals, { interval: 30000 });
}

function resultText(r: ApproveResult, t: ReturnType<typeof useI18n>["t"]) {
  const parts = [t("appr.sentResult", { sent: r.sent })];
  if (r.failed) parts.push(t("appr.failedResult", { n: r.failed }));
  if (r.skipped_quota) parts.push(t("appr.skippedResult", { n: r.skipped_quota }));
  return parts.join(" · ");
}

/** One-tap batch approval. */
export function ApproveAllButton({ data, size = "md" }: { data: ApprovalsList; size?: "md" | "lg" | "sm" }) {
  const { t, num } = useI18n();
  const toast = useToast();
  const act = useAction(() => api.approve("all"));
  if (!data.items.length || !data.gmail_connected) return null;
  return (
    <div>
      <Button variant="primary" size={size} loading={act.pending} data-testid="approve-all"
        onClick={async () => {
          const r = await act.run();
          if (r) {
            toast(resultText(r, t), r.failed ? "bad" : "ok");
            invalidate("approvals", "stats", "pipeline", "activity", "jobs");
          }
        }}>
        {t("appr.approveAll", { n: num(data.items.length) })}
      </Button>
      <InlineError error={act.error} />
    </div>
  );
}

export function GmailNeeded() {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-warn-soft px-4 py-3 text-sm text-warn">
      <span>{t("appr.gmailNeeded")}</span>
      <ButtonLink href={api.googleStartUrl("gmail", "/approvals")} size="sm"><IGoogle size={16} />{t("appr.connectGmail")}</ButtonLink>
    </div>
  );
}

function ApprovalCard({ item, gmail }: { item: ApprovalItem; gmail: boolean }) {
  const { t, ago } = useI18n();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(item.subject);
  const [body, setBody] = useState(item.body);
  const save = useAction((s: string, b: string) => api.editApproval(item.id, { subject: s, body: b }));
  const send = useAction(() => api.approve([item.id]));
  const reject = useAction(() => api.rejectApproval(item.id));
  const err = (save.error || send.error || reject.error) as ApiError | null;
  const src = item.contact?.evidence?.[0]?.source_type;

  return (
    <li className="px-5 py-4" data-testid="approval-item">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium" dir="auto">{item.job.title}</p>
          <p className="text-sm text-muted" dir="auto">{item.job.company_name}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span>{t("appr.to")}: <bdi className="text-fg">{item.to}</bdi></span>
            {item.contact?.verified && <Badge tone="ok">{t("common.verified")}</Badge>}
            {src && <span className="text-xs">{t("appr.viaContact", { source: t(`src.${src}` as "src.official_site") })}</span>}
            <span className="text-xs">· {ago(item.created_at)}</span>
          </p>
        </div>
      </div>

      {editing ? (
        <form className="mt-3 space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          const r = await save.run(subject, body);
          if (r) {
            setData<ApprovalsList>("approvals", (p) => p && { ...p, items: p.items.map((x) => (x.id === item.id ? r : x)) });
            setEditing(false);
            toast(t("common.saved"));
          }
        }}>
          <div>
            <label htmlFor={`s-${item.id}`} className="mb-1 block text-xs font-medium text-muted">{t("appr.subject")}</label>
            <input id={`s-${item.id}`} dir="auto" value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor={`b-${item.id}`} className="mb-1 block text-xs font-medium text-muted">{t("appr.body")}</label>
            <textarea id={`b-${item.id}`} dir="auto" rows={9} value={body} onChange={(e) => setBody(e.target.value)} className={cx(inputCls, "h-auto py-2 leading-relaxed")} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={save.pending}>{t("common.save")}</Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setEditing(false); setSubject(item.subject); setBody(item.body); }}>{t("common.cancel")}</Button>
          </div>
        </form>
      ) : (
        <details className="mt-3 rounded-[10px] border border-line bg-subtle/50">
          <summary className="cursor-pointer list-none px-3 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2"><IMail size={16} className="shrink-0 text-muted" /><span className="truncate font-medium" dir="auto">{item.subject}</span></span>
          </summary>
          <div className="border-t border-line px-3 py-3">
            <p className="natural whitespace-pre-wrap text-sm leading-relaxed" dir="auto">{item.body}</p>
            {item.attachment && <p className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-surface px-2 py-1 text-xs text-muted"><IFile size={14} />{t("appr.attachment")}: <bdi>{item.attachment}</bdi></p>}
          </div>
        </details>
      )}

      {!editing && (
        <div className="mt-3 flex flex-wrap gap-2">
          {gmail && (
            <Button variant="primary" size="sm" loading={send.pending} onClick={async () => {
              const r = await send.run();
              if (r) { toast(resultText(r, t), r.failed ? "bad" : "ok"); invalidate("approvals", "stats", "activity", "pipeline"); }
            }}>{t("appr.approveOne")}</Button>
          )}
          <Button size="sm" onClick={() => setEditing(true)}>{t("common.edit")}</Button>
          <Button variant="ghost" size="sm" loading={reject.pending} onClick={async () => {
            const r = await reject.run();
            if (r) {
              setData<ApprovalsList>("approvals", (p) => p && { ...p, items: p.items.filter((x) => x.id !== item.id) });
              toast(t("appr.rejected"));
              invalidate("stats");
            }
          }}>{t("appr.reject")}</Button>
        </div>
      )}
      <InlineError error={err} />
    </li>
  );
}

export function ApprovalList({ limit, bordered = true }: { limit?: number; bordered?: boolean }) {
  const { t } = useI18n();
  const q = useApprovals();
  if (q.loading) return <SkeletonList rows={2} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.refetch} compact />;
  const data = q.data!;
  if (!data.items.length) return <Empty icon={<IInbox />} title={t("appr.empty")} desc={t("appr.emptyDesc")} />;
  const items = limit ? data.items.slice(0, limit) : data.items;
  return (
    <>
      {!data.gmail_connected && <div className="px-5 py-3"><GmailNeeded /></div>}
      <ul className={cx("divide-y divide-line", bordered && "border-t border-line")}>
        {items.map((i) => <ApprovalCard key={i.id} item={i} gmail={data.gmail_connected} />)}
      </ul>
    </>
  );
}
