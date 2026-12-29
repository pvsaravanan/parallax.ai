import type { ModelFamily } from "./types.js";

/** `local` is a self-hosted OpenAI-compatible server (llama.cpp, vLLM, Ollama), set up by env. */
export type ProviderId = "together" | "groq" | "fireworks" | "local";

export interface ProviderRoute {
  provider: ProviderId;
  /** The model id the provider's OpenAI-compatible API expects. */
  upstreamId: string;
}

export interface CatalogModel {
  /** Public parallax id, `{provider}/{model-name}`. Also the battle engine's `models.name`. */
  id: string;
  displayName: string;
  family: ModelFamily;
  version: string;
  organization: string;
  parameters: string;
  architecture: "dense" | "moe";
  contextWindow: number;
  license: string;
  /** Upstream routes in order of preference. The gateway uses the first one whose API key is set. */
  routes: ProviderRoute[];
  /**
   * Set when no provider serves this version any more. Retired models keep their leaderboard
   * history (ELO is per version) but are not routed or paired in battles.
   */
  retired?: string;
}

/**
 * The hosted model catalog.
 *
 * Routes were checked against the providers' public model and deprecation pages on 2026-12-29
 * (console.groq.com/docs/deprecations, docs.together.ai/docs/deprecations, fireworks.ai/models).
 * Providers retire and rename models often: re-check before deploying. Never point an id at a
 * different model (e.g. a provider's "upgraded" redirect): that would corrupt per-version ELO.
 */
