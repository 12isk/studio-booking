import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { AuthCard } from "@/components/auth-card";
import { FormBones, Loading } from "@/components/skeleton";
import { adminNext, adminState } from "@/lib/admin";
import { adminDoor, showsCodeForm } from "@/lib/admin-rules";
import { createSessionClient } from "@/lib/supabase/server";
import { fr } from "@/lib/i18n/fr";
import { CodeForm, SetupForm } from "./form";

const t = fr.admin.verify;

export default function VerificationPage({ searchParams }: PageProps<"/admin/verification">) {
  return (
    <AuthCard title={t.title} subtitle={t.subtitle}>
      <Suspense fallback={<Loading><FormBones fields={1} /></Loading>}><Verification searchParams={searchParams} /></Suspense>
    </AuthCard>
  );
}

async function Verification({ searchParams }: { searchParams: PageProps<"/admin/verification">["searchParams"] }) {
  const { next: asked } = await searchParams;
  const next = typeof asked === "string" ? adminNext(asked) : undefined;
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  const state = user ? await adminState(supabase) : "none";
  const door = adminDoor(!!user, state);
  if (door === "signin") redirect("/connexion?next=/admin");
  if (door === "notFound") notFound();
  const [{ data: level }, { data: factors, error }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(), supabase.auth.mfa.listFactors(),
  ]);
  if (!showsCodeForm(state, level?.currentLevel ?? null, !!next)) redirect(next ?? "/admin");
  if (error) return <p role="alert" className="text-[13px] text-rec-ink">{t.errors.failed}</p>;
  const phone = factors.totp[0];
  return phone ? <CodeForm factorId={phone.id} next={next} /> : <SetupForm next={next} />;
}
