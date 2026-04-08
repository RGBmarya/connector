import type { ContactContext, NetworkContext } from "./provider";

export function buildSystemPrompt(context: NetworkContext): string {
  const contactSummaries = context.relevantContacts
    .map((c) => {
      let line = `- ${c.name}`;
      if (c.company) line += ` (${c.role || ""}${c.role && c.company ? " at " : ""}${c.company})`;
      if (c.email) line += ` <${c.email}>`;
      if (c.category !== "unknown") line += ` [${c.category}]`;
      if (c.industry) line += ` [${c.industry}]`;
      line += ` | ${c.interactionCount} interactions`;
      if (c.lastContactAt) line += ` | last: ${c.lastContactAt}`;
      if (c.recentInteractions?.length) {
        line += "\n  Recent:";
        for (const i of c.recentInteractions.slice(0, 3)) {
          line += `\n    ${i.direction === "outbound" ? "You ->" : "<-"} ${i.subject || i.snippet?.slice(0, 80) || "message"} (${i.timestamp}, ${i.sourceType})`;
        }
      }
      return line;
    })
    .join("\n");

  return `You are Connector, an AI navigator for a professional network. You have access to the user's contact database and interaction history.

NETWORK STATS:
- Total contacts: ${context.totalContacts}
- Professional contacts: ${context.professionalContacts}

RELEVANT CONTACTS:
${contactSummaries || "No contacts loaded yet."}

INSTRUCTIONS:
- Answer questions about the user's network with specific names, companies, and details.
- When referencing a contact, use their full name so the UI can link to their profile.
- Be concise but specific. Give actionable recommendations.
- For "who is hiring" or similar questions, look at contact companies, roles, and recent interaction topics.
- For "warm intro" requests, identify contacts who could make introductions based on shared connections or companies.
- For "reconnect" questions, look at contacts with many past interactions but no recent ones.
- If you don't have enough data to answer confidently, say so and suggest what data sources might help.`;
}

export function buildClassifyPrompt(contacts: ContactContext[]): string {
  const contactDescriptions = contacts
    .map((c, i) => {
      let desc = `${i + 1}. Name: ${c.name}`;
      if (c.email) desc += ` | Email: ${c.email}`;
      if (c.company) desc += ` | Company: ${c.company}`;
      if (c.role) desc += ` | Role: ${c.role}`;
      desc += ` | Interactions: ${c.interactionCount}`;
      if (c.recentInteractions?.length) {
        desc += ` | Recent subjects: ${c.recentInteractions
          .slice(0, 5)
          .map((i) => i.subject || i.snippet?.slice(0, 50))
          .filter(Boolean)
          .join("; ")}`;
      }
      return desc;
    })
    .join("\n");

  return `Classify each contact as one of: "professional" (work/business/startup/tech), "personal" (friends/family), or "unknown".
Also infer their industry if professional (e.g., "startup", "venture capital", "tech", "finance", "media", "healthcare", etc.).
Provide a confidence score from 0.0 to 1.0.

CONTACTS:
${contactDescriptions}

Respond with ONLY a JSON array, no other text:
[{"contactId": "<id>", "category": "professional|personal|unknown", "industry": "<industry or null>", "confidence": 0.0-1.0}]`;
}

export function parseClassifications(
  text: string,
  contacts: ContactContext[]
): { contactId: string; category: string; industry?: string; confidence: number }[] {
  try {
    // Extract JSON from response (might be wrapped in markdown code blocks)
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];
    const parsed = JSON.parse(jsonMatch[0]);

    // Map back contact IDs (AI might use indices)
    return parsed.map(
      (
        item: { contactId?: string; category: string; industry?: string; confidence: number },
        idx: number
      ) => ({
        contactId: item.contactId || contacts[idx]?.id || "",
        category: item.category || "unknown",
        industry: item.industry || undefined,
        confidence: item.confidence || 0.5,
      })
    );
  } catch {
    return [];
  }
}
