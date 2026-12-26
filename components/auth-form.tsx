"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp, type AuthState } from "@/app/auth/actions";

const initialState: AuthState = { status: "idle" };

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const [state, formAction, pending] = useActionState(
    isSignup ? signUp : signIn,
    initialState
  );

  return (
    <div className="panel mx-auto my-14 w-full max-w-md p-7 sm:my-20 sm:p-9">
      <h1 className="text-3xl font-semibold tracking-tight">
        {isSignup ? "Create an account" : "Sign in"}
      </h1>
      <p className="mt-2 text-sm text-muted">
        {isSignup
          ? "Start monitoring the APIs and MCP servers your agents depend on."
          : "Welcome back."}
      </p>

      <form action={formAction} className="mt-8 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-sm font-medium text-ink">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="field"
            placeholder="you@company.com"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium text-ink">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={isSignup ? 8 : undefined}
            autoComplete={isSignup ? "new-password" : "current-password"}
            className="field"
          />
          {isSignup ? (
            <p className="text-xs text-muted">At least 8 characters.</p>
          ) : null}
        </div>

        {state.status === "error" ? (
          <p role="alert" className="text-sm text-breaking">
            {state.message}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="btn btn-navy"
        >
          {pending ? "Working…" : isSignup ? "Create account" : "Sign in"}
        </button>
      </form>

      <p className="mt-6 text-sm text-muted">
        {isSignup ? "Already have an account? " : "No account yet? "}
        <Link
          href={isSignup ? "/login" : "/signup"}
          className="font-medium text-info underline underline-offset-2 hover:text-ink"
        >
          {isSignup ? "Sign in" : "Sign up"}
        </Link>
      </p>
    </div>
  );
}
