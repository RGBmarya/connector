import Anthropic from "@anthropic-ai/sdk";
import type { AIProvider, ChatMessage, NetworkContext, ContactContext } from "../provider";
import { buildSystemPrompt, buildClassifyPrompt, parseClassifications } from "../prompts";

export function createClaudeProvider(apiKey: string, model?: string): AIProvider {
  const client = new Anthropic({ apiKey });
  const modelId = model || "claude-sonnet-4-20250514";

  return {
    id: "claude",
    name: "Claude",

    async *chat(messages: ChatMessage[], context: NetworkContext): AsyncIterable<string> {
      const systemPrompt = buildSystemPrompt(context);
      const stream = await client.messages.stream({
        model: modelId,
        max_tokens: 4096,
        system: systemPrompt,
        messages: messages.map((m) => ({
          role: m.role === "system" ? "user" : m.role,
          content: m.content,
        })),
      });

      for await (const event of stream) {
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta"
        ) {
          yield event.delta.text;
        }
      }
    },

    async classify(contacts: ContactContext[]) {
      const prompt = buildClassifyPrompt(contacts);
      const response = await client.messages.create({
        model: modelId,
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      });

      const text =
        response.content[0].type === "text" ? response.content[0].text : "";
      return parseClassifications(text, contacts);
    },
  };
}
