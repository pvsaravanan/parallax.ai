"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Download, MessageCircle, MessageSquare, Plus, Settings2, Swords } from "lucide-react";
import { PROMPT_CATEGORIES, type PromptCategory } from "@parallax/shared";
import { ClaudeChatInput } from "@/components/ui/claude-style-chat-input";
import { RevealBanner, VoteBar } from "@/components/battle";
import { useAuth } from "@/hooks/useAuth";
import { useChat } from "@/hooks/useChat";
import type { ChatMode, Conversation } from "@/lib/conversations";
import { MessageColumn } from "./MessageColumn";
import { ModelPicker } from "./ModelPicker";

export type { ChatMode };

const MODE_ROUTES: Record<ChatMode, string> = {
  battle: "/chat/battle",
  compare: "/chat/compare",
  direct: "/chat/direct",
};

const MODES: { id: ChatMode; label: string; desc: string; icon: React.ReactNode }[] = [
  { id: "battle", label: "Battle Mode", desc: "Battle 2 anonymous models", icon: <Swords className="h-[18px] w-[18px]" /> },
  { id: "compare", label: "Side by Side", desc: "Compare 2 models of your choice", icon: <MessageSquare className="h-[18px] w-[18px]" /> },
  { id: "direct", label: "Direct", desc: "Chat with 1 model at a time", icon: <MessageCircle className="h-[18px] w-[18px]" /> },
];

const TAGLINES: Record<ChatMode, string> = {
  battle: "Two anonymous models answer. You vote, then see who they were.",
  compare: "Send one prompt to two models and compare them side by side.",
  direct: "Chat with any open model in the catalog.",
};

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => ref.current && !ref.current.contains(e.target as Node) && close();
    const onKeyDown = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);
  return ref;
}

