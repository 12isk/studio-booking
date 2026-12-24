// Admin dates, in the platform owner's time zone (each studio's own zone is only used in its dashboard).
const timeZone = "Europe/Paris";
const day = new Intl.DateTimeFormat("fr-FR", { timeZone, day: "numeric", month: "short", year: "numeric" });
const moment = new Intl.DateTimeFormat("fr-FR", { timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const onDay = (d: Date) => day.format(d);
export const atTime = (d: Date) => moment.format(d);
