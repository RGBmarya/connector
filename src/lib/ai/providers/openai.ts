import OpenAI from "openai";
import type { AIProvider, ChatMessage, NetworkContext, ContactContext } from "../provider";
import { buildSystemPrompt, buildClassifyPrompt, parseClassifications } from "../prompts";

export function createOpenAIProvider(apiKey: string, model?: string): AIProvider {
  const client = new OpenAI({ apiKey });
  const modelId = model || "gpt-4o";

  return {
    id: "openai",
    name: "OpenAI",

    async *chat(messages: ChatMessage[], context: NetworkContext): AsyncIterable<string> {
      const systemPrompt = buildSystemPrompt(context);
      const stream = await client.chat.completions.create({
        model: modelId,
        stream: true,
        messages: [
          { role: "system", content: systemPrompt },
          ...messages.map((m) => ({
            role: m.role as "user" | "assistant" | "system",
            content: m.content,
          })),
        ],
      });

      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content;
        if (delta) yield delta;
      }
    },

    async classify(contacts: ContactContext[]) {
      const prompt = buildClassifyPrompt(contacts);
      const response = await client.chat.completions.create({
        model: modelId,
        messages: [{ role: "user", content: prompt }],
      });

      const text = response.choices[0]?.message?.content || "";
      return parseClassifications(text, contacts);
    },
  };
}
