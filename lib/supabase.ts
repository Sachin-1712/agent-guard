import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Server-only: uses the service-role key, which bypasses RLS. Import this
// from server actions exclusively — never from anything reachable by the
// client bundle. The env vars have no NEXT_PUBLIC_ prefix on purpose.
export function supabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return null;
  }
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}
