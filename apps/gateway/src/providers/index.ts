import { getCatalogModel, type CatalogModel, type ChatCompletionRequest, type ProviderId } from "@parallax/shared";
import { fireworks } from "./fireworks.js";
import { groq } from "./groq.js";
import { together } from "./together.js";
import { local, localRoute } from "./local.js";
import {
  ProviderError,
  providerApiKey,
  streamOpenAICompatible,
  type ProviderConfig,
  type StreamEvent,
} from "./openaiCompatible.js";

export { ProviderError, type StreamEvent };

const PROVIDERS: Record<ProviderId, ProviderConfig> = { together, groq, fireworks, local };

/** MOCK_INFERENCE=1 forces mock output; otherwise mock is used only when no route has a key. */
const forceMock = () => process.env.MOCK_INFERENCE === "1";
const allowMock = () => process.env.MOCK_INFERENCE !== "0" && process.env.NODE_ENV !== "production";

export function configuredRoutes(model: CatalogModel) {
  if (forceMock() || model.retired) return [];
  const hosted = model.routes.filter((r) => providerApiKey(PROVIDERS[r.provider]));
  const self = localRoute(model.id);
  // A self-hosted server is preferred when it serves this model; hosted providers are the fallback.
  return self ? [self, ...hosted] : hosted;
}

export function isModelAvailable(model: CatalogModel): boolean {
  return configuredRoutes(model).length > 0;
}

export interface RoutedStream {
  provider: ProviderId | "mock";
  events: AsyncGenerator<StreamEvent>;
}

/**
 * Opens a stream on the first provider that accepts the request. Falls back to the next
 * configured route only if a provider fails before sending anything, so output is never mixed.
 */
export async function routeCompletion(req: ChatCompletionRequest, signal: AbortSignal): Promise<RoutedStream> {
  const model = getCatalogModel(req.model);
  if (!model) throw new ProviderError(404, `The model '${req.model}' does not exist. See GET /v1/models.`, false);

  if (model.retired) throw new ProviderError(410, `The model '${model.id}' has been retired: ${model.retired}`, false);

  const routes = configuredRoutes(model);
  if (routes.length === 0) {
    if (!allowMock()) throw new ProviderError(503, `No provider is configured for '${model.id}'`, false);
    return { provider: "mock", events: mockStream(model, req, signal) };
  }

  let lastError: ProviderError | null = null;
  for (const route of routes) {
    const events = streamOpenAICompatible(PROVIDERS[route.provider], route.upstreamId, req, signal);
    try {
      // Pull the first event so connection and HTTP errors surface here, where we can still fall back.
      const first = await events.next();
      return { provider: route.provider, events: prepend(first, events) };
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      lastError = err;
      console.warn(`[router] ${route.provider} failed for ${model.id}: ${err.message}`);
      if (!err.retryable) break;
    }
  }
  throw lastError ?? new ProviderError(502, "All providers failed", false);
}

async function* prepend(first: IteratorResult<StreamEvent>, rest: AsyncGenerator<StreamEvent>) {
  if (first.done) return;
  yield first.value;
  yield* rest;
}

/* ---------- mock provider (development without provider keys) ---------- */

const MOCK_STYLES: Record<string, string[]> = {
  llama: ["Sure!", "Here's a clear answer."],
  mistral: ["Bien sûr.", "Let me be concise."],
  qwen: ["Certainly.", "Let me work through this step by step."],
  deepseek: ["<think>Considering the question carefully.</think>", "After reasoning it through:"],
  gemma: ["Great question!", "Here's what I'd suggest."],
};

async function* mockStream(model: CatalogModel, req: ChatCompletionRequest, signal: AbortSignal) {
  const lastUser = [...req.messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const [opener, lead] = MOCK_STYLES[model.family] ?? ["Hello.", "Here is a response."];
  const text =
    `${opener} ${lead}\n\n` +
    // Never name the model here: Battle Mode relies on responses not revealing identity.
    `_This is mock output: no provider API key is configured for this model, ` +
    `so the gateway is simulating a reply. Set TOGETHER_API_KEY, GROQ_API_KEY or FIREWORKS_API_KEY ` +
    `in apps/gateway/.env for real inference._\n\n` +
    `You asked: "${lastUser.slice(0, 200)}${lastUser.length > 200 ? "…" : ""}"`;

  const words = text.split(/(?<=\s)/);
  const maxWords = req.max_tokens ? Math.max(1, req.max_tokens) : words.length;
  let emitted = 0;
  for (const word of words.slice(0, maxWords)) {
    if (signal.aborted) return;
    await new Promise((r) => setTimeout(r, 12));
    emitted++;
    yield { type: "delta", content: word } as StreamEvent;
  }
  yield { type: "finish", reason: emitted < words.length ? "length" : "stop" } as StreamEvent;
}
