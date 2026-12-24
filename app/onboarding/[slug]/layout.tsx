import { Suspense } from "react";
import { AdminBar } from "@/components/admin-bar";

export default function SetupLayout({ children, params }: LayoutProps<"/onboarding/[slug]">) {
  return (
    <>
      <div className="app"><Suspense fallback={null}><AdminBar params={params} /></Suspense></div>
      {children}
    </>
  );
}
