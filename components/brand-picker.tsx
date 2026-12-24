"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { ArrowDown, ArrowDownRight, ArrowRight, ChevronDown } from "lucide-react";
import { labelCls } from "@/components/form-bits";
import { StudioMark } from "@/components/studio-header";
import { logoColors, looksLike } from "@/lib/logo-colors";
import { brandColors, isAdjusted, partner, type Brand } from "@/lib/theme";
import { fr } from "@/lib/i18n/fr";

const t = fr.branding;
const PLAIN = ["#171717", "#c4bc00", "#d9481c", "#b3264a", "#6b3fa0", "#1e4fa8", "#0f766e", "#2f6b3a"];
const PAIRS = [["#d9481c", "#b3264a"], ["#6b3fa0", "#1e4fa8"], ["#c4bc00", "#e07b1a"], ["#0f766e", "#1e4fa8"], ["#b3264a", "#6b3fa0"], ["#171717", "#55555c"]];
const DIRECTIONS = [[90, t.right, ArrowRight], [135, t.diagonal, ArrowDownRight], [180, t.down, ArrowDown]] as const;
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const box = `rounded-lg border border-line-strong text-[14px] transition-colors duration-150 ease-studio hover:bg-hover aria-pressed:border-ink aria-pressed:bg-raised ${focus}`;
const paint = (c: string[], angle: number): CSSProperties => ({ background: c[1] ? `linear-gradient(${angle}deg,${c[0]},${c[1]})` : c[0] });

// The library names its two sliders in English only.
const nameSliders = (el: HTMLDivElement | null) =>
  el?.querySelectorAll("[role=slider]").forEach((s, i) => s.setAttribute("aria-label", i ? t.hue : t.shade));

