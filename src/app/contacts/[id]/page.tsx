import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import { formatDistanceToNow, format } from "date-fns";
import Link from "next/link";
import { ArrowLeft, Mail, Phone, MapPin, Building2, Briefcase } from "lucide-react";
import { ContactActions } from "@/components/contacts/contact-actions";

export const dynamic = "force-dynamic";

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const contact = await prisma.contact.findUnique({
    where: { id },
    include: {
      sources: true,
      interactions: {
        orderBy: { timestamp: "desc" },
        take: 100,
      },
    },
  });

  if (!contact) notFound();

  // Group interactions by month
  const interactionsByMonth = new Map<string, typeof contact.interactions>();
  for (const interaction of contact.interactions) {
    const monthKey = format(interaction.timestamp, "MMMM yyyy");
    const existing = interactionsByMonth.get(monthKey) || [];
    existing.push(interaction);
    interactionsByMonth.set(monthKey, existing);
  }

  return (
    <div className="p-6 space-y-6">
      <Link
        href="/contacts"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Contacts
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main info */}
        <div className="lg:col-span-2 space-y-6">
          {/* Header */}
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-xl font-bold text-primary">
                {contact.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
              </div>
              <div className="flex-1">
                <h1 className="text-2xl font-bold">{contact.name}</h1>
                {(contact.role || contact.company) && (
                  <p className="text-muted-foreground">
                    {[contact.role, contact.company].filter(Boolean).join(" at ")}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {contact.category !== "unknown" && (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      contact.category === "professional"
                        ? "bg-blue-100 text-blue-700"
                        : "bg-green-100 text-green-700"
                    }`}>
                      {contact.category}
                    </span>
                  )}
                  {contact.industry && (
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                      {contact.industry}
                    </span>
                  )}
                  {[...new Set(contact.sources.map((s) => s.sourceType))].map((src) => (
                    <span key={src} className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground">
                      {src}
                    </span>
                  ))}
                </div>
              </div>
              <ContactActions contactId={contact.id} currentCategory={contact.category} />
            </div>

            <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              {contact.email && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-4 w-4" />
                  <span>{contact.email}</span>
                </div>
              )}
              {contact.phone && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-4 w-4" />
                  <span>{contact.phone}</span>
                </div>
              )}
              {contact.company && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Building2 className="h-4 w-4" />
                  <span>{contact.company}</span>
                </div>
              )}
              {contact.location && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="h-4 w-4" />
                  <span>{contact.location}</span>
                </div>
              )}
            </div>
          </div>

          {/* Interaction Timeline */}
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold">
              Interaction Timeline ({contact.interactions.length})
            </h2>
            {contact.interactions.length === 0 ? (
              <p className="text-muted-foreground">No interactions recorded yet.</p>
            ) : (
              <div className="space-y-6">
                {[...interactionsByMonth.entries()].map(([month, interactions]) => (
                  <div key={month}>
                    <h3 className="mb-2 text-sm font-medium text-muted-foreground">{month}</h3>
                    <div className="space-y-2">
                      {interactions.map((interaction) => (
                        <div
                          key={interaction.id}
                          className="flex items-start gap-3 rounded-lg border p-3"
                        >
                          <div className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                            interaction.direction === "outbound"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-green-100 text-green-700"
                          }`}>
                            {interaction.direction === "outbound" ? "→" : "←"}
                          </div>
                          <div className="min-w-0 flex-1">
                            {interaction.subject && (
                              <p className="font-medium text-sm">{interaction.subject}</p>
                            )}
                            {interaction.snippet && (
                              <p className="text-sm text-muted-foreground line-clamp-2">
                                {interaction.snippet}
                              </p>
                            )}
                            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="rounded bg-muted px-1.5 py-0.5">
                                {interaction.sourceType}
                              </span>
                              <span>
                                {format(interaction.timestamp, "MMM d, h:mm a")}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <h3 className="mb-3 text-sm font-semibold">Relationship Stats</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Interactions</span>
                <span className="font-medium">{contact.interactionCount}</span>
              </div>
              {contact.lastContactAt && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Contact</span>
                  <span className="font-medium">
                    {formatDistanceToNow(contact.lastContactAt, { addSuffix: true })}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">First Seen</span>
                <span className="font-medium">
                  {format(contact.createdAt, "MMM d, yyyy")}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sources</span>
                <span className="font-medium">
                  {[...new Set(contact.sources.map((s) => s.sourceType))].join(", ") || "Manual"}
                </span>
              </div>
            </div>
          </div>

          {contact.notes && (
            <div className="rounded-xl border bg-card p-5 shadow-sm">
              <h3 className="mb-2 text-sm font-semibold">Notes</h3>
              <p className="whitespace-pre-wrap text-sm text-muted-foreground">{contact.notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
