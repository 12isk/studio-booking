import { Suspense } from "react";
import { LoginForm } from "./form";
import { PasskeyButton } from "./passkey-button";
import { AuthCard } from "@/components/auth-card";
import { FormBones, Loading } from "@/components/skeleton";
import { showsPasskey } from "@/lib/admin-rules";
import { fr } from "@/lib/i18n/fr";

export default function LoginPage({ searchParams }: PageProps<"/connexion">) {
  return (
    <AuthCard title={fr.auth.title} subtitle={fr.auth.subtitle}>
      <Suspense fallback={<Loading><div className="h-[340px]"><FormBones /></div></Loading>}><SignIn searchParams={searchParams} /></Suspense>
    </AuthCard>
  );
}

// /auth/callback sends failed email links here with ?error=link. `next` is checked by the sign-in actions.
async function SignIn({ searchParams }: { searchParams: PageProps<"/connexion">["searchParams"] }) {
  const { error, next: asked } = await searchParams;
  const next = typeof asked === "string" ? asked : undefined;
  return (
    <>
      {error === "link" && <p role="alert" className="mb-6 text-[13px] text-rec-ink">{fr.auth.linkFailed}</p>}
      {next && showsPasskey(next) && <PasskeyButton next={next} />}
      <LoginForm next={next} />
    </>
  );
}
