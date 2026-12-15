import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

// No session, no cookies: public reads that RLS allows for everyone (live studios, catalogue).
// Safe to use inside cached functions.
export function createAnonClient() {
  return createClient<Database>(env.supabaseUrl, env.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
