"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { BattleReveal, ChatMessage, PromptCategory } from "@parallax/shared";

export type ChatMode = "battle" | "compare" | "direct";

export interface Column {
  /** Catalog model id; null for an anonymous battle side until the vote. */
  model: string | null;
  messages: ChatMessage[];
  /** Error from the last turn, shown under the column. */
  error?: string | null;
}

export interface Conversation {
  id: string;
  mode: ChatMode;
  title: string;
  createdAt: number;
  updatedAt: number;
  systemPrompt: string;
  columns: Column[];
  battle?: { sessionId: string; category: PromptCategory | null; reveal: BattleReveal | null };
}

interface ConversationState {
  conversations: Conversation[];
  upsert: (c: Conversation) => void;
  remove: (id: string) => void;
}

const MAX_SAVED = 100;

/** Chat history is kept in this browser only (localStorage). */
export const useConversations = create<ConversationState>()(
  persist(
    (set) => ({
      conversations: [],
      upsert: (c) =>
        set((s) => {
          const rest = s.conversations.filter((x) => x.id !== c.id);
          return { conversations: [c, ...rest].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_SAVED) };
        }),
      remove: (id) => set((s) => ({ conversations: s.conversations.filter((x) => x.id !== id) })),
    }),
    { name: "parallax-conversations" },
  ),
);

export function titleFrom(text: string): string {
  const line = text.trim().split("\n")[0];
  return line.length > 48 ? `${line.slice(0, 45)}…` : line || "New chat";
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}
