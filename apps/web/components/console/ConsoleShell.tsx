"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";

const TABS = [
  { href: "/console/keys", label: "API keys" },
  { href: "/console/usage", label: "Usage" },
  { href: "/console/webhooks", label: "Webhooks" },
];

export function ConsoleShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { ready, isSignedIn } = useAuth();

  return (
    <main className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[920px] px-6 py-10">
        <h1 className="font-serif text-[36px] tracking-tight text-[#f0f0f5]">Developer console</h1>
        <p className="mt-2 text-[14.5px] text-[#a1a19d]">One API key for every model, through an OpenAI-compatible API.</p>
        <nav className="mt-6 flex gap-1 border-b border-[#31312f]">
          {TABS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={`-mb-px border-b-2 px-3 py-2 text-[14px] transition-colors ${pathname === t.href ? "border-accent text-[#f0f0f5]" : "border-transparent text-[#a1a19d] hover:text-white"}`}
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <div className="pt-6">
          {!ready ? null : isSignedIn ? (
            children
          ) : (
            <div className="rounded-xl border border-[#31312f] px-6 py-10 text-center">
              <p className="text-[15px] text-[#e0e0e0]">Sign in to create API keys and see your usage.</p>
              <div className="mt-4 flex justify-center gap-2">
                <Link href={`/login?next=${encodeURIComponent(pathname)}`} className="rounded-lg bg-white px-4 py-2 text-[13.5px] font-medium text-[#1c1c1a] hover:bg-gray-100">
                  Sign in
                </Link>
                <Link href={`/signup?next=${encodeURIComponent(pathname)}`} className="rounded-lg border border-[#4a4a47] px-4 py-2 text-[13.5px] text-[#f0f0f5] hover:bg-[#31312f]">
                  Create account
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
