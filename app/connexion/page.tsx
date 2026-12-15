import { LoginForm } from "./form";
import { fr } from "@/lib/i18n/fr";

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-sm px-6 py-16">
      <h1 className="mb-6 text-2xl font-semibold">{fr.auth.title}</h1>
      <LoginForm />
    </main>
  );
}
