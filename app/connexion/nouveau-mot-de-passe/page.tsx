import { Suspense } from "react";
import Link from "next/link";
import { AuthCard, authLink } from "@/components/auth-card";
import { createSessionClient } from "@/lib/supabase/server";
import { fr } from "@/lib/i18n/fr";
import { NewPasswordForm } from "./form";

// Reached from the reset email: /auth/callback has already opened a session for the account.
export default function NewPasswordPage() {
  return (
    <AuthCard title={fr.auth.newTitle} subtitle={fr.auth.newHint}>
      <Suspense fallback={<div className="h-52" />}><NewPassword /></Suspense>
    </AuthCard>
  );
}

async function NewPassword() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user?.email) return <NewPasswordForm email={user.email} />;
  return (
    <div className="space-y-4">
      <p role="alert" className="text-[13px] text-rec-ink">{fr.auth.linkExpired}</p>
      <Link href="/connexion/mot-de-passe-oublie" className={authLink}>{fr.auth.resetAgain}</Link>
    </div>
  );
}
