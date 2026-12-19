import { Suspense } from "react";
import { LoginForm } from "./form";
import { AuthCard } from "@/components/auth-card";
import { fr } from "@/lib/i18n/fr";

export default function LoginPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <AuthCard title={fr.auth.title} subtitle={fr.auth.subtitle}>
      <Suspense fallback={<div className="h-[340px]" />}><SignIn searchParams={searchParams} /></Suspense>
    </AuthCard>
  );
}

// /auth/callback sends failed email links here with ?error=link. `next` is checked by the sign-in actions.
async function SignIn({ searchParams }: { searchParams: PageProps<"/connexion">["searchParams"] }) {
  const { error, next } = await searchParams;
  return (
    <>
      {error === "link" && <p role="alert" className="mb-6 text-[13px] text-rec-ink">{fr.auth.linkFailed}</p>}
      <LoginForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
