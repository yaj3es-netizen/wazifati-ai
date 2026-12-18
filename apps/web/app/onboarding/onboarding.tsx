"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { GmailConnect, Note, WhatsappConnect } from "@/components/connect";
import { CvUpload } from "@/components/cv-upload";
import { ICheck, IGoogle } from "@/components/icons";
import { LocationPicker } from "@/components/location-picker";
import { LangToggle, ThemeToggle } from "@/components/prefs";
import { Logo } from "@/components/shell";
import { Button, ButtonLink, ErrorState, InlineError, Spinner, cx } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { invalidate, setData } from "@/lib/query";
import { useConfig, useMe } from "@/lib/session";
import type { CvUploadResult, Me } from "@/lib/types";

type StepKey = "cv" | "location" | "gmail" | "whatsapp" | "start";
const ORDER: StepKey[] = ["cv", "location", "gmail", "whatsapp", "start"];
const SKIP_KEY = "wz_onb_skipped";

function readSkipped(): StepKey[] {
  try { return JSON.parse(localStorage.getItem(SKIP_KEY) ?? "[]"); } catch { return []; }
}

export function Onboarding() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const authError = params.get("auth_error");
  const cfg = useConfig();
  const me = useMe();
  const [skipped, setSkipped] = useState<StepKey[]>([]);
  const [open, setOpen] = useState<StepKey | null>(null);
  const [cv, setCv] = useState<CvUploadResult | null>(null);
  const [starting, setStarting] = useState(false);
  const [startErr, setStartErr] = useState<unknown>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSkipped(readSkipped()), []);

  const user = me.data ?? null;
  const unauth = me.error?.status === 401;

  // Already set up and searching → go home.
  useEffect(() => {
    if (user && user.onboarding.has_cv && user.onboarding.has_location && user.search_status !== "idle") router.replace("/home");
  }, [user, router]);

  /** Create a guest account the first time the user does something, so the 5 steps need no sign-up. */
  const ensureSession = useCallback(async () => {
    if (user) return;
    const r = await api.guest(lang);
    setData<Me>("me", () => r.candidate);
  }, [user, lang]);

  const done: Record<StepKey, boolean> = {
    cv: !!user?.onboarding.has_cv || !!cv,
    location: !!user?.onboarding.has_location,
    gmail: !!user?.gmail.connected || skipped.includes("gmail"),
    whatsapp: !!user?.whatsapp.connected || skipped.includes("whatsapp"),
    start: false,
  };
  const current = ORDER.find((k) => !done[k]) ?? "start";
  const active = open ?? current;
  const n = ORDER.indexOf(active) + 1;

  function skip(k: StepKey) {
    const next = Array.from(new Set([...skipped, k]));
    localStorage.setItem(SKIP_KEY, JSON.stringify(next));
    setSkipped(next);
    setOpen(null);
  }

  async function start() {
    setStarting(true);
    setStartErr(null);
    try {
      await api.startSearch();
      localStorage.removeItem(SKIP_KEY);
      invalidate("me", "stats", "search");
      router.push("/home");
    } catch (e) {
      setStartErr(e);
      setStarting(false);
    }
  }

  if (cfg.loading || (me.loading && !unauth)) {
    return <Frame><div role="status" aria-label={t("common.loading")} className="grid place-items-center py-24 text-muted"><Spinner className="size-6" /></div></Frame>;
  }
  if (cfg.error || (me.error && !unauth)) {
    return <Frame><ErrorState error={cfg.error ?? me.error} onRetry={() => { void cfg.refetch(); void me.refetch(); }} /></Frame>;
  }
  const features = cfg.data!.features;
  if (unauth && !features.guest_login && !features.google_login) {
    return <Frame><Note>{t("auth.unavailable")}</Note></Frame>;
  }
  // Operator disabled guest accounts: sign in with Google first.
  if (unauth && !features.guest_login) {
    return (
      <Frame>
        <div className="py-10 text-center">
          <h1 className="text-2xl font-semibold">{t("auth.title")}</h1>
          <p className="mt-2 text-muted">{t("auth.subtitle")}</p>
          <ButtonLink href={api.googleStartUrl("login", "/onboarding")} variant="primary" size="lg" className="mt-6"><IGoogle size={20} />{t("auth.google")}</ButtonLink>
        </div>
      </Frame>
    );
  }

  const stepTitle: Record<StepKey, string> = {
    cv: t("onb.cv.title"), location: t("onb.loc.title"), gmail: t("onb.gmail.title"), whatsapp: t("onb.wa.title"), start: t("onb.start.title"),
  };
  const summary: Partial<Record<StepKey, ReactNode>> = {
    cv: done.cv ? (cv ? t("onb.cv.facts", { n: cv.facts_count }) : t("onb.cv.done")) : null,
    location: user?.location ? <bdi>{user.location.label}</bdi> : null,
    gmail: user?.gmail.connected ? <bdi>{user.gmail.email}</bdi> : skipped.includes("gmail") ? t("onb.skipped") : null,
    whatsapp: user?.whatsapp.connected ? <bdi className="ltr-nums">{user.whatsapp.number}</bdi> : skipped.includes("whatsapp") ? t("onb.skipped") : null,
  };
  const canStart = done.cv && done.location;

  return (
    <Frame signIn={unauth && features.google_login}>
      <div className="mb-8 text-center">
        <p className="text-sm font-medium text-accent">{t("app.tagline")}</p>
        <h1 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight">{t("onb.title")}</h1>
        <p className="mt-2 text-muted">{t("onb.subtitle")}</p>
      </div>

      <div className="mb-4 flex items-center gap-3" aria-hidden="true">
        <div className="flex flex-1 gap-1.5">
          {ORDER.map((k, i) => (
            <span key={k} className={cx("h-1 flex-1 rounded-full", done[k] ? "bg-accent" : i + 1 === n ? "bg-accent/40" : "bg-line")} />
          ))}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{t("onb.progress", { n, total: ORDER.length })}</p>

      <ol aria-label={t("onb.stepsLabel")} className="space-y-3">
        {ORDER.map((k, i) => {
          const isOpen = active === k;
          const isDone = done[k];
          const reachable = isDone || k === current || ORDER.indexOf(k) <= ORDER.indexOf(current);
          return (
            <li key={k} className={cx("rounded-[var(--radius-card)] border bg-surface transition-shadow", isOpen ? "border-line shadow-[0_1px_2px_rgba(0,0,0,.04),0_8px_24px_-12px_rgba(0,0,0,.12)]" : "border-line")}>
              <h2>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`step-${k}`}
                  disabled={!reachable || isOpen}
                  onClick={() => setOpen(k)}
                  className="flex w-full items-center gap-3 px-5 py-4 text-start disabled:cursor-default"
                >
                  <span className={cx("grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold tabular",
                    isDone ? "bg-accent text-accent-fg" : isOpen ? "bg-fg text-bg" : "bg-subtle text-muted")}>
                    {isDone ? <ICheck size={15} /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx("block font-semibold", !isOpen && !isDone && "text-muted")}>{stepTitle[k]}</span>
                    {!isOpen && summary[k] && <span className="block truncate text-sm text-muted">{summary[k]}</span>}
                  </span>
                  {!isOpen && isDone && <span className="text-sm text-accent">{t("common.edit")}</span>}
                </button>
              </h2>
              {isOpen && (
                <div id={`step-${k}`} className="px-5 pb-5">
                  {k === "cv" && (
                    <>
                      <p className="mb-4 text-sm text-muted">{t("onb.cv.desc")}</p>
                      <CvUpload maxMb={cfg.data!.upload_max_mb} before={ensureSession}
                        done={done.cv ? { result: cv } : null}
                        onUploaded={(r) => { setCv(r); setOpen("cv"); invalidate("me"); }} />
                      {done.cv && <StepFooter onNext={() => setOpen(null)} label={t("common.continue")} />}
                    </>
                  )}
                  {k === "location" && (
                    <>
                      <p className="mb-4 text-sm text-muted">{t("onb.loc.desc")}</p>
                      <LocationPicker value={user?.location ?? null} before={ensureSession}
                        onChange={(l) => { setOpen("location"); setData<Me>("me", (p) => p && { ...p, location: l, onboarding: { ...p.onboarding, has_location: true } }); invalidate("me"); }} />
                      {done.location && <StepFooter onNext={() => setOpen(null)} label={t("common.continue")} />}
                    </>
                  )}
                  {k === "gmail" && (
                    <>
                      <p className="mb-4 text-sm text-muted">{t("onb.gmail.desc")}</p>
                      <GmailConnect me={user} available={features.gmail_send && features.google_login} next="/onboarding" authError={authError} />
                      <StepFooter onSkip={!user?.gmail.connected ? () => skip("gmail") : undefined} onNext={user?.gmail.connected ? () => setOpen(null) : undefined} label={t("common.continue")} />
                    </>
                  )}
                  {k === "whatsapp" && (
                    <>
                      <p className="mb-4 text-sm text-muted">{t("onb.wa.desc")}</p>
                      <WhatsappConnect me={user} available={features.whatsapp} onConnected={() => setOpen(null)} />
                      <StepFooter onSkip={!user?.whatsapp.connected ? () => skip("whatsapp") : undefined} onNext={user?.whatsapp.connected ? () => setOpen(null) : undefined} label={t("common.continue")} />
                    </>
                  )}
                  {k === "start" && (
                    <>
                      <p className="mb-4 text-sm text-muted">{t("onb.start.desc")}</p>
                      <ul className="mb-5 grid grid-cols-2 gap-2 text-sm">
                        {([["cv", "onb.start.checkCv"], ["location", "onb.start.checkLoc"], ["gmail", "onb.start.checkGmail"], ["whatsapp", "onb.start.checkWa"]] as const).map(([key, label]) => {
                          const ok = key === "gmail" ? !!user?.gmail.connected : key === "whatsapp" ? !!user?.whatsapp.connected : done[key];
                          return (
                            <li key={key} className="flex items-center gap-2">
                              <span className={cx("grid size-5 place-items-center rounded-full", ok ? "bg-ok-soft text-ok" : "bg-subtle text-muted")}>{ok ? <ICheck size={12} /> : <span className="size-1.5 rounded-full bg-current" />}</span>
                              <span className={ok ? "" : "text-muted"}>{t(label)}</span>
                              {(key === "gmail" || key === "whatsapp") && !ok && <span className="text-xs text-muted">({t("onb.start.optional")})</span>}
                            </li>
                          );
                        })}
                      </ul>
                      <button
                        type="button"
                        onClick={start}
                        disabled={!canStart || starting}
                        data-testid="start-search"
                        className="flex w-full flex-col items-center justify-center rounded-[14px] bg-accent px-6 py-4 text-accent-fg shadow-sm transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span className="flex items-center gap-2 text-lg font-semibold">{starting && <Spinner />}{starting ? t("onb.start.starting") : t("onb.start.button")}</span>
                        <span className="mt-0.5 text-xs opacity-85">{t("onb.start.sub")}</span>
                      </button>
                      {!canStart && <p className="mt-3 text-center text-sm text-muted">{t("onb.start.need")}</p>}
                      <InlineError error={startErr} />
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-8 text-center text-xs text-muted">{t("app.promise")}</p>
    </Frame>
  );
}

function StepFooter({ onSkip, onNext, label }: { onSkip?: () => void; onNext?: () => void; label: string }) {
  const { t } = useI18n();
  if (!onSkip && !onNext) return null;
  return (
    <div className="mt-5 flex items-center justify-end gap-2">
      {onSkip && <Button variant="ghost" onClick={onSkip}>{t("common.skip")}</Button>}
      {onNext && <Button variant="primary" onClick={onNext}>{label}</Button>}
    </div>
  );
}

function Frame({ children, signIn }: { children: ReactNode; signIn?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-xl items-center justify-between px-4">
        <Logo />
        <div className="flex items-center gap-1"><LangToggle /><ThemeToggle /></div>
      </header>
      <main id="main" className="mx-auto max-w-xl px-4 pt-6 pb-16">
        {signIn && (
          <p className="mb-6 text-center text-sm text-muted">
            {t("auth.haveAccount")}{" "}
            <a className="font-medium text-accent hover:underline" href={api.googleStartUrl("login", "/onboarding")}>{t("auth.signIn")}</a>
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
