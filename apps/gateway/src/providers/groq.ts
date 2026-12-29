import type { ProviderConfig } from "./openaiCompatible.js";

export const groq: ProviderConfig = {
  id: "groq",
  baseUrl: "https://api.groq.com/openai/v1",
  apiKeyEnv: "GROQ_API_KEY",
};
