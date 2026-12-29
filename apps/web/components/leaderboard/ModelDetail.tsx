"use client";

import Link from "next/link";
import useSWR from "swr";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PROMPT_CATEGORIES, type ModelListEntry, type ModelMetricsResponse, type ModelStatsResponse } from "@parallax/shared";
import { publicFetcher } from "@/lib/api";
import { BATTLE_URL, GATEWAY_URL } from "@/lib/config";
import { familyColor } from "@/lib/models";

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl border border-[#31312f] bg-[#1f1f1d] px-4 py-3">
      <div className="text-[12px] text-[#a1a19d]">{label}</div>
      <div className="mt-1 text-[22px] font-medium tabular-nums text-[#f0f0f5]">{value}</div>
      {hint && <div className="mt-0.5 text-[11.5px] text-[#6b6b66]">{hint}</div>}
    </div>
  );
}

const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);

export function ModelDetail({ modelId }: { modelId: string }) {
  const { data: model, error } = useSWR<ModelListEntry>(`${GATEWAY_URL}/v1/models/${modelId}`, publicFetcher);
  const { data: stats } = useSWR<ModelStatsResponse>(`${BATTLE_URL}/v1/stats/${modelId}`, publicFetcher, { shouldRetryOnError: false });
  const { data: metrics } = useSWR<ModelMetricsResponse>(`${GATEWAY_URL}/v1/models/${modelId}/metrics`, publicFetcher, { refreshInterval: 60_000 });

  if (error) {
    return (
      <main className="flex flex-1 items-center justify-center text-center">
        <div>
          <p className="text-[15px] text-[#c7c7c2]">No model called “{modelId}”.</p>
          <Link href="/leaderboard" className="mt-2 inline-block text-[14px] text-accent hover:underline">Back to the leaderboard</Link>
        </div>
      </main>
    );
  }

  const color = familyColor(model?.family ?? "");
  const history = (stats?.history ?? []).map((h) => ({ t: new Date(h.recordedAt).getTime(), elo: h.eloScore }));

  return (
    <main className="custom-scrollbar min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[1000px] px-6 py-10">
        <Link href="/leaderboard" className="text-[13px] text-[#a1a19d] hover:text-white">← Leaderboard</Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[13px] text-[#a1a19d]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
              {model?.owned_by} · {modelId}
            </div>
            <h1 className="mt-2 font-serif text-[36px] tracking-tight text-[#f0f0f5]">{model?.display_name ?? modelId}</h1>
          </div>
          {model?.retired ? (
            <span className="rounded-lg border border-[#4a4a47] px-4 py-2 text-[13.5px] text-[#a1a19d]" title={model.retired}>
              Retired: no longer served
            </span>
          ) : (
            <Link href={`/chat/direct?model=${encodeURIComponent(modelId)}`} className="rounded-lg bg-white px-4 py-2 text-[13.5px] font-medium text-[#1c1c1a] hover:bg-gray-100">
              Chat with this model
            </Link>
          )}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="ELO" value={stats?.voteCount ? stats.eloScore : "—"} hint={stats?.voteCount ? `±${stats.confidenceInterval} (95% CI)` : "No votes yet"} />
          <Stat label="Rank" value={stats?.rank ? `#${stats.rank}` : "—"} hint="Overall, all time" />
          <Stat label="Battle votes" value={stats?.voteCount?.toLocaleString() ?? "—"} hint={`Win rate ${pct(stats?.winRate ?? null)} (excl. ties)`} />
          <Stat
            label="Speed"
            value={metrics?.avgTokensPerSecond != null ? `${metrics.avgTokensPerSecond} tok/s` : "—"}
            hint={metrics?.p50TtftMs != null ? `TTFT p50 ${metrics.p50TtftMs} ms · ${metrics.requests} req, 7d` : "No traffic in the last 7 days"}
          />
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-[1.4fr_1fr]">
          <section className="rounded-xl border border-[#31312f] p-4">
            <h2 className="text-[14px] font-medium text-[#e0e0e0]">ELO over time</h2>
            {history.length > 1 ? (
              <div className="mt-3 h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
                    <XAxis dataKey="t" type="number" domain={["dataMin", "dataMax"]} tickFormatter={(t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" })} stroke="#6b6b66" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis domain={[(min: number) => Math.floor(min - 10), (max: number) => Math.ceil(max + 10)]} allowDecimals={false} stroke="#6b6b66" fontSize={11} tickLine={false} axisLine={false} width={44} />
                    <Tooltip
                      contentStyle={{ background: "#3a3a38", border: "1px solid #4a4a47", borderRadius: 8, fontSize: 12 }}
                      labelFormatter={(t) => new Date(t as number).toLocaleString()}
                      formatter={(v) => [v, "ELO"]}
                    />
                    <Line type="monotone" dataKey="elo" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="mt-3 text-[13.5px] text-[#a1a19d]">History appears after a few leaderboard refreshes with new votes.</p>
            )}
          </section>

          <section className="rounded-xl border border-[#31312f] p-4">
            <h2 className="text-[14px] font-medium text-[#e0e0e0]">By category</h2>
            <table className="mt-2 w-full text-[13.5px]">
              <tbody className="divide-y divide-[#31312f]">
                {PROMPT_CATEGORIES.map((c) => {
                  const row = stats?.byCategory.find((b) => b.category === c.id);
                  return (
                    <tr key={c.id}>
                      <td className="py-2 text-[#c7c7c2]">{c.label}</td>
                      <td className="py-2 text-right tabular-nums text-[#f0f0f5]">{row?.voteCount ? row.eloScore : "—"}</td>
                      <td className="py-2 text-right tabular-nums text-[#a1a19d]">{row?.voteCount ?? 0} votes</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </div>

        {model && (
          <section className="mt-6 rounded-xl border border-[#31312f] p-4">
            <h2 className="text-[14px] font-medium text-[#e0e0e0]">Details</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 text-[13.5px] md:grid-cols-3">
              {[
                ["Parameters", model.parameters],
                ["Architecture", model.architecture === "moe" ? "Mixture of experts" : "Dense"],
                ["Context window", `${model.context_window.toLocaleString()} tokens`],
                ["Version", model.version],
                ["License", model.license],
                ["Serving", model.retired ? `Retired. ${model.retired}` : model.available ? "Live" : "Mock (no provider key configured)"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[12px] text-[#a1a19d]">{k}</dt>
                  <dd className="mt-0.5 text-[#f0f0f5]">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </main>
  );
}
