import type { ReactNode } from "react";
import { LOADING } from "@/lib/i18n/loading";

// What a page shows while its data loads: grey shapes in the places and sizes of the real content, so nothing jumps
// and nobody takes "loading" for "nothing here". Colour and pulse: .bone in globals.css.

/** Around every skeleton: screen readers hear « Chargement… », not the shapes. Adds no box of its own. */
export function Loading({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="contents">
      <span className="sr-only">{LOADING.fr}</span>
      <div aria-hidden="true" className="contents">{children}</div>
    </div>
  );
}

export const Bone = ({ className }: { className: string }) => <span className={`bone block ${/\brounded/.test(className) ? "" : "rounded-md"} ${className}`} />;

/** One line of text: as tall as the real line when `className` has the same text size. */
export const TextBone = ({ className = "text-[14px]", width }: { className?: string; width: string }) => (
  <span className={`flex h-[1.5em] min-w-0 items-center ${className}`}><Bone className={`h-[0.7em] max-w-full ${width}`} /></span>
);

const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const WIDTHS = ["w-40", "w-28", "w-36", "w-32"];

/** A bordered list: a name, a line under it (`sub`), something at the end of the row. */
export function RowBones({ rows = 3, sub = true, row = "min-h-14 px-4 py-2", end = "w-16" }: { rows?: number; sub?: boolean; row?: string; end?: string }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {times(rows).map((i) => (
        <li key={i} className={`flex items-center gap-4 ${row}`}>
          <div className="min-w-0 flex-1">
            <TextBone width={WIDTHS[i % WIDTHS.length]} />
            {sub && <TextBone className="text-[13px]" width="w-52" />}
          </div>
          <TextBone className="text-[13px]" width={end} />
        </li>
      ))}
    </ul>
  );
}

/** Cards of the deposit and refund queues: who and how much, then the form. */
export function CardBones({ form = true }: { form?: boolean }) {
  return (
    <ul className="mt-8 space-y-3">
      {times(2).map((i) => (
        <li key={i} className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-start justify-between gap-3 max-sm:flex-col">
            <div><TextBone width={WIDTHS[i]} /><TextBone className="mt-0.5 text-[13px]" width="w-52" /><TextBone className="mt-1 text-[13px]" width="w-28" /></div>
            <div className="flex flex-col items-end"><TextBone className="text-[18px]" width="w-28" /><TextBone className="text-[13px]" width="w-16" /><TextBone className="mt-1 text-[13px]" width="w-24" /></div>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
            {form && <><div><TextBone className="mb-1 text-[13px]" width="w-14" /><Bone className="h-9 w-28 rounded-lg" /></div>
            <div className="min-w-40 flex-1"><TextBone className="mb-1 text-[13px]" width="w-32" /><Bone className="h-9 rounded-lg" /></div></>}
            <Bone className="h-9 w-32 rounded-full" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A label and its field. */
export const FieldBone = ({ className = "", hint = false, control = "h-10 max-md:h-11" }: { className?: string; hint?: boolean; control?: string }) => (
  <div className={className}>
    <TextBone className="mb-1.5 text-[13px]" width="w-24" />
    <Bone className={`w-full rounded-lg ${control}`} />
    {hint && <TextBone className="mt-1.5 text-[13px]" width="w-56" />}
  </div>
);

export const ButtonBone = ({ className = "h-10 max-md:h-11 w-28 rounded-lg" }: { className?: string }) => <Bone className={className} />;

/** A short form: fields one under the other, then its button. */
export function FormBones({ fields = 2, hint = false, children }: { fields?: number; hint?: boolean; children?: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-4">
      {times(fields).map((i) => <FieldBone key={i} hint={hint && i === fields - 1} />)}
      {children}
      <ButtonBone />
    </div>
  );
}

/** The sidebar menu: one group of rows per number. */
export function NavBones({ groups }: { groups: number[] }) {
  return (
    <div className="space-y-6">
      {groups.map((rows, g) => (
        <div key={g} className="space-y-0.5">
          {times(rows).map((i) => (
            <div key={i} className="flex h-9 max-md:h-11 items-center gap-2.5 px-2"><Bone className="size-4 rounded" /><Bone className={`h-2.5 ${["w-24", "w-16", "w-20", "w-28"][i % 4]}`} /></div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A step of the setup: progress, title, hint, then its card. */
export function StepSkeleton() {
  return (
    <Loading>
      <div className="flex items-center gap-4"><TextBone className="text-[13px]" width="w-6" /><span className="h-px flex-1 bg-line-strong" /></div>
      <Bone className="mt-5 h-8 w-64 max-w-full md:h-10" />
      <TextBone className="mt-1.5 text-[16px]" width="w-96" />
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 md:p-8">
        <div className="space-y-5"><FieldBone /><FieldBone /><FieldBone /></div>
        <div className="mt-8 flex justify-end border-t border-line pt-5"><ButtonBone className="h-11 w-32 rounded-lg" /></div>
      </div>
    </Loading>
  );
}