function exportMarkdown(conv: Conversation) {
  const lines = [`# ${conv.title}`, "", `_${conv.mode} chat exported from parallax.ai on ${new Date().toISOString()}_`, ""];
  if (conv.systemPrompt) lines.push("**System prompt:**", "", conv.systemPrompt, "");
  conv.columns.forEach((col, i) => {
    if (conv.columns.length > 1) lines.push(`## ${col.model ?? `Model ${i === 0 ? "A" : "B"}`}`, "");
    else if (col.model) lines.push(`_Model: ${col.model}_`, "");
    for (const m of col.messages) lines.push(`### ${m.role === "user" ? "User" : "Assistant"}`, "", m.content, "");
  });
  const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${conv.title.replace(/[^\w-]+/g, "-").slice(0, 40) || "chat"}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function ChatView({ mode = "battle" }: { mode?: ChatMode }) {
  const router = useRouter();
  const pathname = usePathname();
  const conversationId = useSearchParams().get("c");
  const { user, isSignedIn } = useAuth();
  const chat = useChat(mode, conversationId);
  const { conv } = chat;

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [showSystem, setShowSystem] = useState(false);
  const [category, setCategory] = useState<PromptCategory | "">("");
  const [sendError, setSendError] = useState<string | null>(null);
  const dropdownRef = useDismiss(isDropdownOpen, () => setIsDropdownOpen(false));
  const systemRef = useDismiss(showSystem, () => setShowSystem(false));

  // "Chat with this model" links pass ?model= to preselect it in a new Direct chat.
  const presetModel = useSearchParams().get("model");
  useEffect(() => {
    if (presetModel && mode === "direct" && !chat.started) chat.setModel(0, presetModel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetModel, mode]);

  // Put the conversation id in the URL once it has messages, so reloads and history links work.
  useEffect(() => {
    if (chat.started && conversationId !== conv.id) router.replace(`${pathname}?c=${conv.id}`, { scroll: false });
  }, [chat.started, conv.id, conversationId, pathname, router]);

  const selectMode = (next: ChatMode) => {
    setIsDropdownOpen(false);
    if (next !== mode || conversationId) router.push(MODE_ROUTES[next]);
  };

  const newChat = () => {
    chat.reset();
    setSendError(null);
    router.push(MODE_ROUTES[mode]);
  };

  const handleSend = async (text: string) => {
    setSendError(null);
    try {
      await chat.send(text, { category: category || null });
    } catch (err) {
      setSendError((err as Error).message);
    }
  };

  const current = MODES.find((m) => m.id === mode)!;
  const battleOver = mode === "battle" && chat.voted;

  const categoryPicker =
    mode === "battle" && !chat.started ? (
      <select
        value={category}
        onChange={(e) => setCategory(e.target.value as PromptCategory | "")}
        aria-label="Battle category"
        className="h-8 rounded-lg border-0 bg-transparent px-2 text-[13px] text-text-400 outline-none hover:bg-bg-200 hover:text-text-200 focus:ring-1 focus:ring-accent"
      >
        <option value="">Any category</option>
        {PROMPT_CATEGORIES.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
    ) : null;

  const input = (
    <ClaudeChatInput
      onSendMessage={handleSend}
      onStop={chat.stop}
      isStreaming={chat.isStreaming}
      disabled={battleOver}
      toolbar={categoryPicker}
      placeholder={chat.started ? "Send a follow-up…" : mode === "battle" ? "Ask anything. Two anonymous models will answer." : "How can I help you today?"}
    />
  );

  const pickers = mode !== "battle" && (
    <div className="flex items-center justify-center gap-2 text-[13px] text-[#a1a19d]">
      {conv.columns.map((col, i) => (
        <div key={i} className="flex items-center gap-2">
          {i > 0 && <span>vs</span>}
          <ModelPicker value={col.model ?? ""} onChange={(id) => chat.setModel(i, id)} />
        </div>
      ))}
    </div>
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden overscroll-none bg-[#262624] font-sans text-gray-100">
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#31312f] px-4 md:px-6">
        <div className="flex min-w-0 items-center gap-1">
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[15px] font-medium text-gray-200/90 transition-colors hover:text-gray-100"
              aria-haspopup="menu"
              aria-expanded={isDropdownOpen}
            >
              {current.icon}
              <span>{current.label}</span>
              <ChevronDown className={`mt-0.5 h-4 w-4 text-gray-300/80 transition-transform ${isDropdownOpen ? "rotate-180" : ""}`} />
            </button>
            {isDropdownOpen && (
              <div role="menu" className="absolute left-0 top-full z-20 mt-1.5 w-[270px] overflow-hidden rounded-lg border border-[#4a4a47] bg-[#3a3a38] shadow-2xl">
                <div className="divide-y divide-[#4a4a47]">
                  {MODES.map((m) => (
                    <ModeOption key={m.id} active={mode === m.id} icon={m.icon} label={m.label} desc={m.desc} onClick={() => selectMode(m.id)} />
                  ))}
                </div>
              </div>
            )}
          </div>
          {chat.started && mode === "direct" && (
            <div className="ml-2 min-w-0 border-l border-[#31312f] pl-3">
              <ModelPicker value={conv.columns[0].model ?? ""} onChange={(id) => chat.setModel(0, id)} disabled={chat.isStreaming} />
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {mode === "direct" && (
            <div className="relative" ref={systemRef}>
              <button
                onClick={() => setShowSystem((s) => !s)}
                className={`rounded-md p-1.5 transition-colors hover:bg-[#31312f] ${conv.systemPrompt ? "text-accent" : "text-[#a1a19d]"}`}
                aria-label="System prompt"
                title="System prompt"
              >
                <Settings2 className="h-[18px] w-[18px]" />
              </button>
              {showSystem && (
                <div className="absolute right-0 top-full z-20 mt-1.5 w-[340px] rounded-lg border border-[#4a4a47] bg-[#3a3a38] p-3 shadow-2xl">
                  <label htmlFor="system-prompt" className="text-[12px] font-medium text-[#c7c7c2]">
                    System prompt
                  </label>
                  <textarea
                    id="system-prompt"
                    value={conv.systemPrompt}
                    onChange={(e) => chat.setSystemPrompt(e.target.value)}
                    placeholder="You are a helpful assistant."
                    rows={5}
                    className="mt-1.5 w-full resize-y rounded-md border border-[#4a4a47] bg-[#262624] p-2 text-[13px] text-[#f0f0f5] outline-none focus:border-accent"
                  />
                  <p className="mt-1 text-[11px] text-[#a1a19d]">Sent before every message in this chat.</p>
                </div>
              )}
            </div>
          )}
          {chat.started && (
            <>
              <button onClick={() => exportMarkdown(conv)} className="rounded-md p-1.5 text-[#a1a19d] transition-colors hover:bg-[#31312f] hover:text-white" aria-label="Export conversation" title="Export as Markdown">
                <Download className="h-[18px] w-[18px]" />
              </button>
              <button onClick={newChat} className="rounded-md p-1.5 text-[#a1a19d] transition-colors hover:bg-[#31312f] hover:text-white" aria-label="New chat" title="New chat">
                <Plus className="h-[18px] w-[18px]" />
              </button>
            </>
          )}
          {isSignedIn ? (
            <Link href="/console/keys" className="ml-1 rounded px-3 py-1.5 text-[13px] text-[#c7c7c2] hover:bg-[#31312f] hover:text-white">
              {user?.displayName}
            </Link>
          ) : (
            <Link href="/login" className="ml-1 rounded bg-white px-4 py-1.5 text-[13px] font-medium text-gray-900 transition-colors hover:bg-gray-100">
              Login
            </Link>
          )}
        </div>
      </header>

      {!chat.started ? (
        <main className="relative mb-[12vh] flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden overscroll-none p-4">
          <div className="flex w-full max-w-[760px] flex-col items-center">
            <div className="mb-8 flex flex-col items-center gap-4 text-center">
              <div className="mb-2 font-serif text-3xl italic tracking-tight text-white">parallax.ai</div>
              <h1 className="font-serif text-[40px] leading-tight tracking-tight text-[#e0e0e0] md:text-[52px]">
                Experience the <span className="inline-block bg-accent px-3 py-1 italic leading-none text-[#1c1c1a] shadow-sm">frontier</span>
              </h1>
              <p className="text-[15px] text-[#a1a19d]">{TAGLINES[mode]}</p>
            </div>
            {pickers && <div className="mb-3">{pickers}</div>}
            {input}
            {sendError && <p role="alert" className="mt-3 text-[13px] text-[#fca5a5]">{sendError}</p>}
          </div>
        </main>
      ) : (
        <>
          <div className={`flex min-h-0 flex-1 ${conv.columns.length > 1 ? "divide-x divide-[#31312f]" : ""}`}>
            {conv.columns.map((col, i) => (
              <MessageColumn
                key={`${conv.id}-${i}`}
                column={col}
                streaming={!!chat.streaming[i]}
                header={
                  mode === "direct" ? undefined : mode === "battle" ? (
                    <span className="text-[13.5px] font-medium text-[#e0e0e0]">
                      Model {i === 0 ? "A" : "B"}
                      {col.model && <span className="ml-2 font-normal text-[#a1a19d]">· {col.model}</span>}
                    </span>
                  ) : (
                    <ModelPicker value={col.model ?? ""} onChange={(id) => chat.setModel(i, id)} disabled={chat.isStreaming} />
                  )
                }
              />
            ))}
          </div>
          {mode === "battle" &&
            (conv.battle?.reveal ? (
              <RevealBanner reveal={conv.battle.reveal} onNewBattle={newChat} />
            ) : (
              <VoteBar canVote={chat.canVote} voting={chat.voting} error={chat.voteError} onVote={chat.vote} />
            ))}
          {!battleOver && (
            <div className="shrink-0 px-4 pb-3 pt-2">
              {input}
              {sendError && <p role="alert" className="mt-2 text-center text-[13px] text-[#fca5a5]">{sendError}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ModeOption({ active, icon, label, desc, onClick }: { active: boolean; icon: React.ReactNode; label: string; desc: string; onClick: () => void }) {
  return (
    <button role="menuitem" onClick={onClick} className={`flex w-full items-start gap-3 px-3 py-2.5 text-left transition-colors ${active ? "bg-[#2f2f2d]" : "hover:bg-[#2f2f2d]"}`}>
      <div className={`mt-0.5 ${active ? "text-gray-100" : "text-gray-200/70"}`}>{icon}</div>
      <div className="flex flex-col">
        <span className={`text-[14px] font-medium leading-tight ${active ? "text-gray-100" : "text-gray-100/90"}`}>{label}</span>
        <span className="mt-0.5 text-[12px] leading-tight text-gray-300/70">{desc}</span>
      </div>
    </button>
  );
}
