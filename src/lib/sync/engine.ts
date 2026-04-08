import { prisma } from "@/lib/db";
import type { DataSourceAdapter, RawContact, RawInteraction } from "@/lib/adapters/types";

/** Normalize email for deduplication */
function normalizeEmail(email: string): string {
  let [local, domain] = email.toLowerCase().trim().split("@");
  if (!domain) return email.toLowerCase().trim();
  // Strip dots for Gmail
  if (domain === "gmail.com" || domain === "googlemail.com") {
    local = local.replace(/\./g, "");
    domain = "gmail.com";
  }
  // Strip + aliases
  const plusIdx = local.indexOf("+");
  if (plusIdx > 0) local = local.substring(0, plusIdx);
  return `${local}@${domain}`;
}

/** Normalize phone number */
function normalizePhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  // Add US country code if 10 digits
  if (digits.length === 10) return `+1${digits}`;
  if (digits.startsWith("+")) return digits;
  return `+${digits}`;
}

/** Find or create a contact from raw data, returns contact ID */
async function upsertContact(
  raw: RawContact,
  sourceType: string
): Promise<string> {
  const normalizedEmail = raw.email ? normalizeEmail(raw.email) : undefined;
  const normalizedPhone = raw.phone ? normalizePhone(raw.phone) : undefined;

  // Try to find existing contact by source identifier
  const existingSource = await prisma.contactSource.findUnique({
    where: {
      sourceType_sourceIdentifier: {
        sourceType,
        sourceIdentifier: raw.identifier,
      },
    },
    include: { contact: true },
  });

  if (existingSource) {
    // Update contact if we have new info
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (raw.name && !existingSource.contact.name) updates.name = raw.name;
    if (normalizedEmail && !existingSource.contact.email) updates.email = normalizedEmail;
    if (normalizedPhone && !existingSource.contact.phone) updates.phone = normalizedPhone;
    if (raw.metadata?.company && !existingSource.contact.company)
      updates.company = raw.metadata.company as string;
    if (raw.metadata?.role && !existingSource.contact.role)
      updates.role = raw.metadata.role as string;

    if (Object.keys(updates).length > 1) {
      await prisma.contact.update({
        where: { id: existingSource.contactId },
        data: updates,
      });
    }
    return existingSource.contactId;
  }

  // Try to find by normalized email
  if (normalizedEmail) {
    const byEmail = await prisma.contact.findFirst({
      where: { email: normalizedEmail },
    });
    if (byEmail) {
      await prisma.contactSource.create({
        data: {
          contactId: byEmail.id,
          sourceType,
          sourceIdentifier: raw.identifier,
          metadata: raw.metadata ? JSON.stringify(raw.metadata) : null,
        },
      });
      return byEmail.id;
    }
  }

  // Try to find by normalized phone
  if (normalizedPhone) {
    const byPhone = await prisma.contact.findFirst({
      where: { phone: normalizedPhone },
    });
    if (byPhone) {
      await prisma.contactSource.create({
        data: {
          contactId: byPhone.id,
          sourceType,
          sourceIdentifier: raw.identifier,
          metadata: raw.metadata ? JSON.stringify(raw.metadata) : null,
        },
      });
      return byPhone.id;
    }
  }

  // Create new contact
  const contact = await prisma.contact.create({
    data: {
      name: raw.name || normalizedEmail || normalizedPhone || raw.identifier,
      email: normalizedEmail,
      phone: normalizedPhone,
      company: (raw.metadata?.company as string) || null,
      role: (raw.metadata?.role as string) || null,
      sources: {
        create: {
          sourceType,
          sourceIdentifier: raw.identifier,
          metadata: raw.metadata ? JSON.stringify(raw.metadata) : null,
        },
      },
    },
  });

  return contact.id;
}

/** Insert an interaction, skipping duplicates */
async function insertInteraction(
  raw: RawInteraction,
  contactId: string,
  sourceType: string
): Promise<boolean> {
  // Check for duplicate
  if (raw.sourceMessageId) {
    const existing = await prisma.interaction.findUnique({
      where: {
        sourceType_sourceMessageId: {
          sourceType,
          sourceMessageId: raw.sourceMessageId,
        },
      },
    });
    if (existing) return false;
  }

  await prisma.interaction.create({
    data: {
      contactId,
      sourceType,
      sourceMessageId: raw.sourceMessageId,
      direction: raw.direction,
      subject: raw.subject || null,
      snippet: raw.snippet,
      timestamp: new Date(raw.timestamp),
      metadata: raw.metadata ? JSON.stringify(raw.metadata) : null,
    },
  });

  return true;
}

/** Update contact aggregate stats */
async function updateContactStats(contactId: string): Promise<void> {
  const stats = await prisma.interaction.aggregate({
    where: { contactId },
    _count: true,
    _max: { timestamp: true },
  });

  await prisma.contact.update({
    where: { id: contactId },
    data: {
      interactionCount: stats._count,
      lastContactAt: stats._max.timestamp,
    },
  });
}

/** Run a full sync for a given adapter */
export async function runSync(adapter: DataSourceAdapter): Promise<{
  contactsFound: number;
  interactionsFound: number;
  error?: string;
}> {
  // Get the last watermark
  const lastSync = await prisma.syncLog.findFirst({
    where: { sourceType: adapter.id, status: "completed" },
    orderBy: { startedAt: "desc" },
  });

  // Create sync log entry
  const syncLog = await prisma.syncLog.create({
    data: { sourceType: adapter.id, status: "running" },
  });

  try {
    const result = await adapter.sync(lastSync?.watermark || undefined);

    // Build a map of identifier -> contactId
    const contactMap = new Map<string, string>();

    // Upsert contacts
    for (const raw of result.contacts) {
      const contactId = await upsertContact(raw, adapter.id);
      contactMap.set(raw.identifier, contactId);
    }

    // Insert interactions
    let interactionsCreated = 0;
    const touchedContacts = new Set<string>();

    for (const raw of result.interactions) {
      const contactId = contactMap.get(raw.contactIdentifier);
      if (!contactId) continue;

      const created = await insertInteraction(raw, contactId, adapter.id);
      if (created) {
        interactionsCreated++;
        touchedContacts.add(contactId);
      }
    }

    // Update stats for all touched contacts
    for (const contactId of touchedContacts) {
      await updateContactStats(contactId);
    }

    // Update sync log
    await prisma.syncLog.update({
      where: { id: syncLog.id },
      data: {
        status: "completed",
        completedAt: new Date(),
        contactsFound: result.contacts.length,
        interactionsFound: interactionsCreated,
        watermark: result.nextWatermark,
      },
    });

    return {
      contactsFound: result.contacts.length,
      interactionsFound: interactionsCreated,
    };
  } catch (e) {
    const errorMsg = e instanceof Error ? e.message : "Unknown error";
    await prisma.syncLog.update({
      where: { id: syncLog.id },
      data: { status: "error", completedAt: new Date(), error: errorMsg },
    });
    return { contactsFound: 0, interactionsFound: 0, error: errorMsg };
  }
}
