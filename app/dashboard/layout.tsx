import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import { Logo } from "@/components/logo";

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
      <header className="on-navy bg-navy text-white">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-2.5 sm:px-8">
          <div className="flex items-center gap-6">
            <Logo href="/dashboard" />
            <Link
              href="/health-check"
              className="hidden min-h-11 items-center text-sm text-navy-muted hover:text-white sm:inline-flex"
            >
              Check an API
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-sm text-navy-muted sm:inline">{user.email}</span>
            <form action={signOut}>
              <button
                type="submit"
                className="min-h-11 cursor-pointer text-sm font-medium transition-colors hover:text-citron"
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
