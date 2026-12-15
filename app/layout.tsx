import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Studio Booking",
  description: "Réservation en ligne pour studios d'enregistrement",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-white text-neutral-900">{children}</body>
    </html>
  );
}
