"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  MessageSquarePlus,
  ListOrdered,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  MessageCircle,
  MessageSquare,
  Swords,
  KeyRound,
  Trash2,
  LogOut,
} from "lucide-react";
import { SplitFlapText } from "@/components/ui/split-flap-text";
import { useAuth } from "@/hooks/useAuth";
import { useConversations, type ChatMode, type Conversation } from "@/lib/conversations";

const MODE_ICON: Record<ChatMode, React.ReactNode> = {
  battle: <Swords className="h-[14px] w-[14px]" />,
  compare: <MessageSquare className="h-[14px] w-[14px]" />,
  direct: <MessageCircle className="h-[14px] w-[14px]" />,
};

function groupLabel(ts: number): string {
  const days = (Date.now() - ts) / 86_400_000;
  if (days < 1) return "Today";
  if (days < 7) return "Previous 7 days";
  if (days < 30) return "Previous 30 days";
  return "Older";
}

export function Sidebar() {
  const [isExpanded, setIsExpanded] = useState(true);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const { user, isSignedIn, logout } = useAuth();
  const all = useConversations((s) => s.conversations);
  const remove = useConversations((s) => s.remove);
  const pathname = usePathname();
  const activeId = useSearchParams().get("c");
  // Conversations live in localStorage: render them only after hydration.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (hydrated ? all : []).filter(
      (c) => !q || c.title.toLowerCase().includes(q) || c.columns.some((col) => col.messages.some((m) => m.content.toLowerCase().includes(q))),
    );
    const out = new Map<string, Conversation[]>();
    for (const c of list) out.set(groupLabel(c.updatedAt), [...(out.get(groupLabel(c.updatedAt)) ?? []), c]);
    return Array.from(out.entries());
  }, [all, query, hydrated]);

  return (
    <aside
      className={`flex h-full shrink-0 flex-col overflow-hidden overscroll-none border-r border-[#31312f] bg-[#1c1c1a] transition-[width] duration-300 ease-in-out ${
        isExpanded ? "w-[260px]" : "w-[64px]"
      }`}
    >
      <div
        className={`flex h-12 shrink-0 items-center border-b border-[#31312f] transition-all duration-300 ${
          isExpanded ? "justify-between px-4" : "justify-center px-2"
        }`}
      >
        {isExpanded ? (
          <>
            <button className="flex items-center gap-1.5 overflow-hidden whitespace-nowrap text-white transition-opacity hover:opacity-90">
              <SplitFlapText
                text="PARALLAX"
                speed={80}
                fontSize="1.35rem"
                className="shrink-0"
              />
            </button>

            <button
              onClick={() => setIsExpanded(false)}
              className="shrink-0 rounded-md p-1.5 text-[#a1a19d] transition-colors hover:bg-[#2c2c2a] hover:text-white"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-5 w-5" />
            </button>
          </>
        ) : (
          <button
            onClick={() => setIsExpanded(true)}
            className="rounded-md p-2 text-[#a1a19d] transition-colors hover:bg-[#2c2c2c] hover:text-white"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="h-5 w-5" strokeWidth={1.5} />
          </button>
        )}
      </div>

      <nav
        className={`flex shrink-0 flex-col transition-all duration-300 ${
          isExpanded ? "gap-1 px-3 py-2" : "items-center gap-4 px-0 py-2"
        }`}
      >
        {!isExpanded && (
          <Link href="/chat" title="New Chat" className="rounded-md p-2 text-[#a1a19d] transition-colors hover:bg-[#2c2c2c] hover:text-white">
            <MessageSquarePlus className="h-5 w-5" strokeWidth={1.5} />
          </Link>
        )}

        {isExpanded && (
          <NavItem
            isExpanded={isExpanded}
            icon={<MessageSquarePlus className="h-[18px] w-[18px]" strokeWidth={1.5} />}
            label="New Chat"
            href="/chat"
          />
        )}

        <NavItem
          isExpanded={isExpanded}
          icon={
            <ListOrdered
              className={isExpanded ? "h-[18px] w-[18px]" : "h-5 w-5"}
              strokeWidth={1.5}
            />
          }
          label="Leaderboard"
          href="/leaderboard"
        />
        <button
          onClick={() => {
            setIsExpanded(true);
            setSearching((s) => !s);
          }}
          className={
            isExpanded
              ? "flex shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap rounded-lg px-3 py-2 text-left text-[15px] text-[#e0e0e0] transition-colors hover:bg-[#2c2c2a] hover:text-white"
              : "flex items-center justify-center rounded-lg p-2 text-[#a1a19d] transition-colors hover:bg-[#2c2c2c] hover:text-white"
          }
          title="Search chats"
        >
          {isExpanded ? (
            <>
              <div className="flex w-5 shrink-0 items-center justify-center text-[#a1a19d]">
                <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </div>
              <span className="truncate">Search</span>
            </>
          ) : (
            <Search className="h-5 w-5" strokeWidth={1.5} />
          )}
        </button>
        {isExpanded && searching && (
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && (setQuery(""), setSearching(false))}
            placeholder="Search chats…"
            aria-label="Search chats"
            className="mx-1 mt-1 rounded-md border border-[#3a3a38] bg-[#262624] px-3 py-1.5 text-[13.5px] text-[#f0f0f5] outline-none placeholder:text-[#6b6b66] focus:border-accent"
          />
        )}
        <NavItem
          isExpanded={isExpanded}
          icon={<KeyRound className={isExpanded ? "h-[18px] w-[18px]" : "h-5 w-5"} strokeWidth={1.5} />}
          label="Developer console"
          href="/console/keys"
        />
      </nav>

      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden transition-opacity duration-200 ${
          isExpanded ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="custom-scrollbar mt-4 flex flex-1 flex-col gap-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-4">
          {groups.length === 0 && (
            <p className="px-3 text-[13px] text-[#6b6b66]">{query ? "No chats match." : "Your chats will appear here."}</p>
          )}
          {groups.map(([label, items]) => (
            <div key={label} className="flex flex-col gap-0.5 pb-3">
              <div className="px-3 pb-1.5 text-[12px] font-medium text-[#a1a19d]">{label}</div>
              {items.map((c) => (
                <HistoryItem
                  key={c.id}
                  href={`/chat/${c.mode}?c=${c.id}`}
                  active={activeId === c.id && pathname.startsWith("/chat")}
                  icon={MODE_ICON[c.mode]}
                  title={c.title}
                  onDelete={() => remove(c.id)}
                />
              ))}
            </div>
          ))}
        </div>

        <div className="mt-auto shrink-0 border-t border-[#31312f] bg-[#1c1c1a]">
          {isSignedIn ? (
            <div className="flex w-full items-center gap-3 overflow-hidden p-4">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 via-purple-500 to-orange-400 text-[12px] font-semibold text-white">
                {user?.displayName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium tracking-tight text-[#e0e0e0]">{user?.displayName}</div>
                <div className="truncate text-[12px] text-[#a1a19d]">{user?.email}</div>
              </div>
              <button onClick={logout} className="rounded-md p-1.5 text-[#a1a19d] hover:bg-[#2c2c2a] hover:text-white" aria-label="Sign out" title="Sign out">
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link href="/login" className="flex w-full items-center gap-3 overflow-hidden p-4 text-left transition-colors hover:bg-[#2c2c2a]">
              <div className="h-7 w-7 shrink-0 rounded-full border border-dashed border-[#4a4a47]" />
              <span className="min-w-0 truncate text-[14px] text-[#e0e0e0]">
                Sign in <span className="text-[#a1a19d]">· chatting as guest</span>
              </span>
            </Link>
          )}
          <div className="flex items-center gap-3 overflow-hidden whitespace-nowrap border-t border-[#31312f] px-5 py-3 text-[12px] text-[#a1a19d]">
            <Link href="#" className="transition-colors hover:text-white">
              Terms of Use
            </Link>
            <Link href="#" className="transition-colors hover:text-white">
              Privacy Policy
            </Link>
            <Link href="#" className="transition-colors hover:text-white">
              Cookies
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}

function NavItem({
  icon,
  label,
  href,
  isExpanded,
}: {
  icon: React.ReactNode;
  label: string;
  href: string;
  isExpanded: boolean;
}) {
  if (!isExpanded) {
    return (
      <Link
        href={href}
        className="flex items-center justify-center rounded-lg p-2 text-[#a1a19d] transition-colors hover:bg-[#2c2c2c] hover:text-white"
        title={label}
      >
        {icon}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="flex shrink-0 items-center gap-3 overflow-hidden whitespace-nowrap rounded-lg px-3 py-2 text-[15px] text-[#e0e0e0] transition-colors hover:bg-[#2c2c2a] hover:text-white"
    >
      <div className="flex w-5 shrink-0 items-center justify-center text-[#a1a19d]">{icon}</div>
      <span className="truncate">{label}</span>
    </Link>
  );
}

function HistoryItem({ icon, title, href, active, onDelete }: { icon: React.ReactNode; title: string; href: string; active: boolean; onDelete: () => void }) {
  return (
    <div className={`group flex shrink-0 items-center rounded-lg transition-colors hover:bg-[#2c2c2a] ${active ? "bg-[#2c2c2a]" : ""}`}>
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 overflow-hidden whitespace-nowrap px-3 py-2 text-[14px] tracking-tight text-[#e0e0e0] group-hover:text-white">
        <div className="flex w-[18px] shrink-0 items-center justify-center text-[#a1a19d] group-hover:text-white">{icon}</div>
        <span className="truncate">{title}</span>
      </Link>
      <button
        onClick={onDelete}
        className="mr-1 rounded p-1 text-[#6b6b66] opacity-0 transition-opacity hover:text-[#fca5a5] focus:opacity-100 group-hover:opacity-100"
        aria-label={`Delete chat ${title}`}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
