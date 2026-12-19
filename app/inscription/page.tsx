import { AuthCard } from "@/components/auth-card";
import { fr } from "@/lib/i18n/fr";
import { SignupForm } from "./form";

export default function SignupPage() {
  return (
    <AuthCard title={fr.signup.title} subtitle={fr.signup.subtitle}>
      <SignupForm />
    </AuthCard>
  );
}
