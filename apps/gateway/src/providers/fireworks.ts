import type { ProviderConfig } from "./openaiCompatible.js";

export const fireworks: ProviderConfig = {
  id: "fireworks",
  baseUrl: "https://api.fireworks.ai/inference/v1",
  apiKeyEnv: "FIREWORKS_API_KEY",
};
