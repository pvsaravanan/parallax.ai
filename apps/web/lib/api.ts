"use client";

import type { ChatMessage } from "@parallax/shared";
import { ensureToken, useAuthStore } from "./auth";
import { BATTLE_URL, GATEWAY_URL } from "./config";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

async function authedFetch(url: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const token = await ensureToken();
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init.headers, Authorization: `Bearer ${token}` },
  });
  // Expired or revoked session: drop it and retry once as a guest (the sidebar then offers sign-in).
  if (res.status === 401 && !retried) {
    useAuthStore.getState().clear();
    return authedFetch(url, init, true);
  }
  return res;
}

async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error?.message ?? `Request failed (${res.status})`, data?.error?.code);
  return data as T;
}

export const gateway = {
  get: <T>(path: string) => authedFetch(`${GATEWAY_URL}${path}`).then((r) => json<T>(r)),
  post: <T>(path: string, body: unknown) =>
    authedFetch(`${GATEWAY_URL}${path}`, { method: "POST", body: JSON.stringify(body) }).then((r) => json<T>(r)),
  del: <T>(path: string) => authedFetch(`${GATEWAY_URL}${path}`, { method: "DELETE" }).then((r) => json<T>(r)),
};

export const battle = {
  get: <T>(path: string) => authedFetch(`${BATTLE_URL}${path}`).then((r) => json<T>(r)),
  post: <T>(path: string, body: unknown) =>
    authedFetch(`${BATTLE_URL}${path}`, { method: "POST", body: JSON.stringify(body) }).then((r) => json<T>(r)),
};

/** Public (no auth) GET, for SWR. */
export const publicFetcher = async <T>(url: string): Promise<T> => json<T>(await fetch(url));

/** Reads an SSE response body, calling onData for each `data:` payload until `[DONE]` or end. */
async function readSSE(res: Response, onData: (data: string) => void) {
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.error?.message ?? `Request failed (${res.status})`, data?.error?.code);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      onData(data);
    }
  }
}

export interface StreamOptions {
  signal?: AbortSignal;
  onDelta: (text: string) => void;
}

/** Streams a chat completion from the gateway (Direct and Side-by-Side modes). */
export async function streamChat(model: string, messages: ChatMessage[], { signal, onDelta }: StreamOptions) {
  const res = await authedFetch(`${GATEWAY_URL}/v1/chat/completions`, {
    method: "POST",
    body: JSON.stringify({ model, messages, stream: true }),
    signal,
  });
  await readSSE(res, (data) => {
    const parsed = JSON.parse(data);
    if (parsed.error) throw new ApiError(502, parsed.error.message ?? "The model stream failed.");
    const content = parsed.choices?.[0]?.delta?.content;
    if (content) onDelta(content);
  });
}

/** Streams one anonymous side of a battle. */
export async function streamBattleTurn(sessionId: string, side: "A" | "B", messages: ChatMessage[], { signal, onDelta }: StreamOptions) {
  const res = await authedFetch(`${BATTLE_URL}/v1/battle/${sessionId}/turn`, {
    method: "POST",
    body: JSON.stringify({ side, messages }),
    signal,
  });
  await readSSE(res, (data) => {
    const parsed = JSON.parse(data);
    if (parsed.error) throw new ApiError(502, parsed.error);
    if (parsed.content) onDelta(parsed.content);
  });
}
