/** What staff can do to one booking. The SQL functions enforce the same rules; this only decides which buttons show. */
export type StaffActions = { approve: boolean; decline: boolean; cancel: boolean };

/** Pure: a request can be declined any time and approved before it starts; a confirmed booking can be cancelled
 *  before it starts. Everything else (holds, closed bookings) has no staff action here. */
export function staffActions(status: string, start: Date, now: Date): StaffActions {
  const future = now.getTime() < start.getTime();
  return {
    approve: status === "pending_approval" && future,
    decline: status === "pending_approval",
    cancel: status === "confirmed" && future,
  };
}

const RPC_ERRORS = ["not_pending", "not_confirmed", "not_allowed", "started"] as const;
export type StaffRpcError = (typeof RPC_ERRORS)[number] | "failed";

/** Pure: the result key for an error raised by approve_request / decline_request / cancel_booking_by_studio. */
export function staffRpcError(message: string | undefined): StaffRpcError {
  return RPC_ERRORS.find((k) => message?.includes(k)) ?? "failed";
}

/** Pure: when an unanswered request is really declined — its expiry, or the session start if that comes first
 *  (expire_requests() declines both). */
export function requestDeadline(requestExpiresAt: Date | null, start: Date): Date {
  return requestExpiresAt && requestExpiresAt.getTime() < start.getTime() ? requestExpiresAt : start;
}

const ERROR_RESULTS = new Set([
  "not_allowed", "not_pending", "not_confirmed", "started", "failed", "invalid", "not_hold", "no_manual_payment", "bad_method",
]);
/** Pure: whether a dashboard `?result=` key reports a refusal (alert icon) or a done action (check icon). */
export function resultTone(key: string): "ok" | "error" {
  return ERROR_RESULTS.has(key) ? "error" : "ok";
}

/** Pure: `cancel_reason` holds staff text, or the code 'request_expired' written by expire_requests(). */
export function cancelReasonLabel(reason: string | null, labels: { requestExpired: string }): string | null {
  if (!reason) return null;
  return reason === "request_expired" ? labels.requestExpired : reason;
}

/** Pure: requests staff can still answer. A request past its deadline is about to be declined by the cron job. */
export function openRequests<T extends { deadline: Date }>(rows: T[], now: Date): T[] {
  return rows.filter((r) => r.deadline.getTime() > now.getTime());
}
