"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GmailConnect, WhatsappConnect } from "@/components/connect";
import { CvUpload } from "@/components/cv-upload";
import { IActivity, IArrow, ILogout, IPin, IShield } from "@/components/icons";
import { LocationPicker } from "@/components/location-picker";
import { ThemeSelect } from "@/components/prefs";
import { Badge, Button, Card, ErrorState, InlineError, PageHeader, SectionHeader, SkeletonList, Switch, cx, inputCls, useAction, useToast } from "@/components/ui";
import { ApiError, api, hardNavigate } from "@/lib/api";
import type { DictKey } from "@/lib/dict/en";
import { useI18n } from "@/lib/i18n";
import { invalidate, setData, useQuery } from "@/lib/query";
import { useConfig, useMe } from "@/lib/session";
import type { Me, Permissions } from "@/lib/types";

function LanguageCard() {
  const { t, lang, setLang } = useI18n();
  return (
    <Card aria-labelledby="lang-h">
      <SectionHeader id="lang-h" title={`${t("set.language")} · ${t("set.appearance")}`} />
      <div className="flex flex-wrap items-center gap-4 px-5 pb-5">
        <div role="radiogroup" aria-label={t("set.language")} className="inline-flex rounded-[10px] border border-line bg-subtle p-0.5">
          {(["ar", "en"] as const).map((l) => (
            <button key={l} type="button" role="radio" aria-checked={lang === l} lang={l} onClick={() => setLang(l)}
              className={cx("h-8 rounded-[8px] px-3 text-sm", lang === l ? "bg-surface font-medium shadow-sm" : "text-muted hover:text-fg")}>
              {l === "ar" ? "العربية" : "English"}
            </button>
          ))}
        </div>
        <ThemeSelect />
      </div>
    </Card>
  );
}

function AreaCard({ me }: { me: Me }) {
  const { t, num } = useI18n();
  const imp = useAction((r?: number) => api.importEmployers(r));
  const [res, setRes] = useState<string | null>(null);
  return (
    <Card aria-labelledby="area-h">
      <SectionHeader id="area-h" title={t("set.area")} desc={t("set.areaDesc")} />
      <div className="space-y-4 px-5 pb-5">
        <LocationPicker value={me.location} onChange={(l) => { setData<Me>("me", (p) => p && { ...p, location: l }); invalidate("me"); }} />
        {me.location && (
          <div className="border-t border-line pt-4">
            <Button loading={imp.pending} onClick={async () => {
              const r = await imp.run(me.location?.radius_km);
              if (r) { setRes(t("set.importResult", { found: num(r.found), added: num(r.added), web: num(r.with_website) })); invalidate("stats", "activity"); }
            }}><IPin size={16} />{imp.pending ? t("set.importing") : t("set.import")}</Button>
            {res && <p role="status" className="mt-2 text-sm text-ok">{res}</p>}
            <InlineError error={imp.error} />
          </div>
        )}
      </div>
    </Card>
  );
}

function CvCard() {
  const { t } = useI18n();
  const cfg = useConfig();
  const profile = useQuery("profile", api.profile);
  return (
    <Card aria-labelledby="cv-h">
      <SectionHeader id="cv-h" title={t("set.cv")} desc={t("set.cvDesc")} />
      <div className="px-5 pb-5">
        <CvUpload maxMb={cfg.data?.upload_max_mb ?? 8} done={profile.data?.resume ? { filename: profile.data.resume.filename } : null}
          onUploaded={() => invalidate("profile", "me", "questions", "activity")} />
      </div>
    </Card>
  );
}

