"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-reads the page every 3 s while the payment is being checked, for a minute at most. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let left = 20;
    const timer = setInterval(() => {
      if (left-- <= 0) return clearInterval(timer);
      router.refresh();
    }, 3000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
