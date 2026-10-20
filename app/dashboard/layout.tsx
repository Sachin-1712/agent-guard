import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The real auth gate. proxy.ts only refreshes the session cookie; Next's own
  // guidance is not to treat proxy as an authorization boundary.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <>
      <header className="border-b border-zinc-900">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="font-mono text-sm font-semibold tracking-tight text-zinc-100"
            >
              agent<span className="text-emerald-400">guard</span>
            </Link>
            <Link href="/health-check" className="text-sm text-zinc-400 hover:text-zinc-100">
              Health check
            </Link>
            <Link href="/finance" className="text-sm text-sky-300 hover:text-sky-100">Finance</Link>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-zinc-500 sm:inline">{user.email}</span>
            <form action={signOut}>
              <button
                type="submit"
                className="text-sm text-zinc-400 transition-colors hover:text-zinc-100"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </>
  );
}
