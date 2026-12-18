"use client";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/dict/en";
import { IAlert, ICheck, IRefresh, IX } from "./icons";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:opacity-90 shadow-sm",
  secondary: "bg-surface text-fg border border-line hover:bg-subtle",
  ghost: "text-fg hover:bg-subtle",
  danger: "bg-bad text-white hover:opacity-90 dark:text-[#2a0905]",
};
const sizes = { sm: "h-8 px-3 text-sm gap-1.5", md: "h-10 px-4 text-sm gap-2", lg: "h-14 px-6 text-base gap-2.5" };

export function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof sizes; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-[10px] font-medium transition-[opacity,background-color] disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant], sizes[size], className,
      )}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function ButtonLink({ href, variant = "secondary", size = "md", className, children, external, ...rest }:
  { href: string; variant?: Variant; size?: keyof typeof sizes; className?: string; children: ReactNode; external?: boolean; "aria-label"?: string }) {
  const cls = cx("inline-flex shrink-0 items-center justify-center rounded-[10px] font-medium transition-[opacity,background-color]", variants[variant], sizes[size], className);
  if (external || href.startsWith("/api/") || href.startsWith("http")) {
    return <a href={href} className={cls} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...rest}>{children}</a>;
  }
  return <Link href={href} className={cls} {...rest}>{children}</Link>;
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-e-transparent", className)} />;
}

