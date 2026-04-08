import { prisma } from "@/lib/db";
import type { AIProvider, AIProviderConfig } from "./provider";
import { createClaudeProvider } from "./providers/claude";
import { createOpenAIProvider } from "./providers/openai";
import { createOllamaProvider } from "./providers/ollama";

export async function getAIConfig(): Promise<AIProviderConfig | null> {
  const setting = await prisma.setting.findUnique({ where: { key: "ai_config" } });
  if (!setting) return null;
  return JSON.parse(setting.value) as AIProviderConfig;
}

export async function getAIProvider(): Promise<AIProvider | null> {
  const config = await getAIConfig();
  if (!config) return null;

  switch (config.provider) {
    case "claude":
      if (!config.apiKey) return null;
      return createClaudeProvider(config.apiKey, config.model);
    case "openai":
      if (!config.apiKey) return null;
      return createOpenAIProvider(config.apiKey, config.model);
    case "ollama":
      return createOllamaProvider(config.ollamaUrl, config.model);
    default:
      return null;
  }
}
