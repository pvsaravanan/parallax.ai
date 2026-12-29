"use client";

import { memo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Renders model output. Raw HTML in the text is not rendered (react-markdown escapes it). */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  // Reasoning models wrap their chain of thought in <think>; show it as a quoted aside.
  const shown = text.replace(/<think>([\s\S]*?)(<\/think>|$)/g, (_m, inner: string) =>
    inner.trim() ? `> ${inner.trim().replace(/\n/g, "\n> ")}\n\n` : "",
  );
  return (
    <div className="prose prose-invert max-w-none prose-p:leading-relaxed prose-pre:bg-[#1c1c1a] prose-pre:border prose-pre:border-[#3a3a38] prose-code:before:content-none prose-code:after:content-none prose-blockquote:text-[#a1a19d] prose-blockquote:border-[#4a4a47] prose-blockquote:font-normal prose-blockquote:not-italic prose-a:text-accent text-[15px]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> }}
      >
        {shown}
      </ReactMarkdown>
    </div>
  );
});
