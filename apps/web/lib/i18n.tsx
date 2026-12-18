"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Dict, DictKey } from "./dict/en";
import type { Lang } from "./types";

export type T = (key: DictKey, params?: Record<string, string | number | null | undefined>) => string;

interface I18n {
  lang: Lang;
  dir: "rtl" | "ltr";
  t: T;
  setLang: (l: Lang) => Promise<void>;
  /** Pick the Arabic or English variant of a backend bilingual field. */
  pick: (arText: string | null | undefined, enText: string | null | undefined) => string;
  num: (n: number | null | undefined) => string;
  date: (iso: string | null | undefined) => string;
  ago: (iso: string | null | undefined) => string;
}

const Ctx = createContext<I18n | null>(null);

/** API times are UTC; tolerate ISO strings that omit the zone designator. */
export function parseTime(iso: string): number {
  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(iso);
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const t = new Date(hasZone || isDateOnly ? iso : `${iso.replace(" ", "T")}Z`).getTime();
  if (!Number.isNaN(t)) return t;
  const day = /\d{4}-\d{2}-\d{2}/.exec(iso); // free-form source dates, e.g. "Tue 2026-12-01 5:00 PM (UTC+03:00)"
  return day ? new Date(day[0]).getTime() : NaN;
}

const loaders: Record<Lang, () => Promise<{ default: Dict }>> = {
  ar: () => import("./dict/ar"),
  en: () => import("./dict/en"),
};

// Western digits in both languages (common in Saudi digital products and easier to scan in tables).
const locale = (l: Lang) => (l === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-GB");

export function I18nProvider({ initialLang, initialDict, children }: { initialLang: Lang; initialDict: Dict; children: ReactNode }) {
  const [state, setState] = useState<{ lang: Lang; dict: Dict }>({ lang: initialLang, dict: initialDict });
  const { lang, dict } = state;

  const setLang = useCallback(async (l: Lang) => {
    const mod = await loaders[l]();
    document.cookie = `wz_lang=${l}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = l;
    document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
    setState({ lang: l, dict: mod.default });
    // Keep the account preference in sync (used for WhatsApp/email language). Best effort.
    fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Requested-With": "wazifati" },
      body: JSON.stringify({ ui_lang: l }),
      credentials: "same-origin",
    }).catch(() => {});
  }, []);

  const value = useMemo<I18n>(() => {
    const t: T = (key, params) => {
      let s = dict[key] ?? key;
      if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(v === null || v === undefined ? "" : String(v));
      return s;
    };
    const nf = new Intl.NumberFormat(locale(lang));
    const df = new Intl.DateTimeFormat(locale(lang), { day: "numeric", month: "short", year: "numeric" });
    const rtf = new Intl.RelativeTimeFormat(locale(lang), { numeric: "auto" });
    return {
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      t,
      setLang,
      pick: (a, e) => (lang === "ar" ? a || e || "" : e || a || ""),
      num: (n) => (n === null || n === undefined || Number.isNaN(n) ? "—" : nf.format(n)),
      date: (iso) => {
        if (!iso) return "—";
        const d = parseTime(iso);
        return Number.isNaN(d) ? iso : df.format(new Date(d));
      },
      ago: (iso) => {
        if (!iso) return t("time.never");
        const d = parseTime(iso);
        if (Number.isNaN(d)) return iso;
        const s = Math.round((d - Date.now()) / 1000);
        const a = Math.abs(s);
        if (a < 45) return t("time.justNow");
        if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
        if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
        if (a < 86400 * 30) return rtf.format(Math.round(s / 86400), "day");
        return df.format(new Date(d));
      },
    };
  }, [dict, lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}
