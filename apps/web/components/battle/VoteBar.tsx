"use client";

import Link from "next/link";
import type { BattleReveal, VoteOption } from "@parallax/shared";
import { familyColor, modelHref } from "@/lib/models";

const OPTIONS: { id: VoteOption; label: string }[] = [
  { id: "A", label: "👈 A is better" },
  { id: "B", label: "B is better 👉" },
  { id: "TIE", label: "🤝 Tie" },
  { id: "BOTH_BAD", label: "👎 Both are bad" },
];

export function VoteBar({ canVote, voting, error, onVote }: { canVote: boolean; voting: boolean; error: string | null; onVote: (v: VoteOption) => void }) {
  return (
    <div className="flex flex-col items-center gap-2 border-t border-[#31312f] px-4 py-3">
      <div className="flex flex-wrap justify-center gap-2">
        {OPTIONS.map((o) => (
          <button
            key={o.id}
            disabled={!canVote || voting}
            onClick={() => onVote(o.id)}
            className="rounded-lg border border-[#4a4a47] bg-[#30302e] px-4 py-1.5 text-[13.5px] text-[#f0f0f5] transition-colors hover:border-accent hover:bg-[#1a3a42] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#4a4a47] disabled:hover:bg-[#30302e]"
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-[12px] text-[#a1a19d]">
        {error ?? (canVote ? "Vote to reveal which models you were talking to." : "Both models need to answer before you can vote.")}
      </p>
    </div>
  );
}

export function RevealBanner({ reveal, onNewBattle }: { reveal: BattleReveal; onNewBattle: () => void }) {
  const verdict =
    reveal.winner === "A" ? "You preferred Model A" : reveal.winner === "B" ? "You preferred Model B" : reveal.winner === "TIE" ? "You called it a tie" : "You rated both as bad";
  const Name = ({ m }: { m: BattleReveal["modelA"] }) => (
    <Link href={modelHref(m.name)} className="inline-flex items-center gap-1.5 font-medium text-[#f0f0f5] hover:text-accent">
      <span className="h-2 w-2 rounded-full" style={{ background: familyColor(m.family) }} />
      {m.name}
    </Link>
  );
  return (
    <div className="flex flex-col items-center gap-2 border-t border-[#31312f] px-4 py-3 text-[13.5px] text-[#c7c7c2]">
      <p>
        {verdict}. <span className="text-[#a1a19d]">A was</span> <Name m={reveal.modelA} /> <span className="text-[#a1a19d]">and B was</span> <Name m={reveal.modelB} />.
      </p>
      <p className="text-[12px] text-[#a1a19d]">Your vote counts toward the leaderboard at its next refresh (every 5 minutes).</p>
      <button onClick={onNewBattle} className="rounded-lg bg-white px-4 py-1.5 text-[13px] font-medium text-[#1c1c1a] hover:bg-gray-100">
        New battle
      </button>
    </div>
  );
}
