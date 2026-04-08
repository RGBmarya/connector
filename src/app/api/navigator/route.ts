import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getAIProvider } from "@/lib/ai";
import type { ChatMessage, ContactContext, NetworkContext } from "@/lib/ai/provider";

async function buildNetworkContext(userMessage: string): Promise<NetworkContext> {
  const [totalContacts, professionalContacts] = await Promise.all([
    prisma.contact.count(),
    prisma.contact.count({ where: { category: "professional" } }),
  ]);

  // Retrieve relevant contacts based on keywords in the user's message
  const words = userMessage.toLowerCase().split(/\s+/).filter((w) => w.length > 2);

  let relevantContacts = await prisma.contact.findMany({
    where: {
      OR: [
        ...words.map((w) => ({ name: { contains: w } })),
        ...words.map((w) => ({ company: { contains: w } })),
        ...words.map((w) => ({ role: { contains: w } })),
        ...words.map((w) => ({ industry: { contains: w } })),
      ],
    },
    include: {
      interactions: {
        orderBy: { timestamp: "desc" },
        take: 5,
      },
    },
    take: 20,
  });

  // If no keyword matches, fall back to most-interacted professional contacts
  if (relevantContacts.length === 0) {
    relevantContacts = await prisma.contact.findMany({
      where: { category: "professional" },
      orderBy: { interactionCount: "desc" },
      include: {
        interactions: {
          orderBy: { timestamp: "desc" },
          take: 5,
        },
      },
      take: 20,
    });
  }

  const contactContexts: ContactContext[] = relevantContacts.map((c) => ({
    id: c.id,
    name: c.name,
    email: c.email || undefined,
    phone: c.phone || undefined,
    company: c.company || undefined,
    role: c.role || undefined,
    category: c.category,
    industry: c.industry || undefined,
    interactionCount: c.interactionCount,
    lastContactAt: c.lastContactAt?.toISOString(),
    recentInteractions: c.interactions.map((i) => ({
      direction: i.direction,
      subject: i.subject || undefined,
      snippet: i.snippet || undefined,
      timestamp: i.timestamp.toISOString(),
      sourceType: i.sourceType,
    })),
  }));

  return {
    totalContacts,
    professionalContacts,
    relevantContacts: contactContexts,
  };
}

export async function POST(req: NextRequest) {
  const { messages } = (await req.json()) as { messages: ChatMessage[] };

  const provider = await getAIProvider();
  if (!provider) {
    return new Response(
      JSON.stringify({
        error: "No AI provider configured. Go to Settings to set up Claude, OpenAI, or Ollama.",
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const lastUserMessage = [...messages].reverse().find((m) => m.role === "user")?.content || "";
  const context = await buildNetworkContext(lastUserMessage);

  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of provider.chat(messages, context)) {
          controller.enqueue(new TextEncoder().encode(chunk));
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : "AI error";
        controller.enqueue(new TextEncoder().encode(`\n\n[Error: ${msg}]`));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
