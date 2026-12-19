import { Suspense } from "react";
import { LoginForm } from "./form";
import { AuthCard } from "@/components/auth-card";
import { fr } from "@/lib/i18n/fr";

export default function LoginPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <AuthCard title={fr.auth.title} subtitle={fr.auth.subtitle}>
      <Suspense fallback={null}><LinkError searchParams={searchParams} /></Suspense>
      <LoginForm />
    </AuthCard>
  );
}

// /auth/callback sends failed email links here with ?error=link.
async function LinkError({ searchParams }: { searchParams: PageProps<"/connexion">["searchParams"] }) {
  if ((await searchParams).error !== "link") return null;
  return <p role="alert" className="mb-6 text-[13px] text-rec-ink">{fr.auth.linkFailed}</p>;
}
