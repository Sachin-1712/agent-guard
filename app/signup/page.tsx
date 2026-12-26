import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = { title: "Sign up — AgentGuard" };

export default function SignupPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1 px-5">
        <AuthForm mode="signup" />
      </main>
    </>
  );
}
