import type { ChatMessage, ModelListEntry } from "@parallax/shared";

const gatewayUrl = () => process.env.GATEWAY_URL ?? "http://localhost:4000";

function internalHeaders(userId: string): Record<string, string> {
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) throw new Error("INTERNAL_SERVICE_TOKEN is not set");
  return { "Content-Type": "application/json", "X-Internal-Token": token, "X-On-Behalf-Of": userId };
}

let catalogCache: { at: number; data: ModelListEntry[] } | null = null;

/** The gateway's catalog, cached for a minute. Null if the gateway is unreachable. */
export async function fetchCatalog(): Promise<ModelListEntry[] | null> {
  if (catalogCache && Date.now() - catalogCache.at < 60_000) return catalogCache.data;
  try {
    const res = await fetch(`${gatewayUrl()}/v1/models`, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return catalogCache?.data ?? null;
    const body = (await res.json()) as { data: ModelListEntry[] };
    catalogCache = { at: Date.now(), data: body.data };
    return body.data;
  } catch {
    return catalogCache?.data ?? null;
  }
}

/** Streams a completion from the gateway, yielding only text deltas (no model metadata). */
export async function* streamFromGateway(
  model: string,
  messages: ChatMessage[],
  userId: string,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const res = await fetch(`${gatewayUrl()}/v1/chat/completions`, {
    method: "POST",
    headers: internalHeaders(userId),
    body: JSON.stringify({ model, messages, stream: true, max_tokens: 2048 }),
    signal,
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    // Do not forward the gateway's message: it names the model.
    console.error(`[battle] gateway ${res.status} for ${model}: ${text.slice(0, 200)}`);
    throw new Error(`Model request failed (${res.status})`);
  }
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const parsed = JSON.parse(data);
        if (parsed.error) throw new Error("Model stream failed");
        const content = parsed.choices?.[0]?.delta?.content;
        if (typeof content === "string" && content) yield content;
      } catch (err) {
        if ((err as Error).message === "Model stream failed") throw err;
      }
    }
  }
}
