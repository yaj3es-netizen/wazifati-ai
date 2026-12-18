"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api, hardNavigate } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "@/lib/query";
import { needsOnboarding, useMe } from "@/lib/session";
import type { DictKey } from "@/lib/dict/en";
import { IActivity, IBriefcase, IHome, IInbox, ILogout, IShield, ISettings, ISliders, IUsers } from "./icons";
import { LangToggle, ThemeToggle } from "./prefs";
import { Button, ErrorState, Spinner, ToastProvider, cx } from "./ui";

export function Logo({ compact }: { compact?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-2.5">
      <span aria-hidden="true" className="grid size-8 place-items-center rounded-[9px] bg-accent text-accent-fg">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 7h16v12H4z" /><path d="M9 7V5h6v2" /><path d="m9 13 2 2 4-4" />
        </svg>
      </span>
      {!compact && <span className="text-[15px] font-semibold tracking-tight">{t("app.name")}</span>}
    </span>
  );
}

const NAV: { href: string; key: DictKey; icon: (p: { size?: number }) => ReactNode; mobile?: boolean; admin?: boolean }[] = [
  { href: "/home", key: "nav.home", icon: IHome, mobile: true },
  { href: "/jobs", key: "nav.jobs", icon: IBriefcase, mobile: true },
  { href: "/approvals", key: "nav.approvals", icon: IInbox, mobile: true },
  { href: "/contacts", key: "nav.contacts", icon: IUsers, mobile: true },
  { href: "/activity", key: "nav.activity", icon: IActivity },
  { href: "/settings", key: "nav.settings", icon: ISettings, mobile: true },
  { href: "/privacy", key: "nav.privacy", icon: IShield },
  { href: "/admin", key: "nav.admin", icon: ISliders, admin: true },
];

function useApprovalCount(enabled: boolean) {
  const q = useQuery(enabled ? "stats" : null, api.stats, { interval: 30000 });
  return q.data?.pending_approvals ?? 0;
}

/** Signed-in app frame: sidebar (desktop), bottom tabs (mobile), onboarding/auth gate. */
export function AppShell({ children, allowIncomplete }: { children: ReactNode; allowIncomplete?: boolean }) {
  const { t } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const me = useMe();
  const pending = useApprovalCount(!!me.data);

  const unauth = me.error?.status === 401;
  const openPath = ["/admin", "/privacy", "/settings"].some((p) => path.startsWith(p));
  const incomplete = !!me.data && needsOnboarding(me.data) && !allowIncomplete && !openPath;
  useEffect(() => {
    if (unauth || incomplete) router.replace("/onboarding");
  }, [unauth, incomplete, router]);

  if (me.loading || unauth || incomplete) {
    return (
      <div className="grid min-h-dvh place-items-center text-muted" role="status" aria-label={t("common.loading")}>
        <Spinner className="size-6" />
      </div>
    );
  }
  if (me.error || !me.data) {
    return <main className="grid min-h-dvh place-items-center"><ErrorState error={me.error} onRetry={me.refetch} /></main>;
  }

  const items = NAV.filter((n) => !n.admin || me.data!.is_admin);
  const isActive = (href: string) => path === href || path.startsWith(href + "/");

  return (
    <ToastProvider>
      <a href="#main" className="skip-link rounded-lg bg-accent px-3 py-2 text-sm text-accent-fg">{t("skip")}</a>
      <div className="md:flex">
        {/* Sidebar (desktop) */}
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-e border-line bg-surface px-3 py-4 md:flex">
          <Link href="/home" className="mb-6 px-2"><Logo /></Link>
          <nav aria-label={t("nav.main")} className="flex-1">
            <ul className="space-y-0.5">
              {items.map((n) => (
                <li key={n.href}>
                  <Link href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
                    className={cx("flex h-9 items-center gap-3 rounded-[9px] px-2.5 text-sm",
                      isActive(n.href) ? "bg-subtle font-medium text-fg" : "text-muted hover:bg-subtle hover:text-fg")}>
                    <n.icon size={18} />
                    <span className="flex-1">{t(n.key)}</span>
                    {n.href === "/approvals" && pending > 0 && <span className="rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-fg tabular">{pending}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-1 border-t border-line pt-3">
            <LangToggle />
            <ThemeToggle />
            <SignOut />
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          {/* Top bar (mobile) */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-4 backdrop-blur md:hidden">
            <Link href="/home" aria-label={t("nav.home")}><Logo /></Link>
            <div className="flex items-center gap-1"><LangToggle /><ThemeToggle /></div>
          </header>
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl px-4 pt-6 pb-28 outline-none md:px-8 md:pt-10 md:pb-16">
            {children}
          </main>
        </div>
      </div>

      {/* Bottom tabs (mobile) */}
      <nav aria-label={t("nav.main")} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">
          {items.filter((n) => n.mobile).map((n) => (
            <li key={n.href}>
              <Link href={n.href} aria-current={isActive(n.href) ? "page" : undefined}
                className={cx("relative flex h-16 flex-col items-center justify-center gap-1 text-[11px]", isActive(n.href) ? "font-medium text-accent" : "text-muted")}>
                <n.icon size={20} />
                <span className="max-w-full truncate px-1">{t(n.key)}</span>
                {n.href === "/approvals" && pending > 0 && (
                  <span className="absolute top-2 start-[calc(50%+6px)] rounded-full bg-accent px-1.5 text-[10px] font-semibold leading-4 text-accent-fg tabular">{pending}</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </ToastProvider>
  );
}

function SignOut() {
  const { t } = useI18n();
  return (
    <Button variant="ghost" size="sm" className="ms-auto text-muted" aria-label={t("nav.signOut")} title={t("nav.signOut")}
      onClick={async () => { try { await api.logout(); } finally { hardNavigate("/onboarding"); } }}>
      <ILogout size={18} />
    </Button>
  );
}
