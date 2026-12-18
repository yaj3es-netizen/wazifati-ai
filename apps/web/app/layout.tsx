import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";
import ar from "@/lib/dict/ar";
import en from "@/lib/dict/en";
import type { Lang } from "@/lib/types";

// IBM Plex Sans Arabic, self-hosted (OFL). Arabic and Latin subsets are separate faces so the
// browser only downloads what the page uses.
const plexArabic = localFont({
  src: [
    { path: "./fonts/plex-arabic-400.woff2", weight: "400" },
    { path: "./fonts/plex-arabic-500.woff2", weight: "500" },
    { path: "./fonts/plex-arabic-600.woff2", weight: "600" },
  ],
  variable: "--font-plex-arabic",
  display: "swap",
  fallback: ["Tahoma", "system-ui", "sans-serif"],
});
const plexLatin = localFont({
  src: [
    { path: "./fonts/plex-latin-400.woff2", weight: "400" },
    { path: "./fonts/plex-latin-500.woff2", weight: "500" },
    { path: "./fonts/plex-latin-600.woff2", weight: "600" },
  ],
  variable: "--font-plex-latin",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: { default: "وظيفتي AI · Wazifati AI", template: "%s · وظيفتي AI" },
  description: "مساعدك الذكي للتوظيف — Your AI career assistant for Saudi Arabia and the GCC.",
  applicationName: "Wazifati AI",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f5" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0f12" },
  ],
};

// Applies the saved/system theme before first paint (no flash).
const themeScript = `(function(){try{var m=document.cookie.match(/(?:^|; )wz_theme=(light|dark|system)/);var t=m?m[1]:'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  const lang: Lang = jar.get("wz_lang")?.value === "en" ? "en" : "ar";
  const theme = jar.get("wz_theme")?.value;
  return (
    <html
      lang={lang}
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={`${plexArabic.variable} ${plexLatin.variable}${theme === "dark" ? " dark" : ""}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh bg-bg text-fg antialiased">
        <I18nProvider initialLang={lang} initialDict={lang === "ar" ? ar : en}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
