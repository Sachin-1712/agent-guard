import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { DEMO_PAYLOADS, type DemoVariant } from "@/lib/demo";

// Public, unauthenticated: a monitor fetches this the same way it fetches any
// third-party API. RLS would block an anonymous read of demo_endpoints, so the
// lookup uses the server-only service-role client.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string }> }
) {
  const { key } = await params;

  // The column is a uuid; comparing it to arbitrary text errors in Postgres.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)) {
    return NextResponse.json({ error: "Unknown demo endpoint." }, { status: 404 });
  }

  const supabase = supabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "Demo endpoint is not configured." }, { status: 500 });
  }

  const { data } = await supabase
    .from("demo_endpoints")
    .select("variant")
    .eq("id", key)
    .maybeSingle();

  if (!data) {
    return NextResponse.json({ error: "Unknown demo endpoint." }, { status: 404 });
  }

  return NextResponse.json(DEMO_PAYLOADS[data.variant as DemoVariant], {
    headers: { "cache-control": "no-store" },
  });
}
