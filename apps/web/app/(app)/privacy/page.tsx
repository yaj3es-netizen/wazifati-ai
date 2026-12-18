"use client";
import { useState } from "react";
import { IDownload, ILogout, ITrash } from "@/components/icons";
import { Badge, Button, ButtonLink, Card, Empty, ErrorState, InlineError, PageHeader, SectionHeader, SkeletonList, inputCls, useAction, useToast } from "@/components/ui";
import { api, hardNavigate } from "@/lib/api";
import type { DictKey } from "@/lib/dict/en";
import { useI18n } from "@/lib/i18n";
import { setData, useQuery } from "@/lib/query";
import type { Consent } from "@/lib/types";

function Consents() {
  const { t, date } = useI18n();
  const toast = useToast();
  const q = useQuery("consents", api.consents);
  const act = useAction(api.setConsent);
  if (q.loading) return <SkeletonList rows={3} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.refetch} compact />;
  // Latest row per purpose wins.
  const latest = new Map<string, Consent>();
  for (const c of q.data!.items) {
    const prev = latest.get(c.purpose);
    if (!prev || prev.created_at < c.created_at) latest.set(c.purpose, c);
  }
  if (!latest.size) return <Empty title={t("priv.noConsents")} />;
  return (
    <>
      <ul className="divide-y divide-line border-t border-line" data-testid="consents">
        {[...latest.values()].map((c) => (
          <li key={c.purpose} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div>
              <p className="text-sm font-medium">{t(`priv.purpose.${c.purpose}` as DictKey).startsWith("priv.") ? c.purpose : t(`priv.purpose.${c.purpose}` as DictKey)}</p>
              <p className="text-xs text-muted">{date(c.created_at)} · v{c.text_version}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={c.granted ? "ok" : "neutral"}>{c.granted ? t("priv.granted") : t("priv.withdrawn")}</Badge>
              <Button size="sm" variant={c.granted ? "ghost" : "secondary"} disabled={act.pending} onClick={async () => {
                const r = await act.run(c.purpose, !c.granted);
                if (r) { setData<{ items: Consent[] }>("consents", (p) => p && { items: [...p.items, r] }); toast(t("common.saved")); }
              }}>{c.granted ? t("priv.withdraw") : t("priv.grant")}</Button>
            </div>
          </li>
        ))}
      </ul>
      <div className="px-5"><InlineError error={act.error} /></div>
    </>
  );
}

export default function PrivacyPage() {
  const { t } = useI18n();
  const [confirm, setConfirm] = useState("");
  const del = useAction(api.deleteMe);
  const out = useAction(() => api.logout(true));
  return (
    <div className="space-y-6">
      <PageHeader title={t("priv.title")} desc={t("priv.desc")} />
      <Card aria-labelledby="cons-h">
        <SectionHeader id="cons-h" title={t("priv.consents")} />
        <Consents />
      </Card>
      <Card aria-labelledby="exp-h">
        <SectionHeader id="exp-h" title={t("priv.export")} desc={t("priv.exportDesc")} />
        <div className="flex flex-wrap gap-2 px-5 pb-5">
          <ButtonLink href={api.exportUrl}><IDownload size={16} />{t("priv.download")}</ButtonLink>
          <Button variant="ghost" loading={out.pending} onClick={async () => { if (await out.run()) hardNavigate("/onboarding"); }}><ILogout size={16} />{t("priv.signOutAll")}</Button>
        </div>
      </Card>
      <Card aria-labelledby="del-h" className="border-bad/40">
        <SectionHeader id="del-h" title={t("priv.delete")} desc={t("priv.deleteDesc")} />
        <form className="space-y-3 px-5 pb-5" onSubmit={async (e) => {
          e.preventDefault();
          if (confirm !== "DELETE") return;
          if (await del.run()) {
            localStorage.clear();
            hardNavigate("/onboarding");
          }
        }}>
          <div className="max-w-xs space-y-1.5">
            <label htmlFor="del-confirm" className="block text-sm font-medium">{t("priv.deleteConfirmLabel")}</label>
            <input id="del-confirm" dir="ltr" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputCls} />
          </div>
          <Button type="submit" variant="danger" disabled={confirm !== "DELETE"} loading={del.pending}><ITrash size={16} />{t("priv.deleteButton")}</Button>
          <InlineError error={del.error} />
        </form>
      </Card>
    </div>
  );
}
