"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BattleStartResponse, BattleReveal, ChatMessage, PromptCategory, VoteOption } from "@parallax/shared";
import { battle, streamBattleTurn, streamChat } from "@/lib/api";
import { newId, titleFrom, useConversations, type ChatMode, type Column, type Conversation } from "@/lib/conversations";

const DEFAULT_MODELS = ["meta/llama-3.3-70b-instruct", "qwen/qwen2.5-72b-instruct"];

function draft(mode: ChatMode, models: string[]): Conversation {
  const count = mode === "direct" ? 1 : 2;
  return {
    id: newId(),
    mode,
    title: "New chat",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    systemPrompt: "",
    columns: Array.from({ length: count }, (_, i) => ({ model: mode === "battle" ? null : models[i] ?? DEFAULT_MODELS[i], messages: [] })),
  };
}

/** Drives one conversation in any mode: streaming each column in parallel, saving history, and battle voting. */
export function useChat(mode: ChatMode, conversationId: string | null) {
  const saved = useConversations((s) => (conversationId ? s.conversations.find((c) => c.id === conversationId) : undefined));
  const upsert = useConversations((s) => s.upsert);
  const [conv, setConv] = useState<Conversation>(() => saved ?? draft(mode, DEFAULT_MODELS));
  const [streaming, setStreaming] = useState<boolean[]>([]);
  const [voting, setVoting] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const controllers = useRef<AbortController[]>([]);
  const convRef = useRef(conv);
  convRef.current = conv;

  // Switch conversation when the URL or mode changes.
  useEffect(() => {
    // The URL just caught up with the conversation already on screen (first message sent).
    if (conversationId && conversationId === convRef.current.id) return;
    controllers.current.forEach((c) => c.abort());
    const next = saved && saved.mode === mode ? saved : draft(mode, convRef.current.columns.map((c) => c.model ?? "").filter(Boolean));
    setConv(next);
    setStreaming([]);
    setVoteError(null);
    // saved?.id: history rehydrates from localStorage after the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, mode, saved?.id]);

  useEffect(() => () => controllers.current.forEach((c) => c.abort()), []);

  const update = useCallback((fn: (c: Conversation) => Conversation) => {
    setConv((prev) => {
      const next = fn(prev);
      convRef.current = next;
      return next;
    });
  }, []);

  const persist = useCallback(() => {
    const c = convRef.current;
    if (c.columns.some((col) => col.messages.length > 0)) upsert({ ...c, updatedAt: Date.now() });
  }, [upsert]);

  const setColumn = (i: number, fn: (col: Column) => Column) =>
    update((c) => ({ ...c, columns: c.columns.map((col, j) => (j === i ? fn(col) : col)) }));

  const isStreaming = streaming.some(Boolean);
  const started = conv.columns.some((c) => c.messages.length > 0);
  const voted = !!conv.battle?.reveal;

  const send = useCallback(
    async (text: string, opts: { category?: PromptCategory | null } = {}) => {
      if (!text.trim() || isStreaming) return;
      let current = convRef.current;
      if (current.mode === "battle" && current.battle?.reveal) return;

      if (current.mode === "battle" && !current.battle) {
        const session = await battle.post<BattleStartResponse>("/v1/battle/start", { category: opts.category ?? null });
        update((c) => ({ ...c, battle: { sessionId: session.sessionId, category: session.category, reveal: null } }));
        current = convRef.current;
      }
      if (!started) update((c) => ({ ...c, title: titleFrom(text) }));

      const userMsg: ChatMessage = { role: "user", content: text };
      const histories = current.columns.map((col) => [...col.messages, userMsg]);
      update((c) => ({
        ...c,
        columns: c.columns.map((col, i) => ({ ...col, error: null, messages: [...histories[i], { role: "assistant", content: "" }] })),
      }));
      setStreaming(current.columns.map(() => true));
      persist();
      controllers.current = current.columns.map(() => new AbortController());

      await Promise.all(
        current.columns.map(async (col, i) => {
          const system: ChatMessage[] = current.systemPrompt.trim() ? [{ role: "system", content: current.systemPrompt.trim() }] : [];
          const onDelta = (delta: string) =>
            setColumn(i, (cc) => {
              const msgs = cc.messages.slice();
              const last = msgs[msgs.length - 1];
              msgs[msgs.length - 1] = { ...last, content: last.content + delta };
              return { ...cc, messages: msgs };
            });
          try {
            const signal = controllers.current[i].signal;
            if (current.mode === "battle") {
              await streamBattleTurn(current.battle!.sessionId, i === 0 ? "A" : "B", [...system, ...histories[i]], { signal, onDelta });
            } else {
              await streamChat(col.model!, [...system, ...histories[i]], { signal, onDelta });
            }
          } catch (err) {
            if ((err as Error).name !== "AbortError") setColumn(i, (cc) => ({ ...cc, error: (err as Error).message }));
          } finally {
            // Drop an empty assistant turn so history stays valid for the next request.
            setColumn(i, (cc) => {
              const last = cc.messages[cc.messages.length - 1];
              return last?.role === "assistant" && !last.content ? { ...cc, messages: cc.messages.slice(0, -1) } : cc;
            });
            setStreaming((s) => s.map((v, j) => (j === i ? false : v)));
          }
        }),
      );
      persist();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isStreaming, started, persist, update],
  );

  const stop = useCallback(() => controllers.current.forEach((c) => c.abort()), []);

  const vote = useCallback(
    async (winner: VoteOption) => {
      const b = convRef.current.battle;
      if (!b || b.reveal) return;
      setVoting(true);
      setVoteError(null);
      try {
        const reveal = await battle.post<BattleReveal>(`/v1/battle/${b.sessionId}/vote`, { winner });
        update((c) => ({
          ...c,
          battle: { ...c.battle!, reveal },
          columns: c.columns.map((col, i) => ({ ...col, model: i === 0 ? reveal.modelA.name : reveal.modelB.name })),
        }));
        persist();
      } catch (err) {
        setVoteError((err as Error).message);
      } finally {
        setVoting(false);
      }
    },
    [persist, update],
  );

  const setModel = (i: number, model: string) => setColumn(i, (c) => ({ ...c, model }));
  const setSystemPrompt = (systemPrompt: string) => update((c) => ({ ...c, systemPrompt }));
  const reset = () => {
    stop();
    setConv(draft(mode, convRef.current.columns.map((c) => c.model ?? "").filter((m) => m && mode !== "battle")));
    setVoteError(null);
  };

  /** Both sides answered at least once and nothing is streaming. */
  const canVote =
    conv.mode === "battle" && !voted && !isStreaming && conv.columns.every((c) => c.messages.some((m) => m.role === "assistant" && m.content));

  return { conv, started, streaming, isStreaming, send, stop, vote, voting, voteError, voted, canVote, setModel, setSystemPrompt, reset };
}
