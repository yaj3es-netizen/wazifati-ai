"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { invalidate, useQuery } from "@/lib/query";
import type { Me, WhatsappOptin } from "@/lib/types";
import { ICheck, IChat, IExternal, IGoogle, IInfo } from "./icons";
import { Button, ButtonLink, InlineError, Spinner, useAction } from "./ui";

export function GmailConnect({ me, available, next, authError }: { me: Me | null; available: boolean; next: string; authError?: string | null }) {
  const { t } = useI18n();
  if (me?.gmail.connected) {
    return (
      <p className="flex items-center gap-2 text-sm" data-testid="gmail-connected">
        <span className="grid size-6 place-items-center rounded-full bg-ok-soft text-ok"><ICheck size={14} /></span>
        <span>{t("onb.gmail.connected", { email: "" })}<bdi className="font-medium">{me.gmail.email}</bdi></span>
      </p>
    );
  }
  if (!available) return <Note>{t("onb.gmail.unavailable")}</Note>;
  return (
    <div>
      <ButtonLink href={api.googleStartUrl("gmail", next)} size="lg" className="w-full sm:w-auto">
        <IGoogle size={20} />{t("onb.gmail.button")}
      </ButtonLink>
      <p className="mt-3 text-xs text-muted">{t("onb.gmail.perm")}</p>
      {authError && <p role="alert" className="mt-2 text-sm text-bad">{t("error.generic")} <span className="text-muted">({authError})</span></p>}
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="flex items-start gap-2 rounded-[10px] bg-subtle px-3 py-2.5 text-sm text-muted"><IInfo size={18} className="mt-0.5 shrink-0" />{children}</p>;
}

function Qr({ text }: { text: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    // Rendered locally from the wa.me link (no third-party QR service); the library is loaded on demand.
    import("qrcode").then((QR) =>
      QR.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } }),
    ).then((s) => alive && setSvg(s)).catch(() => {});
    return () => { alive = false; };
  }, [text]);
  return (
    <div className="grid size-44 shrink-0 place-items-center rounded-[12px] border border-line bg-white p-2" data-testid="wa-qr">
      {svg ? <div className="size-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} /> : <Spinner className="text-[#111]" />}
    </div>
  );
}

export function WhatsappConnect({ me, available, onConnected }: { me: Me | null; available: boolean; onConnected?: () => void }) {
  const { t } = useI18n();
  const [optin, setOptin] = useState<WhatsappOptin | null>(null);
  const status = useQuery(optin && !me?.whatsapp.connected ? "whatsapp" : null, api.whatsapp, { interval: 3000 });
  const gen = useAction(api.whatsappOptin);

  const connected = me?.whatsapp.connected || status.data?.connected;
  useEffect(() => {
    if (status.data?.connected && !me?.whatsapp.connected) {
      invalidate("me");
      onConnected?.();
    }
  }, [status.data?.connected, me?.whatsapp.connected, onConnected]);

  if (connected) {
    const number = me?.whatsapp.number ?? status.data?.number ?? "";
    return (
      <p className="flex items-center gap-2 text-sm" data-testid="wa-connected">
        <span className="grid size-6 place-items-center rounded-full bg-ok-soft text-ok"><ICheck size={14} /></span>
        <span>{t("onb.wa.connected", { number: "" })}<bdi className="font-medium ltr-nums">{number}</bdi></span>
      </p>
    );
  }
  if (!available) return <Note>{t("onb.wa.unavailable")}</Note>;

  if (!optin) {
    return (
      <div>
        <Button size="lg" className="w-full sm:w-auto" loading={gen.pending} onClick={async () => { const r = await gen.run(); if (r) setOptin(r); }}>
          <IChat size={20} />{t("onb.wa.generate")}
        </Button>
        <p className="mt-3 text-xs text-muted">{t("onb.wa.official")}</p>
        <InlineError error={gen.error} />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
      <Qr text={optin.link} />
      <div className="min-w-0 flex-1 space-y-3 text-center sm:text-start">
        <p className="text-sm">{t("onb.wa.scan")}</p>
        <div>
          <p className="text-xs text-muted">{t("onb.wa.code")}</p>
          <p className="font-semibold tracking-wider ltr-nums" data-testid="wa-code">{optin.code}</p>
        </div>
        <ButtonLink href={optin.link} external variant="secondary" size="sm"><IExternal size={16} />{t("onb.wa.open")}</ButtonLink>
        <p role="status" className="flex items-center justify-center gap-2 text-sm text-muted sm:justify-start"><Spinner />{t("onb.wa.waiting")}</p>
      </div>
    </div>
  );
}
