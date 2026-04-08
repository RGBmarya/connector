import type { AIProvider, ChatMessage, NetworkContext, ContactContext } from "../provider";
import { buildSystemPrompt, buildClassifyPrompt, parseClassifications } from "../prompts";

export function createOllamaProvider(
  baseUrl?: string,
  model?: string
): AIProvider {
  const url = baseUrl || "http://localhost:11434";
  const modelId = model || "llama3";

  return {
    id: "ollama",
    name: "Ollama (Local)",

    async *chat(messages: ChatMessage[], context: NetworkContext): AsyncIterable<string> {
      const systemPrompt = buildSystemPrompt(context);
      const response = await fetch(`${url}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: modelId,
          stream: true,
          messages: [
            { role: "system", content: systemPrompt },
            ...messages.map((m) => ({ role: m.role, content: m.content })),
          ],
        }),
      });

      if (!response.ok) throw new Error(`Ollama error: ${response.statusText}`);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("No response body");

      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = decoder.decode(value, { stream: true }).split("\n");
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);
            if (data.message?.content) yield data.message.content;
          } catch {
            // skip malformed lines
          }
        }
      }
    },

    async classify(contacts: ContactContext[]) {
      const prompt = buildClassifyPrompt(contacts);
      const response = await fetch(`${url}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: modelId,
          stream: false,
          messages: [{ role: "user", content: prompt }],
        }),
      });

      if (!response.ok) throw new Error(`Ollama error: ${response.statusText}`);
      const data = await response.json();
      const text = data.message?.content || "";
      return parseClassifications(text, contacts);
    },
  };
}