function AutomationCard() {
  const { t, num } = useI18n();
  const toast = useToast();
  const q = useQuery("permissions", api.permissions);
  const save = useAction(api.setPermissions);
  const [cap, setCap] = useState<string>("");
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (q.data) setCap(String(q.data.emails_per_day)); }, [q.data]);

  async function patch(p: Partial<Permissions>) {
    const prev = q.data;
    setData<Permissions>("permissions", (x) => x && { ...x, ...p });
    const r = await save.run(p);
    if (r) { setData<Permissions>("permissions", () => r); toast(t("common.saved")); }
    else {
      setData<Permissions>("permissions", () => prev);
    }
  }

  if (q.loading) return <Card><SkeletonList rows={3} /></Card>;
  if (q.error && !q.data) return <Card><ErrorState error={q.error} onRetry={q.refetch} compact /></Card>;
  const p = q.data!;
  const scopeErr = save.error instanceof ApiError && save.error.code === "scope_missing" ? save.error : null;
  const errBody = scopeErr?.body as { connect_url?: string; error?: { connect_url?: string } } | undefined;
  const connectUrl = errBody?.connect_url ?? errBody?.error?.connect_url ?? api.googleStartUrl("gmail_read", "/settings");

  return (
    <>
      <Card aria-labelledby="auto-h">
        <SectionHeader id="auto-h" title={t("set.automation")} />
        <div className="divide-y divide-line px-5">
          <Switch checked={p.discovery} onChange={(v) => patch({ discovery: v })} label={t("set.discovery")} />
          <Switch checked={p.contact_research} onChange={(v) => patch({ contact_research: v })} label={t("set.contactResearch")} />
          <Switch checked={p.prepare_applications} onChange={(v) => patch({ prepare_applications: v })} label={t("set.prepare")} />
          <fieldset className="py-3">
            <legend className="mb-2 text-sm font-medium">{t("set.emailMode")}</legend>
            <div className="space-y-2">
              {(["off", "daily_batch", "auto_verified"] as const).map((m) => {
                const locked = m === "auto_verified" && p.auto_send_allowed === false;
                return (
                  <label key={m} className={cx("flex items-center gap-2.5 text-sm", locked ? "cursor-not-allowed text-muted" : "cursor-pointer")}>
                    <input type="radio" name="email_mode" value={m} checked={p.email_mode === m} disabled={locked} onChange={() => patch({ email_mode: m })} className="size-4 accent-[var(--accent)]" />
                    {t(`set.email.${m}` as DictKey)}
                    {locked && <span className="text-xs">({t("set.email.autoLocked")})</span>}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <form className="py-3" onSubmit={(e) => { e.preventDefault(); const n = Math.max(0, Math.min(p.emails_per_day_max, Number(cap) || 0)); void patch({ emails_per_day: n }); }}>
            <label htmlFor="cap" className="text-sm font-medium">{t("set.emailCap")}</label>
            <p className="text-sm text-muted">{t("set.emailCapHint", { max: num(p.emails_per_day_max) })}</p>
            <div className="mt-2 flex gap-2">
              <input id="cap" type="number" min={0} max={p.emails_per_day_max} inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value)} className={cx(inputCls, "max-w-28 tabular")} />
              <Button type="submit" disabled={String(p.emails_per_day) === cap}>{t("common.save")}</Button>
            </div>
          </form>
        </div>
      </Card>
      <Card aria-labelledby="notif-h">
        <SectionHeader id="notif-h" title={t("set.notifications")} />
        <div className="divide-y divide-line px-5 pb-2">
          <Switch checked={p.whatsapp_notifications} onChange={(v) => patch({ whatsapp_notifications: v })} label={t("set.waNotify")} />
          <Switch checked={p.reply_monitoring} onChange={(v) => patch({ reply_monitoring: v })} label={t("set.replyMonitoring")} hint={t("set.replyMonitoringHint")} />
        </div>
        {scopeErr && connectUrl && (
          <p className="mx-5 mb-4 rounded-[10px] bg-warn-soft px-3 py-2 text-sm text-warn">{t("error.scope_missing")} <a className="font-medium underline" href={connectUrl}>{t("set.connect")}</a></p>
        )}
        {save.error && !scopeErr ? <div className="px-5 pb-4"><InlineError error={save.error} /></div> : null}
      </Card>
    </>
  );
}

function ConnectionsCard({ me }: { me: Me }) {
  const { t } = useI18n();
  const cfg = useConfig();
  const toast = useToast();
  const g = useAction(api.gmailDisconnect);
  const w = useAction(api.whatsappDisconnect);
  const pair = useAction(api.pairExtension);
  const [code, setCode] = useState<string | null>(null);
  const f = cfg.data?.features;
  return (
    <Card aria-labelledby="conn-h">
      <SectionHeader id="conn-h" title={t("set.connections")} />
      <div className="divide-y divide-line border-t border-line">
        <div className="px-5 py-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="font-medium">{t("set.gmail")}</h3>
            {me.gmail.connected ? <Button variant="ghost" size="sm" loading={g.pending} onClick={async () => { if (await g.run()) { toast(t("common.saved")); invalidate("me", "approvals"); } }}>{t("set.disconnect")}</Button> : <Badge>{t("set.notConnected")}</Badge>}
          </div>
          <GmailConnect me={me} available={!!f?.gmail_send && !!f?.google_login} next="/settings" />
          <InlineError error={g.error} />
        </div>
        <div className="px-5 py-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="font-medium">{t("set.whatsapp")}</h3>
            {me.whatsapp.connected ? <Button variant="ghost" size="sm" loading={w.pending} onClick={async () => { if (await w.run()) { toast(t("common.saved")); invalidate("me"); } }}>{t("set.disconnect")}</Button> : <Badge>{t("set.notConnected")}</Badge>}
          </div>
          <WhatsappConnect me={me} available={!!f?.whatsapp} />
          <InlineError error={w.error} />
        </div>
        <div className="px-5 py-4">
          <h3 className="font-medium">{t("set.extension")}</h3>
          <p className="mt-0.5 text-sm text-muted">{t("set.extensionDesc")}</p>
          {code ? (
            <div className="mt-3 rounded-[10px] bg-subtle px-4 py-3" role="status">
              <p className="text-sm">{t("set.pairCode", { code: "" })}<span className="ms-1 text-lg font-semibold tracking-[0.2em] ltr-nums" data-testid="pair-code">{code}</span></p>
              <p className="text-xs text-muted">{t("set.pairExpires")}</p>
            </div>
          ) : (
            <Button className="mt-3" size="sm" loading={pair.pending} onClick={async () => { const r = await pair.run(); if (r) setCode(r.code); }}>{t("set.pair")}</Button>
          )}
          <InlineError error={pair.error} />
        </div>
      </div>
    </Card>
  );
}

export default function SettingsPage() {
  const { t } = useI18n();
  const me = useMe();
  if (!me.data) return null;
  return (
    <div className="space-y-6">
      <PageHeader title={t("set.title")} />
      <LanguageCard />
      <AreaCard me={me.data} />
      <AutomationCard />
      <ConnectionsCard me={me.data} />
      <CvCard />
      <Card aria-label={t("nav.main")}>
        <ul className="divide-y divide-line">
          {[{ href: "/activity", icon: IActivity, label: t("nav.activity") }, { href: "/privacy", icon: IShield, label: t("nav.privacy") }].map((l) => (
            <li key={l.href}><Link href={l.href} className="flex items-center gap-3 px-5 py-3.5 text-sm hover:bg-subtle/60"><l.icon size={18} /><span className="flex-1">{l.label}</span><IArrow size={16} className="text-muted" /></Link></li>
          ))}
          <li>
            <button type="button" onClick={async () => { try { await api.logout(); } finally { hardNavigate("/onboarding"); } }}
              className="flex w-full items-center gap-3 px-5 py-3.5 text-start text-sm text-bad hover:bg-subtle/60"><ILogout size={18} />{t("nav.signOut")}</button>
          </li>
        </ul>
      </Card>
    </div>
  );
}