export function Card({ children, className, as: As = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" | "li"; "aria-labelledby"?: string }) {
  return <As className={cx("rounded-[var(--radius-card)] border border-line bg-surface", className)} {...rest}>{children}</As>;
}

export function SectionHeader({ id, title, action, desc }: { id?: string; title: ReactNode; action?: ReactNode; desc?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 pt-4 pb-3">
      <div className="min-w-0">
        <h2 id={id} className="text-[15px] font-semibold">{title}</h2>
        {desc && <p className="mt-0.5 text-sm text-muted">{desc}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, desc, action }: { title: ReactNode; desc?: ReactNode; action?: ReactNode }) {
  const { t } = useI18n();
  useEffect(() => {
    if (typeof title === "string") document.title = `${title} · ${t("app.name")}`;
  }, [title, t]);
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {desc && <p className="mt-1 max-w-2xl text-sm text-muted">{desc}</p>}
      </div>
      {action}
    </header>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("animate-shimmer rounded-md bg-subtle", className)} />;
}

export function SkeletonList({ rows = 3, label }: { rows?: number; label?: string }) {
  const { t } = useI18n();
  return (
    <div role="status" aria-label={label ?? t("common.loading")} className="space-y-3 p-5">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/3" /><Skeleton className="h-3 w-1/3" /></div>
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon, title, desc, action }: { icon?: ReactNode; title: ReactNode; desc?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      {icon && <div className="mb-3 grid size-11 place-items-center rounded-full bg-subtle text-muted">{icon}</div>}
      <p className="font-medium">{title}</p>
      {desc && <p className="mt-1 max-w-sm text-sm text-muted">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function errorKey(e: unknown): DictKey {
  if (e instanceof ApiError) {
    if (e.status === 0) return "error.network";
    const k = `error.${e.code}` as DictKey;
    return k;
  }
  return "error.generic";
}

export function useErrorText() {
  const { t } = useI18n();
  return (e: unknown, params?: Record<string, string | number>) => {
    const k = errorKey(e);
    const s = t(k, params);
    return s === k ? t("error.generic") : s;
  };
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const { t } = useI18n();
  const msg = useErrorText()(error);
  return (
    <div role="alert" className={cx("flex flex-col items-center text-center", compact ? "px-4 py-5" : "px-6 py-10")}>
      <div className="mb-3 grid size-10 place-items-center rounded-full bg-bad-soft text-bad"><IAlert /></div>
      <p className="font-medium">{t("error.title")}</p>
      <p className="mt-1 max-w-sm text-sm text-muted">{msg}</p>
      {onRetry && (
        <Button className="mt-4" size="sm" onClick={onRetry}><IRefresh size={16} />{t("common.retry")}</Button>
      )}
    </div>
  );
}

export function InlineError({ error }: { error: unknown }) {
  const msg = useErrorText()(error);
  if (!error) return null;
  return <p role="alert" className="mt-2 flex items-center gap-1.5 text-sm text-bad"><IAlert size={16} />{msg}</p>;
}

type Tone = "neutral" | "accent" | "ok" | "warn" | "bad";
const tones: Record<Tone, string> = {
  neutral: "bg-subtle text-muted",
  accent: "bg-accent-soft text-accent",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone], className)}>{children}</span>;
}

export function Switch({ checked, onChange, label, hint, disabled, id }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean; id?: string }) {
  const auto = useId();
  const sid = id ?? auto;
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={sid} className="text-sm font-medium">{label}</label>
        {hint && <p id={`${sid}-hint`} className="mt-0.5 text-sm text-muted">{hint}</p>}
      </div>
      <button
        id={sid}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={hint ? `${sid}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50",
          checked ? "border-accent bg-accent" : "border-line bg-subtle",
        )}
      >
        <span className={cx(
          "inline-block size-5 rounded-full bg-white shadow transition-transform",
          checked ? "translate-x-[1.25rem] rtl:-translate-x-[1.25rem]" : "translate-x-0.5 rtl:-translate-x-0.5",
        )} />
      </button>
    </div>
  );
}

export const inputCls = "h-10 w-full rounded-[10px] border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-accent";

export function Field({ label, hint, children, htmlFor }: { label: ReactNode; hint?: ReactNode; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function scoreTone(score: number): Tone {
  return score >= 80 ? "ok" : score >= 60 ? "accent" : "warn";
}

export function ScoreBadge({ score, size = "md" }: { score: number; size?: "md" | "lg" }) {
  const { t, num } = useI18n();
  const tone = scoreTone(score);
  const label = score >= 80 ? t("score.high") : score >= 60 ? t("score.mid") : t("score.low");
  const pct = Math.max(0, Math.min(100, score));
  const s = size === "lg" ? 64 : 44;
  const r = s / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <div className={cx("relative grid shrink-0 place-items-center", tones[tone].split(" ")[1])} style={{ width: s, height: s }}
      role="img" aria-label={`${t("job.score")}: ${num(score)}/100 · ${label}`}>
      <svg width={s} height={s} aria-hidden="true" className="flip-rtl -rotate-90">
        <circle cx={s / 2} cy={s / 2} r={r} stroke="var(--line)" strokeWidth="4" fill="none" />
        <circle cx={s / 2} cy={s / 2} r={r} stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      <span className={cx("absolute font-semibold tabular text-fg", size === "lg" ? "text-lg" : "text-sm")}>{num(score)}</span>
    </div>
  );
}

// ---- Toasts (polite live region) ----
type Toast = { id: number; text: string; tone: "ok" | "bad" };
const ToastCtx = createContext<(text: string, tone?: "ok" | "bad") => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: "ok" | "bad" = "ok") => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-2), { id, text, tone }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((i) => (
          <div key={i.id} className="pointer-events-auto flex max-w-md items-center gap-2 rounded-xl border border-line bg-fg px-4 py-2.5 text-sm text-bg shadow-lg">
            {i.tone === "ok" ? <ICheck size={16} /> : <IAlert size={16} />}
            <span>{i.text}</span>
            <button className="ms-2 opacity-70 hover:opacity-100" aria-label="×" onClick={() => setItems((x) => x.filter((y) => y.id !== i.id))}><IX size={14} /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/** Async action helper: tracks pending + error for a button. */
export function useAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = useCallback(async (...a: A): Promise<R | undefined> => {
    setPending(true);
    setError(null);
    try {
      return await fn(...a);
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setPending(false);
    }
  }, [fn]);
  return { run, pending, error, setError };
}