/** The studio's colour: a plain one or a two-colour gradient. Suggestions first, exact control behind a button. */
export function BrandPicker({ value, onChange, name, logoUrl }: { value: Brand; onChange: (b: Brand) => void; name: string; logoUrl: string | null }) {
  const [open, setOpen] = useState(false);
  const [end, setEnd] = useState<"color" | "color2">("color");
  const [second, setSecond] = useState(value.color2); // kept while on plain, so going back finds it again
  const [logo, setLogo] = useState<{ url: string; colors: string[] } | null>(null);

  useEffect(() => {
    if (!logoUrl) return;
    let on = true;
    logoColors(logoUrl).then((colors) => { if (on) setLogo({ url: logoUrl, colors }); }, (e) => console.warn("logo colours", e));
    return () => { on = false; };
  }, [logoUrl]);

  const isGradient = value.color2 !== null;
  const mine = logoUrl && logo?.url === logoUrl ? logo.colors : [];
  const fromLogo = !isGradient ? mine.map((c) => [c]) : mine.length ? [[mine[0], mine[1] ?? partner(mine[0])]] : [];
  const picks = [...fromLogo, ...(isGradient ? PAIRS : PLAIN.map((c) => [c])).filter((p) => !fromLogo.some((l) => l.every((c, i) => looksLike(c, p[i]))))];
  const edited = isGradient ? end : "color";
  const set = (part: Partial<Brand>) => { if (part.color2) setSecond(part.color2); onChange({ ...value, ...part }); };

  return (
    <div>
      <input type="hidden" name="color" value={value.color} />
      <input type="hidden" name="color2" value={value.color2 ?? ""} />
      <input type="hidden" name="angle" value={value.angle} />
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
        <div role="group" aria-label={t.color} className="min-w-0">
          <span className={labelCls}>{t.color}</span>
          <div className="mb-4 inline-flex rounded-lg bg-frame p-1">
            {[false, true].map((g) => (
              <button key={String(g)} type="button" aria-pressed={g === isGradient}
                onClick={() => { setEnd("color"); set({ color2: g ? value.color2 ?? second ?? partner(value.color) : null }); }}
                className={`h-8 rounded-md border border-transparent px-4 text-[14px] text-ink-2 transition-colors duration-150 ease-studio max-md:h-10 aria-pressed:border-line aria-pressed:bg-surface aria-pressed:text-ink ${focus}`}>
                {g ? t.gradient : t.plain}
              </button>
            ))}
          </div>

          <div role="group" aria-label={t.suggestions} className="flex flex-wrap gap-2.5">
            {picks.map((c, i) => (
              <button key={`${i}-${c.join()}`} type="button" style={paint(c, value.angle)}
                aria-label={`${c.join(" → ")}${i < fromLogo.length ? ` (${t.fromLogo})` : ""}`} title={i < fromLogo.length ? t.fromLogo : undefined}
                aria-pressed={c[0] === value.color && (c[1] ?? null) === value.color2}
                onClick={() => set(isGradient ? { color: c[0], color2: c[1] } : { color: c[0] })}
                className={`size-8 rounded-full border border-line-strong ring-offset-2 ring-offset-surface transition-shadow duration-150 ease-studio max-md:size-10 aria-pressed:ring-2 aria-pressed:ring-ink ${focus}`} />
            ))}
          </div>

          {isGradient && (
            <div className="mt-4 flex items-center gap-2">
              <span className="mr-1 text-[13px] text-ink-2">{t.direction}</span>
              {DIRECTIONS.map(([angle, label, Icon]) => (
                <button key={angle} type="button" aria-label={label} title={label} aria-pressed={value.angle === angle} onClick={() => set({ angle })}
                  className={`inline-flex size-9 items-center justify-center max-md:size-11 ${box}`}><Icon size={16} strokeWidth={1.5} /></button>
              ))}
            </div>
          )}

          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
            className={`mt-3 inline-flex h-11 items-center gap-1.5 rounded-lg text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:text-ink ${focus}`}>
            {t.customize}<ChevronDown size={16} strokeWidth={1.5} className={`transition-transform duration-150 ease-studio ${open ? "rotate-180" : ""}`} />
          </button>

          {open && (
            <div ref={nameSliders} className="brand-picker rise-in mt-1 space-y-3.5">
              {isGradient && (
                <div className="flex gap-2">
                  {(["color", "color2"] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={end === k} onClick={() => setEnd(k)} className={`flex h-10 flex-1 items-center gap-2 px-3 max-md:h-11 ${box}`}>
                      <span aria-hidden="true" className="size-4 rounded-full border border-line-strong" style={{ background: value[k] ?? undefined }} />{k === "color" ? t.first : t.second}
                    </button>
                  ))}
                </div>
              )}
              <HexColorPicker color={value[edited] ?? value.color} onChange={(c) => set({ [edited]: c })} />
              <label className="flex items-center gap-3 text-[13px] text-ink-2">
                {t.code}
                <HexColorInput prefixed color={value[edited] ?? value.color} onChange={(c) => { if (c.length === 7) set({ [edited]: c.toLowerCase() }); }}
                  className="timecode h-10 w-28 rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink focus-visible:border-ink focus-visible:outline-none max-md:h-11 max-md:text-[16px]" />
              </label>
            </div>
          )}
        </div>

        <div className="min-w-0">
          <span className={labelCls}>{t.previewPage}</span>
          <div aria-hidden="true" style={brandColors(value, "light") as CSSProperties} className="light rounded-xl border border-line bg-stone p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-[14px] tracking-[-0.01em]"><StudioMark logoUrl={logoUrl} /><span className="truncate">{name}</span></span>
              <Sample className="h-8 rounded-full px-3.5">{fr.studio.book}</Sample>
            </div>
            <div className="timecode mt-4 flex gap-2 text-[13px]">
              {["14:00", "15:00", "16:00"].map((h, i) => (
                <span key={h} className={`inline-flex h-9 items-center rounded-lg border px-3 ${i === 1 ? "brand-fill border-transparent" : "border-line-strong bg-surface"}`}>{h}</span>
              ))}
            </div>
          </div>
          <span className={`${labelCls} mt-4`}>{t.previewApp}</span>
          <div aria-hidden="true" className="grid grid-cols-2 gap-2">
            {(["light", "dark"] as const).map((mode) => (
              <div key={mode} style={brandColors(value, mode) as CSSProperties} className={`preview-${mode} flex h-20 items-center justify-center rounded-xl border border-line`}>
                <Sample className="h-9 rounded-lg px-3.5">{fr.settings.save}</Sample>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-4 text-[13px] text-ink-3">{t.colorHint}</p>
      <p role="status" className="mt-1 text-[13px] text-ink-2">{isAdjusted(value) ? t.adjusted : ""}</p>
    </div>
  );
}

const Sample = ({ className, children }: { className: string; children: ReactNode }) =>
  <span className={`brand-fill inline-flex shrink-0 items-center text-[14px] font-medium ${className}`}>{children}</span>;
