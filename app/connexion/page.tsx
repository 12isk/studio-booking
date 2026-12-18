import Link from "next/link";
import { LoginForm } from "./form";
import { fr } from "@/lib/i18n/fr";
import { Logo } from "@/components/logo";

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-stone">
      <header className="mx-auto flex h-16 w-full max-w-[1280px] items-center px-6 md:px-10">
        <Link href="/" className="rounded-md"><Logo name={fr.app.name} /></Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-6 pt-12 pb-24 md:items-center md:pt-0">
        <div className="rise w-full max-w-[400px] rounded-2xl border border-line bg-surface p-8 shadow-[0_8px_24px_rgb(0_0_0/0.06)]">
          <h1 className="text-[24px] font-medium leading-tight tracking-[-0.01em]">{fr.auth.title}</h1>
          <p className="mt-1 mb-8 text-[14px] text-ink-3">{fr.auth.subtitle}</p>
          <LoginForm />
        </div>
      </main>
    </div>
  );
}
