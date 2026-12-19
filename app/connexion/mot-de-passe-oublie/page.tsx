import { AuthCard } from "@/components/auth-card";
import { fr } from "@/lib/i18n/fr";
import { ForgotPasswordForm } from "./form";

export default function ForgotPasswordPage() {
  return (
    <AuthCard title={fr.auth.forgotTitle} subtitle={fr.auth.forgotHint}>
      <ForgotPasswordForm />
    </AuthCard>
  );
}
