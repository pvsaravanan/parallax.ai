"use client";

import { useState } from "react";
import useSWR from "swr";
import { Check, Copy } from "lucide-react";
import type { ApiKeyInfo, CreatedApiKey } from "@parallax/shared";
import { gateway } from "@/lib/api";
import { GATEWAY_URL } from "@/lib/config";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => navigator.clipboard.writeText(text).then(() => (setCopied(true), setTimeout(() => setCopied(false), 1500)))}
      className="rounded-md p-1.5 text-[#a1a19d] hover:bg-[#3a3a38] hover:text-white"
      aria-label="Copy"
    >
      {copied ? <Check className="h-4 w-4 text-[#4ade80]" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

export function KeysPanel() {
  const { data, error, mutate } = useSWR("/v1/keys", (p: string) => gateway.get<{ data: ApiKeyInfo[] }>(p));
  const [name, setName] = useState("");
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const key = await gateway.post<CreatedApiKey>("/v1/keys", { name: name.trim() || "Untitled key" });
      setCreated(key);
      setName("");
      mutate();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (k: ApiKeyInfo) => {
    if (!window.confirm(`Revoke “${k.name}”? Apps using it will stop working immediately.`)) return;
    try {
      await gateway.del(`/v1/keys/${k.id}`);
      mutate();
    } catch (err) {
      setMessage((err as Error).message);
    }
  };

  const snippet = `from openai import OpenAI

client = OpenAI(base_url="${GATEWAY_URL}/v1", api_key="${created?.key ?? "prlx_..."}")

response = client.chat.completions.create(
    model="meta/llama-3.3-70b-instruct",
    messages=[{"role": "user", "content": "Hello!"}],
)
print(response.choices[0].message.content)`;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={create} className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Key name, e.g. production"
          maxLength={60}
          aria-label="Key name"
          className="min-w-[240px] flex-1 rounded-lg border border-[#3a3a38] bg-[#1f1f1d] px-3 py-2 text-[14px] text-[#f0f0f5] outline-none focus:border-accent"
        />
        <button disabled={busy} className="rounded-lg bg-white px-4 py-2 text-[13.5px] font-medium text-[#1c1c1a] hover:bg-gray-100 disabled:opacity-50">
          Create key
        </button>
      </form>
      {message && <p role="alert" className="text-[13px] text-[#fca5a5]">{message}</p>}

      {created && (
        <div className="rounded-xl border border-accent/40 bg-[#1a3a42]/40 p-4">
          <p className="text-[13.5px] text-[#e0e0e0]">
            Your new key <span className="font-medium">{created.name}</span>. Copy it now: it will not be shown again.
          </p>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-[#1c1c1a] px-3 py-2 font-mono text-[13px] text-[#f0f0f5]">
            <span className="flex-1 break-all">{created.key}</span>
            <CopyButton text={created.key} />
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#31312f]">
        <table className="w-full text-left text-[14px]">
          <thead className="bg-[#1c1c1a] text-[12px] uppercase tracking-wider text-[#a1a19d]">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Key</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium">Last used</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#31312f]">
            {data?.data.map((k) => (
              <tr key={k.id} className={k.isActive ? "" : "opacity-50"}>
                <td className="px-4 py-3 text-[#f0f0f5]">{k.name}</td>
                <td className="px-4 py-3 font-mono text-[13px] text-[#a1a19d]">{k.prefix}…</td>
                <td className="px-4 py-3 text-[#c7c7c2]">{new Date(k.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3 text-[#c7c7c2]">{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "Never"}</td>
                <td className="px-4 py-3 text-right">
                  {k.isActive ? (
                    <button onClick={() => revoke(k)} className="text-[13px] text-[#fca5a5] hover:underline">
                      Revoke
                    </button>
                  ) : (
                    <span className="text-[12px] text-[#a1a19d]">Revoked</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.data.length === 0 && <p className="px-4 py-6 text-center text-[14px] text-[#a1a19d]">No keys yet.</p>}
        {error && <p className="px-4 py-6 text-center text-[14px] text-[#fca5a5]">{(error as Error).message}</p>}
      </div>

      <section>
        <h2 className="text-[14px] font-medium text-[#e0e0e0]">Quickstart</h2>
        <p className="mt-1 text-[13.5px] text-[#a1a19d]">Any OpenAI SDK works: change the base URL and the model name. Model ids are listed at GET /v1/models.</p>
        <div className="relative mt-3">
          <pre className="custom-scrollbar overflow-x-auto rounded-xl border border-[#31312f] bg-[#1c1c1a] p-4 font-mono text-[12.5px] leading-relaxed text-[#e0e0e0]">{snippet}</pre>
          <div className="absolute right-2 top-2">
            <CopyButton text={snippet} />
          </div>
        </div>
      </section>
    </div>
  );
}
