"use client";
import { useActionState } from "react";
import { primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";
import { manageCard, payByCard, type CardState } from "./actions";

const t = fr.billing.card;

/** `hint`: when the first charge happens. */
export function Card({ slug, paying, hint }: { slug: string; paying: boolean; hint: string | null }) {
  const [state, action, pending] = useActionState<CardState>((paying ? manageCard : payByCard).bind(null, slug), {});
  return (
    <section>
      <h2 className="mb-3 text-[14px] font-medium">{paying ? t.paying : fr.billing.how}</h2>
      {hint && <p className="mb-3 text-[14px] text-ink-2">{hint}</p>}
      <form action={action} className="flex flex-wrap items-center gap-4">
        <SubmitButton className={paying
          ? "h-10 max-md:h-11 rounded-lg border border-line-strong px-4 text-[14px] font-medium transition-colors duration-150 ease-studio hover:bg-raised disabled:opacity-50"
          : `${primaryBtn} max-md:h-11`}>{paying ? t.manage : t.pay}</SubmitButton>
        {state.error && !pending && <p role="alert" className="text-[13px] text-rec-ink">{t.error}</p>}
      </form>
    </section>
  );
}
