"use client";

import { useEffect, useRef } from "react";
import type { Column } from "@/lib/conversations";
import { Markdown } from "@/components/ui/Markdown";

/** One model's side of the conversation. Scrolls to the bottom while streaming unless the user scrolled up. */
export function MessageColumn({ column, streaming, header }: { column: Column; streaming: boolean; header?: React.ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const last = column.messages[column.messages.length - 1];

  useEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [last?.content, column.messages.length]);

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      {header && <div className="flex h-11 shrink-0 items-center border-b border-[#31312f] px-4">{header}</div>}
      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="custom-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-6"
      >
        <div className="mx-auto flex max-w-[760px] flex-col gap-6">
          {column.messages
            .filter((m) => m.role !== "system")
            .map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="self-end max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-[#3a3a38] px-4 py-2.5 text-[15px] text-[#f0f0f5]">
                  {m.content.length > 1500 ? `${m.content.slice(0, 1500)}…` : m.content}
                </div>
              ) : (
                <div key={i} className="min-w-0 text-[#e8e8e3]">
                  <Markdown text={m.content} />
                </div>
              ),
            )}
          {streaming && !last?.content && (
            <div className="flex gap-1 py-2" aria-label="Waiting for response">
              {[0, 1, 2].map((d) => (
                <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#a1a19d]" style={{ animationDelay: `${d * 150}ms` }} />
              ))}
            </div>
          )}
          {column.error && (
            <p role="alert" className="rounded-lg border border-[#7f1d1d] bg-[#2a1717] px-3 py-2 text-[13px] text-[#fca5a5]">
              {column.error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
