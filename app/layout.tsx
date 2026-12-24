import type { Metadata } from "next";
import { DM_Sans, Geist_Mono } from "next/font/google";
import { InlineScript } from "@/components/inline-script";
import { themeScript } from "@/lib/app-theme";
import "./globals.css";

const dmSans = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-dm-sans", display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Studio Booking",
  description: "Réservation en ligne pour studios d'enregistrement",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${dmSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col bg-bg text-ink">
        <InlineScript code={themeScript} />
        {children}
      </body>
    </html>
  );
}
