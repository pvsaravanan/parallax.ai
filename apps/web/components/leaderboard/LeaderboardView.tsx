"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { ArrowDownRight, ArrowUpRight, Download } from "lucide-react";
import { PROMPT_CATEGORIES, type LeaderboardResponse, type PromptCategory, type TimeWindow } from "@parallax/shared";
import { publicFetcher } from "@/lib/api";
import { BATTLE_URL } from "@/lib/config";
import { familyColor, modelHref, useModels } from "@/lib/models";

const WINDOWS: { id: TimeWindow; label: string }[] = [
  { id: "all", label: "All time" },
  { id: "30d", label: "30 days" },
  { id: "7d", label: "7 days" },
];

function Pill({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full px-3 py-1 text-[13px] transition-colors ${active ? "bg-[#f0f0f5] text-[#1c1c1a]" : "text-[#c7c7c2] hover:bg-[#31312f]"}`}
    >
      {children}
    </button>
  );
}

export function LeaderboardView() {
  const [category, setCategory] = useState<PromptCategory | "all">("all");
  const [window, setWindow] = useState<TimeWindow>("all");
  const { models } = useModels({ includeRetired: true });
  const names = new Map(models.map((m) => [m.id, m.display_name]));
  const retired = new Set(models.filter((m) => m.retired).map((m) => m.id));
  const { data, error, isLoading } = useSWR<LeaderboardResponse>(
    `${BATTLE_URL}/v1/leaderboard?category=${category}&window=${window}`,
    publicFetcher,
    { refreshInterval: 60_000, keepPreviousData: true },
  );
  const { data: dataset } = useSWR<{ url: string; rows: number; createdAt: string }>(`${BATTLE_URL}/v1/export/latest`, publicFetcher, {
    shouldRetryOnError: false,
  });

  return (
    <main className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[1000px] px-6 py-10">
        <h1 className="font-serif text-[36px] tracking-tight text-[#f0f0f5]">Leaderboard</h1>
        <p className="mt-2 max-w-[640px] text-[14.5px] leading-relaxed text-[#a1a19d]">
          Human-preference rankings from anonymous Battle Mode votes. Ratings are a Bradley–Terry fit on the Elo scale,
          tracked per model version and refreshed every 5 minutes. The ± column is a 95% confidence interval: overlapping
          intervals mean the order is not yet settled.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1">
            <Pill active={category === "all"} onClick={() => setCategory("all")}>
              Overall
            </Pill>
            {PROMPT_CATEGORIES.map((c) => (
              <Pill key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
                {c.label}
              </Pill>
            ))}
          </div>
          <div className="flex gap-1 rounded-full border border-[#31312f] p-0.5">
            {WINDOWS.map((w) => (
              <Pill key={w.id} active={window === w.id} onClick={() => setWindow(w.id)}>
                {w.label}
              </Pill>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#31312f]">
          <table className="w-full min-w-[720px] text-left text-[14px]">
            <thead className="bg-[#1c1c1a] text-[12px] uppercase tracking-wider text-[#a1a19d]">
              <tr>
                <th className="px-4 py-3 font-medium">Rank</th>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 text-right font-medium">ELO</th>
                <th className="whitespace-nowrap px-4 py-3 text-right font-medium">95% CI</th>
                <th className="px-4 py-3 text-right font-medium">Votes</th>
                <th className="px-4 py-3 text-right font-medium">W / L / T</th>
                <th className="px-4 py-3 text-right font-medium">7d</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#31312f]">
              {data?.entries.map((e) => (
                <tr key={e.modelId} className="transition-colors hover:bg-[#2c2c2a]">
                  <td className="px-4 py-3 tabular-nums text-[#a1a19d]">{e.rank}</td>
                  <td className="px-4 py-3">
                    <Link href={modelHref(e.modelName)} className="group flex items-center gap-2.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: familyColor(e.family) }} />
                      <span className="text-[#f0f0f5] group-hover:text-accent">{names.get(e.modelName) ?? e.modelName}</span>
                      <span className="hidden text-[12px] text-[#6b6b66] md:inline">{e.modelName}</span>
                      {retired.has(e.modelName) && <span className="rounded border border-[#4a4a47] px-1.5 text-[10.5px] uppercase tracking-wide text-[#a1a19d]">Retired</span>}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums text-[#f0f0f5]">{e.eloScore}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#a1a19d]">±{e.confidenceInterval}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-[#c7c7c2]">{e.voteCount.toLocaleString()}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-[#a1a19d]">
                    {e.wins} / {e.losses} / {e.ties}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {e.eloDelta7d === 0 ? (
                      <span className="text-[#6b6b66]">—</span>
                    ) : (
                      <span className={`inline-flex items-center gap-0.5 ${e.eloDelta7d > 0 ? "text-[#4ade80]" : "text-[#f87171]"}`}>
                        {e.eloDelta7d > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                        {Math.abs(e.eloDelta7d)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {isLoading && !data && <p className="px-4 py-8 text-center text-[14px] text-[#a1a19d]">Loading…</p>}
          {error && !data && <p className="px-4 py-8 text-center text-[14px] text-[#fca5a5]">Could not load the leaderboard. Is the battle engine running?</p>}
          {data && data.entries.length === 0 && (
            <p className="px-4 py-8 text-center text-[14px] text-[#a1a19d]">
              No votes in this view yet. <Link href="/chat/battle" className="text-accent hover:underline">Start a battle</Link> to add one.
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#6b6b66]">
          <span>
            {data && `${data.totalVotes.toLocaleString()} votes · updated ${new Date(data.updatedAt).toLocaleTimeString()}`}
          </span>
          {dataset && (
            <a href={`${BATTLE_URL}${dataset.url}`} className="inline-flex items-center gap-1.5 text-[#a1a19d] hover:text-accent">
              <Download className="h-3.5 w-3.5" />
              Public dataset ({dataset.rows.toLocaleString()} anonymized votes, {new Date(dataset.createdAt).toLocaleDateString()})
            </a>
          )}
        </div>
      </div>
    </main>
  );
}
