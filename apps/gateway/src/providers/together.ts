import type { ProviderConfig } from "./openaiCompatible.js";

export const together: ProviderConfig = {
  id: "together",
  baseUrl: "https://api.together.xyz/v1",
  apiKeyEnv: "TOGETHER_API_KEY",
};
