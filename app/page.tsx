import Link from "next/link";
import { fr } from "@/lib/i18n/fr";

export default function Home() {
  return (
    <main className="mx-auto max-w-xl px-6 py-16">
      <h1 className="text-3xl font-semibold">{fr.app.name}</h1>
      <p className="mt-3 text-neutral-600">{fr.app.tagline}</p>
      <Link href="/connexion" className="mt-8 inline-block rounded-lg bg-brand px-4 py-2 text-brand-fg">
        {fr.auth.signIn}
      </Link>
    </main>
  );
}
