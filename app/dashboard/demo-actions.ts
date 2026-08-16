"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { otherVariant, type DemoVariant } from "@/lib/demo";

export type DemoEndpoint = { id: string; variant: DemoVariant; url: string };

async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const headerList = await headers();
  const host = headerList.get("host") ?? "localhost:3000";
  const protocol = host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https";
  return `${protocol}://${host}`;
}

/** Returns the caller's demo endpoint, creating it on first visit. */
export async function getOrCreateDemoEndpoint(): Promise<DemoEndpoint | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const existing = await supabase
    .from("demo_endpoints")
    .select("id, variant")
    .eq("user_id", user.id)
    .maybeSingle();

  let row = existing.data;
  if (!row) {
    const created = await supabase
      .from("demo_endpoints")
      .insert({ user_id: user.id })
      .select("id, variant")
      .single();
    if (created.error) {
      console.error("getOrCreateDemoEndpoint: insert failed", created.error);
      return null;
    }
    row = created.data;
  }

  return {
    id: row.id,
    variant: row.variant as DemoVariant,
    url: `${await siteOrigin()}/api/demo/${row.id}`,
  };
}

/** Flips the demo payload so the next check sees a different schema. */
export async function toggleDemoVariant(): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("demo_endpoints")
    .select("id, variant")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) return;

  await supabase
    .from("demo_endpoints")
    .update({ variant: otherVariant(data.variant as DemoVariant) })
    .eq("id", data.id);

  revalidatePath("/dashboard", "layout");
}
