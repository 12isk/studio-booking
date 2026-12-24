// Shared dashboard form styles: one control height, one radius, one focus treatment.
export const inputCls =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-[14px] text-ink placeholder:text-ink-3 transition-colors duration-150 ease-studio focus-visible:border-ink focus-visible:outline-none";
export const labelCls = "mb-1.5 block text-[13px] font-medium text-ink-2";
export const primaryBtn =
  "inline-flex h-10 items-center justify-center rounded-lg brand-fill px-4 text-[14px] font-medium transition-[background-color,transform] duration-150 ease-studio hover:brand-fill-hover active:scale-[0.99] disabled:opacity-60";
/** The button that makes a serious decision final (cancel, remove, suspend). The step before it stays quiet. */
export const dangerBtn =
  "inline-flex h-10 max-md:h-11 items-center justify-center rounded-lg bg-danger px-4 text-[14px] font-medium text-on-danger transition-[background-color,transform] duration-150 ease-studio hover:bg-danger-hover active:scale-[0.99] disabled:opacity-60";
