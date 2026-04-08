import { prisma } from "@/lib/db";
import { getAIProvider } from "@/lib/ai";
import type { ContactContext } from "./provider";

const PERSONAL_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com",
  "aol.com", "protonmail.com", "mail.com", "live.com", "me.com",
]);

const PROFESSIONAL_KEYWORDS = [
  "meeting", "schedule", "proposal", "invoice", "project",
  "startup", "funding", "series", "investor", "pitch",
  "partnership", "contract", "offer", "interview", "role",
  "position", "hire", "candidate", "launch", "product",
  "feature", "sprint", "deployment", "conference", "demo",
];

/** Heuristic classification for a contact */
function heuristicClassify(contact: {
  email?: string | null;
  company?: string | null;
  role?: string | null;
  interactions: { subject?: string | null; snippet?: string | null }[];
}): { category: string; confidence: number } {
  let score = 0;

  // Email domain
  if (contact.email) {
    const domain = contact.email.split("@")[1]?.toLowerCase();
    if (domain && !PERSONAL_DOMAINS.has(domain)) {
      score += 0.6; // Custom domain likely professional
    }
  }

  // Has company or role
  if (contact.company) score += 0.3;
  if (contact.role) score += 0.2;

  // Professional keywords in interactions
  const allText = contact.interactions
    .map((i) => `${i.subject || ""} ${i.snippet || ""}`)
    .join(" ")
    .toLowerCase();
  const keywordHits = PROFESSIONAL_KEYWORDS.filter((kw) => allText.includes(kw)).length;
  if (keywordHits >= 3) score += 0.4;
  else if (keywordHits >= 1) score += 0.2;

  if (score >= 0.5) return { category: "professional", confidence: Math.min(score, 1) };
  if (score <= 0.1) return { category: "personal", confidence: 0.5 };
  return { category: "unknown", confidence: 0.3 };
}

/** Run classification on unclassified or low-confidence contacts */
export async function runClassification(): Promise<{
  classified: number;
  aiClassified: number;
}> {
  // Get unclassified contacts
  const contacts = await prisma.contact.findMany({
    where: {
      OR: [
        { category: "unknown" },
        { confidence: null },
        { confidence: { lt: 0.5 } },
      ],
    },
    include: {
      interactions: {
        take: 10,
        orderBy: { timestamp: "desc" },
        select: { subject: true, snippet: true, direction: true, timestamp: true, sourceType: true },
      },
    },
    take: 100,
  });

  if (contacts.length === 0) return { classified: 0, aiClassified: 0 };

  let classified = 0;
  let aiClassified = 0;
  const needsAI: typeof contacts = [];

  // Phase 1: Heuristic classification
  for (const contact of contacts) {
    const result = heuristicClassify(contact);
    if (result.confidence >= 0.6) {
      await prisma.contact.update({
        where: { id: contact.id },
        data: { category: result.category, confidence: result.confidence },
      });
      classified++;
    } else {
      needsAI.push(contact);
    }
  }

  // Phase 2: AI classification for ambiguous contacts
  if (needsAI.length > 0) {
    const provider = await getAIProvider();
    if (provider) {
      const contactContexts: ContactContext[] = needsAI.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email || undefined,
        company: c.company || undefined,
        role: c.role || undefined,
        category: c.category,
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

      try {
        // Batch in groups of 15
        for (let i = 0; i < contactContexts.length; i += 15) {
          const batch = contactContexts.slice(i, i + 15);
          const results = await provider.classify(batch);
          for (const result of results) {
            if (result.contactId) {
              await prisma.contact.update({
                where: { id: result.contactId },
                data: {
                  category: result.category,
                  industry: result.industry || null,
                  confidence: result.confidence,
                },
              });
              aiClassified++;
              classified++;
            }
          }
        }
      } catch (e) {
        console.error("AI classification error:", e);
      }
    }
  }

  return { classified, aiClassified };
}
