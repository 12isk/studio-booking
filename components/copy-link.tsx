"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copies the value; if the browser refuses clipboard access, selects the field instead so Ctrl+C works. */
export function CopyLink({ value, label, copiedLabel, inputId }: { value: string; label: string; copiedLabel: string; inputId: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const select = () => (document.getElementById(inputId) as HTMLInputElement | null)?.select();
    if (!navigator.clipboard) return select();
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }, select);
  };
  return (
    <button type="button" onClick={copy}
      className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-brand max-md:h-11 px-4 text-[14px] text-brand-fg transition-colors duration-150 ease-studio hover:bg-brand-hover">
      {copied ? <Check size={16} strokeWidth={1.5} /> : <Copy size={16} strokeWidth={1.5} />}
      <span aria-live="polite">{copied ? copiedLabel : label}</span>
    </button>
  );
}
