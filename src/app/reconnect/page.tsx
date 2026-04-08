import { prisma } from "@/lib/db";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Clock } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ReconnectPage() {
  const staleContacts = await prisma.contact.findMany({
    where: {
      category: "professional",
      interactionCount: { gte: 2 },
      lastContactAt: {
        lte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      },
    },
    orderBy: { interactionCount: "desc" },
    take: 50,
    include: {
      interactions: {
        orderBy: { timestamp: "desc" },
        take: 1,
        select: { subject: true, snippet: true },
      },
    },
  });

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Reconnect</h1>
        <p className="text-muted-foreground">
          Professional contacts you haven&apos;t talked to in 30+ days, sorted by relationship strength
        </p>
      </div>

      {staleContacts.length === 0 ? (
        <div className="rounded-xl border bg-card p-8 text-center">
          <Clock className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-muted-foreground">
            No reconnect suggestions yet. Sync your data sources and classify contacts to see suggestions here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {staleContacts.map((contact) => {
            const daysSince = contact.lastContactAt
              ? Math.floor((Date.now() - contact.lastContactAt.getTime()) / (1000 * 60 * 60 * 24))
              : null;
            const lastTopic =
              contact.interactions[0]?.subject ||
              contact.interactions[0]?.snippet?.slice(0, 60) ||
              null;

            return (
              <Link
                key={contact.id}
                href={`/contacts/${contact.id}`}
                className="rounded-xl border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {contact.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{contact.name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {[contact.role, contact.company].filter(Boolean).join(" at ")}
                    </p>
                  </div>
                </div>
                <div className="mt-3 space-y-1 text-sm">
                  {daysSince !== null && (
                    <p className="text-orange-600 font-medium">
                      {daysSince} days since last contact
                    </p>
                  )}
                  <p className="text-muted-foreground">
                    {contact.interactionCount} total interactions
                  </p>
                  {lastTopic && (
                    <p className="truncate text-xs text-muted-foreground">
                      Last: {lastTopic}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
