"use client";

/** Runs while the browser reads the HTML, before the first paint. Inert on in-app navigation (Next guide "Preventing flash"). */
export function InlineScript({ code }: { code: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: code }}
    />
  );
}
