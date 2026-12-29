"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { login, signup } from "@/lib/auth";

/** Only same-site paths, so ?next= cannot redirect off-site. */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/chat";
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") await login(email, password);
      else await signup(email, password, name);
      router.push(next);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = "w-full rounded-lg border border-[#3a3a38] bg-[#1f1f1d] px-3 py-2.5 text-[14.5px] text-[#f0f0f5] outline-none placeholder:text-[#6b6b66] focus:border-accent";
  const nextQuery = next !== "/chat" ? `?next=${encodeURIComponent(next)}` : "";

  return (
    <main className="flex min-h-full items-center justify-center bg-[#262624] px-6 py-12">
      <div className="w-full max-w-[380px]">
        <Link href="/chat" className="font-serif text-2xl italic tracking-tight text-white">
          parallax.ai
        </Link>
        <h1 className="mt-6 text-[24px] font-medium text-[#f0f0f5]">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
        <p className="mt-1 text-[14px] text-[#a1a19d]">
          {mode === "login" ? "Sign in to manage API keys and usage." : "Get an API key for every open model. Chat and battles work without one."}
        </p>
        <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
          {mode === "signup" && (
            <input className={field} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label="Name" />
          )}
          <input className={field} type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-label="Email" />
          <input
            className={field}
            type="password"
            required
            minLength={mode === "signup" ? 8 : undefined}
            placeholder={mode === "signup" ? "Password (8+ characters)" : "Password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            aria-label="Password"
          />
          {error && <p role="alert" className="text-[13px] text-[#fca5a5]">{error}</p>}
          <button disabled={busy} className="mt-1 rounded-lg bg-white py-2.5 text-[14px] font-medium text-[#1c1c1a] hover:bg-gray-100 disabled:opacity-50">
            {busy ? "…" : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>
        <div className="mt-5 flex justify-between text-[13px] text-[#a1a19d]">
          {mode === "login" ? (
            <>
              <Link href={`/signup${nextQuery}`} className="hover:text-white">Create an account</Link>
              <Link href="/reset-password" className="hover:text-white">Forgot password?</Link>
            </>
          ) : (
            <Link href={`/login${nextQuery}`} className="hover:text-white">Already have an account? Sign in</Link>
          )}
        </div>
      </div>
    </main>
  );
}
