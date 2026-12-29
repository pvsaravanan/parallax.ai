"use client";

import useSWR from "swr";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { UsageSummary } from "@parallax/shared";
import { gateway } from "@/lib/api";

export function UsagePanel() {
  const { data, error } = useSWR("/v1/usage", (p: string) => gateway.get<UsageSummary>(p), { refreshInterval: 30_000 });
  if (error) return <p className="text-[14px] text-[#fca5a5]">{(error as Error).message}</p>;
  if (!data) return <p className="text-[14px] text-[#a1a19d]">Loading…</p>;

  const share = data.tokenLimit ? Math.min(1, data.tokensUsed / data.tokenLimit) : 0;
  const month = new Date(data.periodStart).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-[#31312f] bg-[#1f1f1d] px-4 py-3 md:col-span-2">
          <div className="flex items-baseline justify-between text-[12px] text-[#a1a19d]">
            <span>Tokens in {month}</span>
            <span className="capitalize">{data.tier} tier</span>
          </div>
          <div className="mt-1 text-[22px] font-medium tabular-nums text-[#f0f0f5]">
            {data.tokensUsed.toLocaleString()}
            <span className="text-[14px] font-normal text-[#a1a19d]"> / {data.tokenLimit ? data.tokenLimit.toLocaleString() : "unlimited"}</span>
          </div>
          {data.tokenLimit && (
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#31312f]" role="progressbar" aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className={`h-full rounded-full ${share > 0.9 ? "bg-[#f87171]" : "bg-accent"}`} style={{ width: `${share * 100}%` }} />
            </div>
          )}
        </div>
        <div className="rounded-xl border border-[#31312f] bg-[#1f1f1d] px-4 py-3">
          <div className="text-[12px] text-[#a1a19d]">Requests this month</div>
          <div className="mt-1 text-[22px] font-medium tabular-nums text-[#f0f0f5]">{data.requests.toLocaleString()}</div>
        </div>
      </div>

      <section className="rounded-xl border border-[#31312f] p-4">
        <h2 className="text-[14px] font-medium text-[#e0e0e0]">Daily tokens</h2>
        {data.daily.length ? (
          <div className="mt-3 h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.daily} margin={{ top: 8, right: 8, bottom: 0, left: -4 }}>
                <XAxis dataKey="date" stroke="#6b6b66" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(d: string) => d.slice(5)} />
                <YAxis stroke="#6b6b66" fontSize={11} tickLine={false} axisLine={false} width={52} />
                <Tooltip cursor={{ fill: "#31312f" }} contentStyle={{ background: "#3a3a38", border: "1px solid #4a4a47", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="promptTokens" name="Prompt" stackId="t" fill="#1A3A42" />
                <Bar dataKey="completionTokens" name="Completion" stackId="t" fill="#6EE7FF" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="mt-3 text-[13.5px] text-[#a1a19d]">No API requests this month. Create a key and make a request to see usage here.</p>
        )}
      </section>

      {data.byModel.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#31312f]">
          <table className="w-full text-left text-[14px]">
            <thead className="bg-[#1c1c1a] text-[12px] uppercase tracking-wider text-[#a1a19d]">
              <tr>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 text-right font-medium">Requests</th>
                <th className="px-4 py-3 text-right font-medium">Prompt</th>
                <th className="px-4 py-3 text-right font-medium">Completion</th>
                <th className="px-4 py-3 text-right font-medium">Avg latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#31312f] tabular-nums">
              {data.byModel.map((m) => (
                <tr key={m.modelId}>
                  <td className="px-4 py-3 text-[#f0f0f5]">{m.modelId}</td>
                  <td className="px-4 py-3 text-right text-[#c7c7c2]">{m.requests.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-[#c7c7c2]">{m.promptTokens.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-[#c7c7c2]">{m.completionTokens.toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-[#a1a19d]">{m.avgLatencyMs.toLocaleString()} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
