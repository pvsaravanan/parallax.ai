import type { ProviderConfig } from "./openaiCompatible.js";

/**
 * A self-hosted OpenAI-compatible server (llama.cpp `llama-server`, vLLM, Ollama).
 * LOCAL_OPENAI_BASE_URL is its /v1 URL; LOCAL_MODEL_ID is the catalog id of the model it has
 * loaded. Only that catalog model is routed here, so votes are never credited to the wrong model.
 */
export const local: ProviderConfig = {
  id: "local",
  get baseUrl() {
    return (process.env.LOCAL_OPENAI_BASE_URL ?? "").replace(/\/+$/, "");
  },
  apiKeyEnv: "LOCAL_OPENAI_API_KEY",
};

export function localRoute(modelId: string) {
  const base = process.env.LOCAL_OPENAI_BASE_URL?.trim();
  const served = process.env.LOCAL_MODEL_ID?.trim();
  if (!base || !served || served !== modelId) return null;
  return { provider: "local" as const, upstreamId: process.env.LOCAL_UPSTREAM_MODEL?.trim() || served };
}
