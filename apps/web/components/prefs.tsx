"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { cx } from "./ui";
import { IMoon, ISun } from "./icons";

export type Theme = "light" | "dark" | "system";

function readTheme(): Theme {
  if (typeof document === "undefined") return "system";
  const m = document.cookie.match(/(?:^|; )wz_theme=(light|dark|system)/);
  return (m?.[1] as Theme) ?? "system";
}

export function applyTheme(t: Theme) {
  document.cookie = `wz_theme=${t}; path=/; max-age=31536000; samesite=lax`;
  const dark = t === "dark" || (t === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(readTheme());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => readTheme() === "system" && applyTheme("system");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return [theme, (t: Theme) => { applyTheme(t); setTheme(t); }] as const;
}

export function ThemeToggle() {
  const { t } = useI18n();
  const [theme, set] = useTheme();
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsDark(document.documentElement.classList.contains("dark"));
  }, [theme]);
  return (
    <button
      type="button"
      aria-label={t("theme.toggle")}
      aria-pressed={isDark}
      onClick={() => { const next = isDark ? "light" : "dark"; set(next); setIsDark(!isDark); }}
      className="grid size-9 place-items-center rounded-[10px] text-muted hover:bg-subtle hover:text-fg"
    >
      {isDark ? <ISun /> : <IMoon />}
    </button>
  );
}

export function LangToggle({ className }: { className?: string }) {
  const { t, lang, setLang } = useI18n();
  const other = lang === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      lang={other}
      title={t("lang.switchLabel")}
      onClick={() => setLang(other)}
      className={cx("h-9 rounded-[10px] px-3 text-sm font-medium text-muted hover:bg-subtle hover:text-fg", className)}
    >
      {t("lang.switch")}
    </button>
  );
}

export function ThemeSelect() {
  const { t } = useI18n();
  const [theme, set] = useTheme();
  const opts: Theme[] = ["system", "light", "dark"];
  return (
    <div role="radiogroup" aria-label={t("theme.label")} className="inline-flex rounded-[10px] border border-line bg-subtle p-0.5">
      {opts.map((o) => (
        <button key={o} type="button" role="radio" aria-checked={theme === o} onClick={() => set(o)}
          className={cx("h-8 rounded-[8px] px-3 text-sm", theme === o ? "bg-surface font-medium text-fg shadow-sm" : "text-muted hover:text-fg")}>
          {t(`theme.${o}`)}
        </button>
      ))}
    </div>
  );
}
