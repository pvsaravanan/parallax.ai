"use client";

import { useEffect, useState } from "react";
import { ensureToken, login, logout, signup, useAuthStore } from "@/lib/auth";

/** Current user. Creates a guest session on first use so chat and battles work without an account. */
export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  // The store rehydrates from localStorage after the first render: avoid a hydration mismatch.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  useEffect(() => {
    if (hydrated && !token) ensureToken().catch(() => {});
  }, [hydrated, token]);
  return {
    user: hydrated ? user : null,
    isSignedIn: hydrated && !!user && !user.isGuest,
    ready: hydrated && !!user,
    login,
    signup,
    logout,
  };
}
