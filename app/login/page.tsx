import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Sign in — AgentGuard" };

export default function LoginPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 px-5">
        <AuthForm mode="login" />
      </main>
    </>
  );
}
