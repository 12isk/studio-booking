import Link from "next/link";
import { AuthCard, authLink } from "@/components/auth-card";
import { fr } from "@/lib/i18n/fr";
import { PLATFORM_LEGAL } from "@/lib/legal/platform";
import { SignupForm } from "./form";

export default function SignupPage() {
  return (
    <AuthCard title={fr.signup.title} subtitle={fr.signup.subtitle}>
      <SignupForm />
      <p className="mt-6 flex flex-wrap justify-center gap-x-5 border-t border-line pt-4">
        {PLATFORM_LEGAL && <Link href="/conditions" className={`inline-flex min-h-11 items-center ${authLink}`}>{fr.legal.terms}</Link>}
        <Link href="/confidentialite" className={`inline-flex min-h-11 items-center ${authLink}`}>{fr.legal.privacy}</Link>
      </p>
    </AuthCard>
  );
}
