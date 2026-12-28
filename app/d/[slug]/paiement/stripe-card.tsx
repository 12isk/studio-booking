"use client";
import { useActionState } from "react";
import { ArrowUpRight, Check } from "lucide-react";
import { connectStripe, type ConnectResult } from "./actions";
import { primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";

const t = fr.payment.card;

export function StripeCard({ slug, state, failed }: { slug: string; state: "connect" | "unfinished" | "active"; failed: boolean }) {
  const [result, action, pending] = useActionState<ConnectResult, FormData>(connectStripe.bind(null, slug), { status: failed ? "error" : "idle" });
  return (
    <section className="mb-10 rounded-xl border border-line bg-surface p-5">
      <h2 className="flex items-center gap-2 text-[15px] font-medium">
        {state === "active" && <Check size={16} strokeWidth={1.5} className="text-ink-2" />}
        {state === "active" ? t.active : t.title}
      </h2>
      <p className="mt-1.5 max-w-prose text-[14px] text-ink-2">
        {state === "active" ? t.activeHint : state === "unfinished" ? t.unfinishedHint : t.connectHint}
      </p>
      {state === "active" ? (
        <a href="https://dashboard.stripe.com" target="_blank" rel="noreferrer"
          className="mt-4 inline-flex items-center gap-1 text-[14px] text-ink underline-offset-4 hover:underline">
          {t.dashboard}<ArrowUpRight size={16} strokeWidth={1.5} />
        </a>
      ) : (
        <form action={action} className="mt-4 flex flex-wrap items-center gap-4">
          <SubmitButton className={primaryBtn}>{state === "unfinished" ? t.finish : t.connect}</SubmitButton>
          {result.status === "error" && !pending && <p role="alert" className="text-[13px] text-rec-ink">{t.error}</p>}
        </form>
      )}
    </section>
  );
}
