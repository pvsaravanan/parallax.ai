import type { ChatCompletionRequest, ProviderId } from "@parallax/shared";

export interface ProviderConfig {
  id: ProviderId;
  baseUrl: string;
  apiKeyEnv: string;
}

/** Provider-neutral stream events. The chat route turns these into OpenAI-format chunks. */
export type StreamEvent =
  | { type: "delta"; content: string }
  | { type: "usage"; promptTokens: number; completionTokens: number }
  | { type: "finish"; reason: string };

export class ProviderError extends Error {
  constructor(
    public status: number,
    message: string,
    /** True when retrying on another provider makes sense (5xx, timeouts, rate limits). */
    public retryable: boolean,
  ) {
    super(message);
  }
}

export function providerApiKey(config: ProviderConfig): string | undefined {
  const key = process.env[config.apiKeyEnv];
  return key && key.trim() ? key.trim() : undefined;
}

/** Self-hosted servers usually need no key; send one only if configured. */
function authHeader(config: ProviderConfig): Record<string, string> {
  const key = providerApiKey(config);
  return key ? { Authorization: `Bearer ${key}` } : {};
}

export async function* streamOpenAICompatible(
  config: ProviderConfig,
  upstreamId: string,
  req: ChatCompletionRequest,
  signal: AbortSignal,
): AsyncGenerator<StreamEvent> {
  if (config.id !== "local" && !providerApiKey(config)) throw new ProviderError(503, `${config.id} is not configured`, true);

  let res: Response;
  try {
    res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { ...authHeader(config), "Content-Type": "application/json" },
      body: JSON.stringify({
        model: upstreamId,
        messages: req.messages,
        temperature: req.temperature,
        top_p: req.top_p,
        max_tokens: req.max_tokens,
        stop: req.stop,
        stream: true,
        stream_options: { include_usage: true },
      }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new ProviderError(502, `${config.id} unreachable: ${(err as Error).message}`, true);
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    const retryable = res.status >= 500 || res.status === 429 || res.status === 404;
    throw new ProviderError(
      res.status >= 500 ? 502 : res.status,
      `${config.id} returned ${res.status}: ${text.slice(0, 300)}`,
      retryable,
    );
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
      let parsed: any;
      try {
        parsed = JSON.parse(data);
      } catch {
        continue;
      }
      const choice = parsed.choices?.[0];
      const content = choice?.delta?.content;
      if (typeof content === "string" && content) yield { type: "delta", content };
      if (choice?.finish_reason) yield { type: "finish", reason: choice.finish_reason };
      // OpenAI-style `usage`, or Groq's `x_groq.usage` on the last chunk.
      const usage = parsed.usage ?? parsed.x_groq?.usage;
      if (usage && typeof usage.completion_tokens === "number") {
        yield { type: "usage", promptTokens: usage.prompt_tokens ?? 0, completionTokens: usage.completion_tokens };
      }
    }
  }
}
