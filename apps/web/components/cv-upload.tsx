"use client";
import { useRef, useState, type DragEvent } from "react";
import { ApiError, api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { CvUploadResult } from "@/lib/types";
import { ICheck, IFile, IUpload } from "./icons";
import { Button, Spinner, cx, useErrorText } from "./ui";

const OK_EXT = /\.(pdf|docx)$/i;
const OK_MIME = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];

export function CvUpload({ maxMb, onUploaded, before, done }: {
  maxMb: number;
  onUploaded: (r: CvUploadResult) => void;
  /** Called before upload (e.g. to create a guest session). */
  before?: () => Promise<void>;
  done?: { filename?: string; result?: CvUploadResult | null } | null;
}) {
  const { t, num } = useI18n();
  const errText = useErrorText();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [name, setName] = useState<string | null>(done?.filename ?? null);
  const [result, setResult] = useState<CvUploadResult | null>(done?.result ?? null);

  async function handle(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!OK_EXT.test(file.name) && !OK_MIME.includes(file.type)) return setError(new ApiError(422, "unsupported_file", ""));
    if (file.size > maxMb * 1024 * 1024) return setError(new ApiError(413, "file_too_large", ""));
    setBusy(true);
    setName(file.name);
    try {
      await before?.();
      const r = await api.uploadCv(file);
      setResult(r);
      onUploaded(r);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void handle(e.dataTransfer.files?.[0]);
  };

  const uploaded = !!result || (!!done && !busy && !error);

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        data-testid="cv-dropzone"
        className={cx(
          "relative flex flex-col items-center rounded-[12px] border-2 border-dashed px-6 py-8 text-center transition-colors",
          over ? "border-accent bg-accent-soft" : "border-line bg-subtle/60",
        )}
      >
        {busy ? (
          <div role="status" className="flex flex-col items-center gap-3 text-sm text-muted">
            <Spinner className="size-6 text-accent" />
            <span>{t("onb.cv.uploading")}</span>
            {name && <span className="max-w-full truncate text-xs" dir="auto">{name}</span>}
          </div>
        ) : uploaded ? (
          <div className="flex w-full flex-col items-center gap-2">
            <div className="grid size-11 place-items-center rounded-full bg-ok-soft text-ok"><ICheck /></div>
            <p className="font-medium">{t("onb.cv.done")}</p>
            {name && <p className="flex max-w-full items-center gap-1.5 text-sm text-muted"><IFile size={16} /><span className="truncate" dir="auto">{name}</span></p>}
            {result && (
              <p className="text-sm text-muted">
                {t("onb.cv.summary", { skills: num(result.profile.skills?.length ?? 0), years: num(result.profile.years_experience ?? 0) })}
                {" · "}{t("onb.cv.facts", { n: num(result.facts_count) })}
              </p>
            )}
            {result?.profile.titles?.length ? (
              <ul className="mt-1 flex flex-wrap justify-center gap-1.5">
                {result.profile.titles.slice(0, 3).map((x) => <li key={x} dir="auto" className="rounded-full bg-surface px-2.5 py-0.5 text-xs border border-line">{x}</li>)}
              </ul>
            ) : null}
            <Button variant="ghost" size="sm" className="mt-1" onClick={() => input.current?.click()}>{t("onb.cv.replace")}</Button>
          </div>
        ) : (
          <>
            <div className="mb-3 grid size-11 place-items-center rounded-full bg-surface text-accent shadow-sm"><IUpload /></div>
            <p className="font-medium">{t("onb.cv.drop")}</p>
            <p className="my-2 text-sm text-muted">{t("onb.cv.or")}</p>
            <Button variant="primary" onClick={() => input.current?.click()}>{t("onb.cv.browse")}</Button>
            <p className="mt-3 text-xs text-muted">{t("onb.cv.hint", { mb: num(maxMb) })}</p>
          </>
        )}
        <input
          ref={input}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          aria-label={t("onb.cv.browse")}
          tabIndex={-1}
          onChange={(e) => handle(e.target.files?.[0])}
          data-testid="cv-input"
        />
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-bad">{errText(error, { mb: maxMb })}</p> : null}
    </div>
  );
}
