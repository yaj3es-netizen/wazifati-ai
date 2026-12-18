"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { api, newKey } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { Location, Suggestion } from "@/lib/types";
import { ICrosshair, IPin, ISearch } from "./icons";
import { Button, InlineError, Spinner, cx, inputCls } from "./ui";

const RADII = [10, 25, 50, 100];

export function LocationPicker({ value, onChange, before }: {
  value: Location | null;
  onChange: (l: Location) => void;
  before?: () => Promise<void>;
}) {
  const { t, lang, pick } = useI18n();
  const id = useId();
  const listId = `${id}-list`;
  const session = useMemo(() => newKey(), []);
  const [editing, setEditing] = useState(!value);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [radius, setRadius] = useState(value?.radius_km ?? 25);
  const [error, setError] = useState<unknown>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounced autocomplete; aborts stale requests.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctl = new AbortController();
    const h = setTimeout(async () => {
      try {
        const r = await api.autocomplete(term, lang, session, ctl.signal);
        setItems(r.suggestions);
        setActive(r.suggestions.length ? 0 : -1);
        setOpen(true);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setItems([]);
      } finally {
        if (!ctl.signal.aborted) setSearching(false);
      }
    }, 220);
    return () => { clearTimeout(h); ctl.abort(); };
  }, [q, lang, session]);

  async function choose(s: Suggestion | null) {
    setError(null);
    setOpen(false);
    setSaving(true);
    try {
      await before?.();
      const r = s
        ? await api.setLocation({ choice_id: s.id, text: s.label_en, radius_km: radius, session })
        : await api.setLocation({ text: q.trim(), radius_km: radius });
      onChange(r.location);
      setEditing(false);
      setQ("");
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  }

  function locateMe() {
    setGeoMsg(null);
    setError(null);
    if (!("geolocation" in navigator)) { setGeoMsg(t("onb.loc.unsupported")); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await before?.();
          const r = await api.geolocate(pos.coords.latitude, pos.coords.longitude, radius);
          onChange(r.location);
          setEditing(false);
        } catch (e) {
          setError(e);
        } finally {
          setLocating(false);
        }
      },
      () => { setLocating(false); setGeoMsg(t("onb.loc.denied")); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  }

  async function changeRadius(r: number) {
    setRadius(r);
    if (value && !editing) {
      try {
        const res = value.lat !== null && value.lon !== null && value.source === "geolocation"
          ? await api.geolocate(value.lat, value.lon, r)
          : await api.setLocation({ text: value.label, radius_km: r });
        onChange(res.location);
      } catch (e) { setError(e); }
    }
  }

  if (value && !editing) {
    return (
      <div>
        <div className="flex items-center gap-3 rounded-[12px] border border-line bg-subtle/60 p-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><IPin size={18} /></div>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">{t("onb.loc.selected")}</p>
            <p className="truncate font-medium" dir="auto" data-testid="location-label">{value.label}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { setEditing(true); setTimeout(() => inputRef.current?.focus(), 0); }}>{t("onb.loc.change")}</Button>
        </div>
        <RadiusChooser radius={value.radius_km ?? radius} onChange={changeRadius} />
        <InlineError error={error} />
      </div>
    );
  }

  const activeId = active >= 0 ? `${id}-opt-${active}` : undefined;
  return (
    <div>
      <label htmlFor={`${id}-input`} className="sr-only">{t("onb.loc.label")}</label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-muted"><ISearch size={18} /></span>
        <input
          ref={inputRef}
          id={`${id}-input`}
          role="combobox"
          aria-expanded={open && q.trim().length >= 2}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          dir="auto"
          value={q}
          placeholder={t("onb.loc.placeholder")}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setSearching(e.target.value.trim().length >= 2); if (e.target.value.trim().length < 2) setItems([]); }}
          onFocus={() => items.length && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(items.length - 1, a + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            else if (e.key === "Enter") {
              e.preventDefault();
              if (open && active >= 0 && items[active]) void choose(items[active]!);
              else if (q.trim().length >= 2) void choose(null);
            } else if (e.key === "Escape") setOpen(false);
          }}
          className={cx(inputCls, "h-12 ps-10 pe-10 text-base")}
        />
        {(searching || saving) && <span className="absolute inset-y-0 end-3 grid place-items-center text-muted"><Spinner /></span>}
        {open && q.trim().length >= 2 && !searching && (
          <ul id={listId} role="listbox" aria-label={t("onb.loc.label")}
            className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-72 overflow-auto rounded-[12px] border border-line bg-surface p-1 shadow-lg">
            {items.map((s, i) => (
              <li key={s.id} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); void choose(s); }}
                onMouseEnter={() => setActive(i)}
                className={cx("flex cursor-pointer items-center gap-2.5 rounded-[8px] px-3 py-2.5 text-sm", i === active && "bg-subtle")}>
                <IPin size={16} className="shrink-0 text-muted" />
                <span className="truncate" dir="auto">{pick(s.label_ar, s.label_en)}</span>
                {lang === "ar" && s.label_en && s.label_en !== s.label_ar && <span className="ms-auto truncate text-xs text-muted" dir="ltr">{s.label_en}</span>}
              </li>
            ))}
            {items.length === 0 && (
              <li role="option" aria-selected={false} id={`${id}-opt-text`}
                onMouseDown={(e) => { e.preventDefault(); void choose(null); }}
                className="cursor-pointer rounded-[8px] px-3 py-2.5 text-sm text-muted hover:bg-subtle">
                {t("onb.loc.noResults", { q: q.trim() })}
              </li>
            )}
          </ul>
        )}
      </div>
      <button type="button" onClick={locateMe} disabled={locating}
        className="mt-3 inline-flex items-center gap-2 rounded-[8px] text-sm font-medium text-accent hover:underline disabled:opacity-60">
        {locating ? <Spinner /> : <ICrosshair size={18} />}
        {locating ? t("onb.loc.locating") : t("onb.loc.use")}
      </button>
      {geoMsg && <p role="alert" className="mt-2 text-sm text-warn">{geoMsg}</p>}
      <RadiusChooser radius={radius} onChange={changeRadius} />
      <InlineError error={error} />
      {value && <Button variant="ghost" size="sm" className="mt-2" onClick={() => setEditing(false)}>{t("common.cancel")}</Button>}
    </div>
  );

}

function RadiusChooser({ radius: r, onChange: set }: { radius: number; onChange: (n: number) => void }) {
  const { t, num } = useI18n();
  return (
    <fieldset className="mt-4">
      <legend className="mb-2 text-sm font-medium">{t("onb.loc.radius")}</legend>
      <div className="flex flex-wrap gap-2">
        {RADII.map((n) => (
          <button key={n} type="button" aria-pressed={r === n} onClick={() => set(n)}
            className={cx("h-8 rounded-full border px-3 text-sm tabular", r === n ? "border-accent bg-accent-soft font-medium text-accent" : "border-line text-muted hover:text-fg")}>
            {t("onb.loc.km", { n: num(n) })}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
