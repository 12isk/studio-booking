import { Suspense } from "react";
import Link from "next/link";
import { AuthCard, authLink, authPrimary } from "@/components/auth-card";
import { FormBones, Loading } from "@/components/skeleton";
import { createSessionClient } from "@/lib/supabase/server";
import { fr } from "@/lib/i18n/fr";
import { mustConfirmCode } from "@/lib/password";
import { NewPasswordForm } from "./form";

// Reached from the reset email: /auth/callback has already opened a session for the account.
export default function NewPasswordPage() {
  return (
    <AuthCard title={fr.auth.newTitle} subtitle={fr.auth.newHint}>
      <Suspense fallback={<Loading><FormBones /></Loading>}><NewPassword /></Suspense>
    </AuthCard>
  );
}

async function NewPassword() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user?.email) {
    const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    return mustConfirmCode(user.factors, level?.currentLevel ?? null) ? <ConfirmCode /> : <NewPasswordForm email={user.email} />;
  }
  return (
    <div className="space-y-4">
      <p role="alert" className="text-[13px] text-rec-ink">{fr.auth.linkExpired}</p>
      <Link href="/connexion/mot-de-passe-oublie" className={authLink}>{fr.auth.resetAgain}</Link>
    </div>
  );
}

// Said before the form, not after: Supabase would refuse the password. The code page comes back here.
function ConfirmCode() {
  return (
    <div className="space-y-4">
      <p className="text-[14px] leading-relaxed text-ink-2">{fr.auth.passwordErrors.needsCode}</p>
      <Link href="/admin/verification?next=/connexion/nouveau-mot-de-passe" className={`${authPrimary} max-md:h-11 flex items-center justify-center`}>{fr.auth.confirmCode}</Link>
    </div>
  );
}
