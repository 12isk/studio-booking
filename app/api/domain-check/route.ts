import { DOMAIN_ANSWER } from "@/lib/domains";

// Public and constant: lib/domains.ts calls it on a studio's own domain to know that it reaches this app.
export const GET = () => new Response(DOMAIN_ANSWER, { headers: { "Cache-Control": "no-store" } });