export const MODEL_CATALOG: CatalogModel[] = [
  // Llama
  {
    id: "meta/llama-3.3-70b-instruct",
    displayName: "Llama 3.3 70B Instruct",
    family: "llama",
    version: "3.3",
    organization: "Meta",
    parameters: "70B",
    architecture: "dense",
    contextWindow: 131072,
    license: "Llama 3.3 Community",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/llama-v3p3-70b-instruct" },
      { provider: "groq", upstreamId: "llama-3.3-70b-versatile" },
    ],
  },
  {
    id: "meta/llama-3.1-70b-instruct",
    displayName: "Llama 3.1 70B Instruct",
    family: "llama",
    version: "3.1",
    organization: "Meta",
    parameters: "70B",
    architecture: "dense",
    contextWindow: 131072,
    license: "Llama 3.1 Community",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/llama-v3p1-70b-instruct" },
    ],
  },
  {
    id: "meta/llama-3.1-8b-instruct",
    displayName: "Llama 3.1 8B Instruct",
    family: "llama",
    version: "3.1",
    organization: "Meta",
    parameters: "8B",
    architecture: "dense",
    contextWindow: 131072,
    license: "Llama 3.1 Community",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/llama-v3p1-8b-instruct" },
      { provider: "groq", upstreamId: "llama-3.1-8b-instant" },
    ],
  },
  {
    id: "meta/llama-3.2-3b-instruct",
    displayName: "Llama 3.2 3B Instruct",
    family: "llama",
    version: "3.2",
    organization: "Meta",
    parameters: "3B",
    architecture: "dense",
    contextWindow: 131072,
    license: "Llama 3.2 Community",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/llama-v3p2-3b-instruct" },
    ],
  },
  {
    id: "meta/llama-3-8b-instruct",
    displayName: "Llama 3 8B Instruct",
    family: "llama",
    version: "3.0",
    organization: "Meta",
    parameters: "8B",
    architecture: "dense",
    contextWindow: 8192,
    license: "Llama 3 Community",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/llama-v3-8b-instruct-hf" },
    ],
  },
  // Mistral
  {
    id: "mistralai/mistral-7b-instruct-v0.3",
    displayName: "Mistral 7B Instruct v0.3",
    family: "mistral",
    version: "0.3",
    organization: "Mistral AI",
    parameters: "7B",
    architecture: "dense",
    contextWindow: 32768,
    license: "Apache 2.0",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/mistral-7b-instruct-v3" },
    ],
  },
  {
    id: "mistralai/mixtral-8x7b-instruct",
    displayName: "Mixtral 8x7B Instruct",
    family: "mistral",
    version: "8x7b",
    organization: "Mistral AI",
    parameters: "46.7B (12.9B active)",
    architecture: "moe",
    contextWindow: 32768,
    license: "Apache 2.0",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/mixtral-8x7b-instruct" },
    ],
  },
  {
    id: "mistralai/mistral-small-2409",
    displayName: "Mistral Small (2409)",
    family: "mistral",
    version: "2409",
    organization: "Mistral AI",
    parameters: "22B",
    architecture: "dense",
    contextWindow: 32768,
    license: "Mistral Research License",
    routes: [],
    retired: "No provider serves this version (checked 2026-12-29).",
  },  {
    id: "mistralai/mistral-small-24b-instruct-2501",
    displayName: "Mistral Small 3 (2501)",
    family: "mistral",
    version: "2501",
    organization: "Mistral AI",
    parameters: "24B",
    architecture: "dense",
    contextWindow: 32768,
    license: "Apache 2.0",
    routes: [{ provider: "fireworks", upstreamId: "accounts/fireworks/models/mistral-small-24b-instruct-2501" }],
  },

  // Qwen
  {
    id: "qwen/qwen2.5-72b-instruct",
    displayName: "Qwen2.5 72B Instruct",
    family: "qwen",
    version: "2.5",
    organization: "Alibaba Qwen",
    parameters: "72B",
    architecture: "dense",
    contextWindow: 32768,
    license: "Qwen License",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/qwen2p5-72b-instruct" },
    ],
  },
  {
    id: "qwen/qwen2.5-7b-instruct",
    displayName: "Qwen2.5 7B Instruct",
    family: "qwen",
    version: "2.5",
    organization: "Alibaba Qwen",
    parameters: "7B",
    architecture: "dense",
    contextWindow: 32768,
    license: "Apache 2.0",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/qwen2p5-7b-instruct" },
    ],
  },
  {
    id: "qwen/qwen2-72b-instruct",
    displayName: "Qwen2 72B Instruct",
    family: "qwen",
    version: "2.0",
    organization: "Alibaba Qwen",
    parameters: "72B",
    architecture: "dense",
    contextWindow: 32768,
    license: "Qwen License",
    routes: [],
    retired: "Removed by Together on 2025-08-28; no other provider lists it.",
  },  {
    id: "qwen/qwen3-235b-a22b-instruct-2507",
    displayName: "Qwen3 235B A22B Instruct (2507)",
    family: "qwen",
    version: "3-2507",
    organization: "Alibaba Qwen",
    parameters: "235B (22B active)",
    architecture: "moe",
    contextWindow: 262144,
    license: "Apache 2.0",
    routes: [{ provider: "fireworks", upstreamId: "accounts/fireworks/models/qwen3-235b-a22b-instruct-2507" }],
  },

  // DeepSeek
  {
    id: "deepseek-ai/deepseek-r1-distill-llama-70b",
    displayName: "DeepSeek R1 Distill Llama 70B",
    family: "deepseek",
    version: "r1",
    organization: "DeepSeek",
    parameters: "70B",
    architecture: "dense",
    contextWindow: 131072,
    license: "MIT",
    routes: [],
    retired: "Removed by Groq (2025-10-02) and Together (2025-12-23).",
  },
  {
    id: "deepseek-ai/deepseek-v2-chat",
    displayName: "DeepSeek V2 Chat",
    family: "deepseek",
    version: "v2",
    organization: "DeepSeek",
    parameters: "236B (21B active)",
    architecture: "moe",
    contextWindow: 131072,
    license: "DeepSeek License",
    routes: [],
    retired: "No provider serves this version (checked 2026-12-29).",
  },  {
    id: "deepseek-ai/deepseek-r1",
    displayName: "DeepSeek R1",
    family: "deepseek",
    version: "r1",
    organization: "DeepSeek",
    parameters: "671B (37B active)",
    architecture: "moe",
    contextWindow: 131072,
    license: "MIT",
    routes: [{ provider: "fireworks", upstreamId: "accounts/fireworks/models/deepseek-r1" }],
  },
  {
    id: "deepseek-ai/deepseek-v3",
    displayName: "DeepSeek V3",
    family: "deepseek",
    version: "v3",
    organization: "DeepSeek",
    parameters: "671B (37B active)",
    architecture: "moe",
    contextWindow: 131072,
    license: "DeepSeek License",
    routes: [{ provider: "fireworks", upstreamId: "accounts/fireworks/models/deepseek-v3" }],
  },

  // Gemma
  {
    id: "google/gemma-2-27b-it",
    displayName: "Gemma 2 27B IT",
    family: "gemma",
    version: "2",
    organization: "Google",
    parameters: "27B",
    architecture: "dense",
    contextWindow: 8192,
    license: "Gemma Terms of Use",
    routes: [],
    retired: "Removed by Together on 2025-08-28; no other provider lists it.",
  },
  {
    id: "google/gemma-2-9b-it",
    displayName: "Gemma 2 9B IT",
    family: "gemma",
    version: "2",
    organization: "Google",
    parameters: "9B",
    architecture: "dense",
    contextWindow: 8192,
    license: "Gemma Terms of Use",
    routes: [
      { provider: "fireworks", upstreamId: "accounts/fireworks/models/gemma2-9b-it" },
    ],
  },  {
    id: "google/gemma-3-27b-it",
    displayName: "Gemma 3 27B IT",
    family: "gemma",
    version: "3",
    organization: "Google",
    parameters: "27B",
    architecture: "dense",
    contextWindow: 131072,
    license: "Gemma Terms of Use",
    routes: [{ provider: "fireworks", upstreamId: "accounts/fireworks/models/gemma-3-27b-it" }],
  },

];

const CATALOG_BY_ID = new Map(MODEL_CATALOG.map((m) => [m.id, m]));

export function getCatalogModel(id: string): CatalogModel | undefined {
  return CATALOG_BY_ID.get(id);
}
