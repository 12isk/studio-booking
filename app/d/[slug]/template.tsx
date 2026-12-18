import type { ReactNode } from "react";

// Unlike the layout, a template remounts on every navigation, so each dashboard page
// fades in when you switch (calendar, new booking, prices...). CSS only, 350ms.
export default function DashboardPageTemplate({ children }: { children: ReactNode }) {
  return <div className="page-in flex min-w-0 flex-1 flex-col">{children}</div>;
}
