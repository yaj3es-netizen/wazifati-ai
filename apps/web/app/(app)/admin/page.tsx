"use client";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Empty, ErrorState, InlineError, PageHeader, SectionHeader, SkeletonList, Switch, cx, inputCls, useAction, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import type { DictKey } from "@/lib/dict/en";
import { useI18n } from "@/lib/i18n";
import { setData, useQuery } from "@/lib/query";
import type { AdminConfig } from "@/lib/types";

const label = (t: (k: DictKey) => string, prefix: string, k: string) => {
  const s = t(`${prefix}.${k}` as DictKey);
  return s.startsWith(prefix) ? k.replace(/_/g, " ") : s;
};

function ConfigEditor({ cfg }: { cfg: AdminConfig }) {
  const { t } = useI18n();
  const toast = useToast();
  const [draft, setDraft] = useState<AdminConfig>(cfg);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDraft(cfg), [cfg]);
  const save = useAction(api.adminPatch);
  const dirty = JSON.stringify(draft) !== JSON.stringify(cfg);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await save.run({ quotas: draft.quotas, features: draft.features, tunables: draft.tunables });
    if (r) { setData<AdminConfig>("admin:config", () => r); toast(t("common.saved")); }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card aria-labelledby="q-h">
        <SectionHeader id="q-h" title={t("adm.quotas")} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(draft.quotas).map(([k, v]) => (
            <div key={k}>
              <label htmlFor={`q-${k}`} className="mb-1 block text-sm font-medium">{label(t, "adm.q", k)}</label>
              <input id={`q-${k}`} type="number" min={0} inputMode="numeric" value={v} className={cx(inputCls, "tabular")}
                onChange={(e) => setDraft((d) => ({ ...d, quotas: { ...d.quotas, [k]: Number(e.target.value) } }))} />
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card aria-labelledby="f-h">
          <SectionHeader id="f-h" title={t("adm.features")} />
          <div className="divide-y divide-line px-5 pb-2">
            {Object.entries(draft.features).map(([k, v]) => (
              <Switch key={k} checked={v} label={<span dir="ltr" className="inline-block first-letter:uppercase">{k.replace(/_/g, " ")}</span>}
                onChange={(nv) => setDraft((d) => ({ ...d, features: { ...d.features, [k]: nv } }))} />
            ))}
          </div>
        </Card>
        <div className="space-y-6">
          <Card aria-labelledby="t-h">
            <SectionHeader id="t-h" title={t("adm.tunables")} />
            <div className="space-y-3 px-5 pb-5">
              {Object.entries(draft.tunables).map(([k, v]) => typeof v === "boolean" ? (
                <Switch key={k} checked={v} label={label(t, "adm.t", k)} onChange={(nv) => setDraft((d) => ({ ...d, tunables: { ...d.tunables, [k]: nv } }))} />
              ) : (
                <div key={k}>
                  <label htmlFor={`t-${k}`} className="mb-1 block text-sm font-medium">{label(t, "adm.t", k)}</label>
                  <input id={`t-${k}`} type="number" min={0} value={v} className={cx(inputCls, "tabular")}
                    onChange={(e) => setDraft((d) => ({ ...d, tunables: { ...d.tunables, [k]: Number(e.target.value) } }))} />
                </div>
              ))}
            </div>
          </Card>
          <Card aria-labelledby="k-h">
            <SectionHeader id="k-h" title={t("adm.keys")} />
            <ul className="flex flex-wrap gap-2 px-5 pb-5">
              {Object.entries(cfg.keys).map(([k, v]) => (
                <li key={k}><Badge tone={v ? "ok" : "neutral"}><span dir="ltr">{k}</span>{typeof v === "string" || typeof v === "number" ? <span dir="ltr">: {String(v)}</span> : null}</Badge></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface/95 p-3 shadow-lg backdrop-blur md:bottom-4">
        <Button type="submit" variant="primary" disabled={!dirty} loading={save.pending}>{t("adm.saveChanges")}</Button>
        <InlineError error={save.error} />
      </div>
    </form>
  );
}

function Usage() {
  const { t, num } = useI18n();
  const q = useQuery("admin:usage", () => api.adminUsage());
  if (q.loading) return <SkeletonList rows={2} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.refetch} compact />;
  const d = q.data!;
  return (
    <dl className="-me-px -mb-px flex flex-wrap border-t border-line" data-testid="admin-usage">
      {Object.entries(d.totals).map(([k, v]) => (
        <div key={k} className="flex-1 basis-1/2 border-b border-e border-line px-5 py-3 sm:basis-1/4">
          <dt className="text-xs text-muted">{label(t, "adm.q", k)}</dt>
          <dd className="text-xl font-semibold tabular">{num(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Users() {
  const { t, ago, num } = useI18n();
  const toast = useToast();
  const q = useQuery("admin:users", () => api.adminUsers());
  const pause = useAction(api.adminPauseUser);
  if (q.loading) return <SkeletonList rows={3} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.refetch} compact />;
  if (!q.data!.items.length) return <Empty title={t("adm.noUsers")} />;
  return (
    <div className="relative overflow-x-auto border-t border-line">
      <table className="w-full text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th scope="col" className="px-5 py-2 text-start font-medium">{t("adm.col.email")}</th>
            <th scope="col" className="px-3 py-2 text-start font-medium">{t("adm.col.status")}</th>
            <th scope="col" className="px-3 py-2 text-start font-medium">{t("adm.col.apps")}</th>
            <th scope="col" className="px-3 py-2 text-start font-medium">{t("adm.col.lastRun")}</th>
            <th scope="col" className="px-5 py-2"><span className="sr-only">{t("adm.pauseUser")}</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {q.data!.items.map((u) => (
            <tr key={u.id}>
              <td className="max-w-56 truncate px-5 py-2.5"><bdi>{u.email ?? t("adm.guest")}</bdi></td>
              <td className="px-3 py-2.5"><Badge tone={u.search_status === "paused" ? "warn" : u.search_status === "idle" ? "neutral" : "ok"}>{u.search_status}</Badge></td>
              <td className="px-3 py-2.5 tabular">{num(u.applications)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-muted">{ago(u.last_run_at)}</td>
              <td className="px-5 py-2.5 text-end">
                {u.search_status !== "paused" && u.search_status !== "idle" && (
                  <Button size="sm" variant="ghost" disabled={pause.pending} onClick={async () => { if (await pause.run(u.id)) { toast(t("common.saved")); void q.refetch(); } }}>{t("adm.pauseUser")}</Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Runs() {
  const { t, ago } = useI18n();
  const q = useQuery("admin:runs", () => api.adminRuns("error", 20));
  if (q.loading) return <SkeletonList rows={2} />;
  if (q.error && !q.data) return <ErrorState error={q.error} onRetry={q.refetch} compact />;
  if (!q.data!.items.length) return <Empty title={t("adm.noRuns")} />;
  return (
    <ul className="divide-y divide-line border-t border-line">
      {q.data!.items.map((r) => (
        <li key={r.id} className="px-5 py-3 text-sm">
          <p className="flex flex-wrap items-center gap-2"><Badge tone="bad">{r.agent}</Badge><span className="text-xs text-muted">{ago(r.started_at)}</span></p>
          {r.error && <p className="mt-1 break-words font-mono text-xs text-muted" dir="ltr">{r.error}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function AdminPage() {
  const { t } = useI18n();
  const cfg = useQuery("admin:config", api.adminConfig);
  if (cfg.error?.status === 403 || cfg.error?.status === 401) {
    return <div><PageHeader title={t("adm.title")} /><Card><Empty title={t("adm.forbidden")} /></Card></div>;
  }
  return (
    <div className="space-y-6">
      <PageHeader title={t("adm.title")} desc={t("adm.desc")} />
      <Card aria-labelledby="u-h" className="overflow-hidden"><SectionHeader id="u-h" title={t("adm.usage")} /><Usage /></Card>
      {cfg.loading ? <Card><SkeletonList rows={4} /></Card> : cfg.error && !cfg.data ? <Card><ErrorState error={cfg.error} onRetry={cfg.refetch} /></Card> : <ConfigEditor cfg={cfg.data!} />}
      <Card aria-labelledby="us-h"><SectionHeader id="us-h" title={t("adm.users")} /><Users /></Card>
      <Card aria-labelledby="r-h"><SectionHeader id="r-h" title={t("adm.runs")} /><Runs /></Card>
    </div>
  );
}
