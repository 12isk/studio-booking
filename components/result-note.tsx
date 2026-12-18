import { Check, CircleAlert } from "lucide-react";
import { resultTone } from "@/lib/booking-status";

/** The message shown after a dashboard action (`?result=`): a check when it worked, an alert when it was refused. */
export function ResultNote({ result, className = "", children }: { result: string; className?: string; children: React.ReactNode }) {
  const error = resultTone(result) === "error";
  const Icon = error ? CircleAlert : Check;
  return (
    <p role={error ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl border border-line bg-surface px-4 py-3 text-[14px] ${className}`}>
      <Icon size={16} strokeWidth={1.5} className={`mt-0.5 shrink-0 ${error ? "text-rec-ink" : "text-ink-2"}`} />
      <span>{children}</span>
    </p>
  );
}
