"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { invalidate, useQuery } from "@/lib/query";
import { IInfo } from "./icons";
import { Button, Card, InlineError, SectionHeader, cx, inputCls, useAction, useToast } from "./ui";

/** Asks only for essentials the CV lacks (never invented). Renders nothing when there are none. */
export function MissingFacts() {
  const { t, pick } = useI18n();
  const toast = useToast();
  const q = useQuery("questions", api.questions);
  const [vals, setVals] = useState<Record<string, string>>({});
  const save = useAction(api.answer);

  const qs = q.data?.questions ?? [];
  if (!qs.length) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const answers: Record<string, string | number> = {};
    for (const qu of qs) {
      const v = vals[qu.key]?.trim();
      if (!v) continue;
      answers[qu.key] = qu.type === "number" ? Number(v) : v;
    }
    if (!Object.keys(answers).length) return;
    const r = await save.run(answers);
    if (r) {
      toast(t("missing.saved"));
      setVals({});
      invalidate("questions", "me", "jobs", "stats", "pipeline");
    }
  }

  return (
    <Card aria-labelledby="missing-h" className="border-warn/30">
      <SectionHeader id="missing-h" title={<span className="inline-flex items-center gap-2"><IInfo size={18} className="text-warn" />{t("home.missing")}</span>} desc={t("home.missingDesc")} />
      <form onSubmit={submit} className="space-y-4 px-5 pb-5" data-testid="missing-facts">
        {qs.map((qu) => {
          const id = `mf-${qu.key}`;
          const label = pick(qu.question_ar, qu.question_en);
          const showOptional = !qu.required && !/optional|اختياري/i.test(label);
          return (
            <div key={qu.key}>
              {qu.type === "choice" && qu.options?.length ? (
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">{label}{showOptional && <span className="ms-1 text-xs font-normal text-muted">({t("common.optional")})</span>}</legend>
                  <div className="flex flex-wrap gap-2">
                    {qu.options.map((o) => {
                      const on = vals[qu.key] === o.value;
                      return (
                        <label key={o.value} className={cx("inline-flex h-9 cursor-pointer items-center rounded-full border px-3.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                          on ? "border-accent bg-accent-soft font-medium text-accent" : "border-line hover:bg-subtle")}>
                          <input type="radio" name={qu.key} value={o.value} checked={on} onChange={() => setVals((v) => ({ ...v, [qu.key]: o.value }))} className="sr-only" />
                          {pick(o.ar, o.en)}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor={id} className="block text-sm font-medium">{label}{showOptional && <span className="ms-1 text-xs font-normal text-muted">({t("common.optional")})</span>}</label>
                  <input id={id} dir="auto" type={qu.type === "number" ? "number" : "text"} inputMode={qu.type === "number" ? "numeric" : undefined}
                    value={vals[qu.key] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [qu.key]: e.target.value }))} className={cx(inputCls, "max-w-sm")} />
                </div>
              )}
            </div>
          );
        })}
        <div className="flex items-center gap-3">
          <Button type="submit" variant="primary" loading={save.pending} disabled={!Object.values(vals).some((v) => v.trim())}>{t("missing.save")}</Button>
        </div>
        <InlineError error={save.error} />
      </form>
    </Card>
  );
}
