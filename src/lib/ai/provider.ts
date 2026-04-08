export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface ContactContext {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  role?: string;
  category: string;
  industry?: string;
  interactionCount: number;
  lastContactAt?: string;
  recentInteractions?: {
    direction: string;
    subject?: string;
    snippet?: string;
    timestamp: string;
    sourceType: string;
  }[];
}

export interface NetworkContext {
  totalContacts: number;
  professionalContacts: number;
  relevantContacts: ContactContext[];
}

export interface AIProvider {
  id: string;
  name: string;
  /** Stream a chat response given messages and network context */
  chat(
    messages: ChatMessage[],
    context: NetworkContext
  ): AsyncIterable<string>;
  /** Classify contacts as professional/personal */
  classify(
    contacts: ContactContext[]
  ): Promise<
    { contactId: string; category: string; industry?: string; confidence: number }[]
  >;
}

export type AIProviderConfig = {
  provider: "claude" | "openai" | "ollama";
  apiKey?: string;
  model?: string;
  ollamaUrl?: string;
};
