import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

// Signed-in studio staff on app.<domain>. RLS applies with the user's identity.
// connection(): auth checks read the clock (token expiry), so session work must wait for the real request,
// not run during Next's prerender pass where cookies exist but Date.now() is not allowed.
export async function createSessionClient() {
  await connection();
  const cookieStore = await cookies();
  return createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: proxy.ts refreshes the session instead.
        }
      },
    },
  });
}
