import { createBrowserClient } from "@supabase/ssr";

/** Browser-side client. Only ever sees the anon key, which RLS constrains. */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
