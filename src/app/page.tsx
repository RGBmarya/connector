import { prisma } from "@/lib/db";
import { Users, Briefcase, MessageSquare, Clock } from "lucide-react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";

async function getStats() {
  const [total, professional, recentInteractions, needsReconnect] =
    await Promise.all([
      prisma.contact.count(),
      prisma.contact.count({ where: { category: "professional" } }),
      prisma.interaction.count({
        where: {
          timestamp: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        },
      }),
      prisma.contact.count({
        where: {
          category: "professional",
          interactionCount: { gte: 3 },
          lastContactAt: {
            lte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          },
        },
      }),
    ]);
  return { total, professional, recentInteractions, needsReconnect };
}

async function getRecentInteractions() {
  return prisma.interaction.findMany({
    take: 10,
    orderBy: { timestamp: "desc" },
    include: { contact: { select: { id: true, name: true, company: true } } },
  });
}

async function getReconnectSuggestions() {
  return prisma.contact.findMany({
    where: {
      category: "professional",
      interactionCount: { gte: 3 },
      lastContactAt: {
        lte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      },
    },
    orderBy: { interactionCount: "desc" },
    take: 3,
  });
}

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [stats, recentInteractions, reconnectSuggestions] = await Promise.all([
    getStats(),
    getRecentInteractions(),
    getReconnectSuggestions(),
  ]);

  const statCards = [
    { label: "Total Contacts", value: stats.total, icon: Users },
    { label: "Professional", value: stats.professional, icon: Briefcase },
    { label: "This Week", value: stats.recentInteractions, icon: MessageSquare },
    { label: "Need Reconnect", value: stats.needsReconnect, icon: Clock },
  ];

  return (
    <div className="p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Overview of your professional network</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => (
          <div key={stat.label} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </div>
            <p className="mt-2 text-3xl font-bold">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Reconnect Suggestions */}
      {reconnectSuggestions.length > 0 && (
        <div>
          <h2 className="mb-3 text-lg font-semibold">Reconnect Suggestions</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {reconnectSuggestions.map((contact) => (
              <Link
                key={contact.id}
                href={`/contacts/${contact.id}`}
                className="rounded-xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {contact.name.split(" ").map((n) => n[0]).join("").slice(0, 2)}
                  </div>
                  <div>
                    <p className="font-medium">{contact.name}</p>
                    {contact.company && (
                      <p className="text-sm text-muted-foreground">{contact.company}</p>
                    )}
                  </div>
                </div>
                {contact.lastContactAt && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Last contact: {formatDistanceToNow(contact.lastContactAt, { addSuffix: true })}
                  </p>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Recent Interactions */}
      <div>
        <h2 className="mb-3 text-lg font-semibold">Recent Interactions</h2>
        {recentInteractions.length === 0 ? (
          <div className="rounded-xl border bg-card p-8 text-center">
            <p className="text-muted-foreground">
              No interactions yet. Connect Gmail or iMessage in{" "}
              <Link href="/settings" className="underline">Settings</Link> to get started.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border bg-card shadow-sm divide-y">
            {recentInteractions.map((interaction) => (
              <Link
                key={interaction.id}
                href={`/contacts/${interaction.contactId}`}
                className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-accent/50"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs">
                  {interaction.direction === "outbound" ? "→" : "←"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{interaction.contact.name}</span>
                    {interaction.contact.company && (
                      <span className="text-xs text-muted-foreground">
                        {interaction.contact.company}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-sm text-muted-foreground">
                    {interaction.subject || interaction.snippet || "Message"}
                  </p>
                </div>
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  {formatDistanceToNow(interaction.timestamp, { addSuffix: true })}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
