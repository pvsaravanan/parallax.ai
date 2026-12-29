"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuthResponse, AuthUser } from "@parallax/shared";
import { GATEWAY_URL } from "./config";

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  setSession: (s: AuthResponse) => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setSession: ({ token, user }) => set({ token, user }),
      clear: () => set({ token: null, user: null }),
    }),
    { name: "parallax-auth" },
  ),
);

let guestRequest: Promise<string> | null = null;

/** Returns a session token, creating a guest session the first time. */
export async function ensureToken(): Promise<string> {
  const { token } = useAuthStore.getState();
  if (token) return token;
  guestRequest ??= fetch(`${GATEWAY_URL}/v1/auth/guest`, { method: "POST" })
    .then(async (res) => {
      if (!res.ok) throw new Error("Could not start a guest session. Is the gateway running?");
      const body = (await res.json()) as AuthResponse;
      useAuthStore.getState().setSession(body);
      return body.token;
    })
    .finally(() => {
      guestRequest = null;
    });
  return guestRequest;
}

async function authRequest(path: string, body: Record<string, string>): Promise<AuthUser> {
  const res = await fetch(`${GATEWAY_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error?.message ?? `Request failed (${res.status})`);
  useAuthStore.getState().setSession(data as AuthResponse);
  return (data as AuthResponse).user;
}

export const login = (email: string, password: string) => authRequest("/v1/auth/login", { email, password });
export const signup = (email: string, password: string, displayName: string) =>
  authRequest("/v1/auth/signup", { email, password, displayName });
export const logout = () => useAuthStore.getState().clear();
