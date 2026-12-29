export type ModelFamily = "llama" | "mistral" | "qwen" | "deepseek" | "gemma";

export type ApiTier = "free" | "pro" | "team" | "enterprise";

export type PromptCategory =
  | "coding"
  | "reasoning"
  | "creative"
  | "factual_qa"
  | "instruction_following";

export type VoteOption = "A" | "B" | "TIE" | "BOTH_BAD";

export interface ModelInfo {
  id: number;
  name: string;
  version: string;
  family: ModelFamily;
  eloScore: number;
  voteCount: number;
  contextWindow?: number;
  quantization?: string;
}

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface BattleSession {
  id: string;
  modelAId: number;
  modelBId: number;
  userId: string;
  category?: PromptCategory;
  status: "active" | "completed";
  turnCount: number;
  startedAt: Date;
}

export interface Vote {
  id: number;
  sessionId: string;
  modelAId: number;
  modelBId: number;
  winner: VoteOption;
  category?: PromptCategory;
  createdAt: Date;
}

export interface EloEntry {
  modelId: number;
  modelName: string;
  family: ModelFamily;
  eloScore: number;
  voteCount: number;
  confidenceInterval: number;
  eloDelta7d: number;
}

export type TimeWindow = "all" | "30d" | "7d";

/* ---------- API contracts (gateway :4000, battle :4001) ---------- */

export interface ApiError {
  error: { message: string; type: string; code?: string };
}

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  isGuest: boolean;
  tier: ApiTier;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

/** One entry of GET /v1/models (OpenAI shape plus parallax metadata). */
export interface ModelListEntry {
  id: string;
  object: "model";
  created: number;
  owned_by: string;
  display_name: string;
  family: ModelFamily;
  version: string;
  parameters: string;
  architecture: "dense" | "moe";
  context_window: number;
  license: string;
  /** False when no provider key is configured (mock output in development) or the model is retired. */
  available: boolean;
  /** Why the model is no longer served, if it is retired. Retired models keep leaderboard history. */
  retired: string | null;
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  stop?: string | string[];
}

export interface ApiKeyInfo {
  id: number;
  name: string;
  prefix: string;
  tier: ApiTier;
  createdAt: string;
  lastUsedAt: string | null;
  isActive: boolean;
}

/** Returned once, on creation: the only time the full key is visible. */
export interface CreatedApiKey extends ApiKeyInfo {
  key: string;
}

export interface UsageSummary {
  tier: ApiTier;
  periodStart: string;
  tokensUsed: number;
  tokenLimit: number | null;
  requests: number;
  daily: { date: string; promptTokens: number; completionTokens: number; requests: number }[];
  byModel: { modelId: string; promptTokens: number; completionTokens: number; requests: number; avgLatencyMs: number }[];
}

export interface BattleStartResponse {
  sessionId: string;
  category: PromptCategory | null;
}

export interface BattleReveal {
  sessionId: string;
  winner: VoteOption;
  modelA: { id: number; name: string; family: ModelFamily };
  modelB: { id: number; name: string; family: ModelFamily };
}

export interface LeaderboardResponse {
  category: PromptCategory | null;
  window: TimeWindow;
  totalVotes: number;
  updatedAt: string;
  entries: (EloEntry & { rank: number; version: string; wins: number; losses: number; ties: number })[];
}

export interface ModelStatsResponse {
  model: { id: number; name: string; version: string; family: ModelFamily };
  eloScore: number;
  rank: number | null;
  voteCount: number;
  confidenceInterval: number;
  winRate: number | null;
  byCategory: { category: PromptCategory; eloScore: number; voteCount: number; winRate: number | null }[];
  history: { recordedAt: string; eloScore: number }[];
}

/** GET /v1/models/:id/metrics on the gateway: live latency over the last 7 days. */
export interface ModelMetricsResponse {
  modelId: string;
  windowDays: number;
  requests: number;
  errorRate: number | null;
  p50TtftMs: number | null;
  p50LatencyMs: number | null;
  avgTokensPerSecond: number | null;
}
