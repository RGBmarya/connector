import { prisma } from "@/lib/db";
import Link from "next/link";
import { List } from "lucide-react";
import { CreateListButton } from "@/components/lists/create-list-button";

export const dynamic = "force-dynamic";

export default async function ListsPage() {
  const lists = await prisma.contactList.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { members: true } } },
  });

  // Pre-built auto-list counts
  const [founders, investors, goingCold, recentlyMet] = await Promise.all([
    prisma.contact.count({
      where: {
        category: "professional",
        OR: [{ role: { contains: "founder" } }, { role: { contains: "CEO" } }],
      },
    }),
    prisma.contact.count({
      where: {
        category: "professional",
        OR: [
          { industry: { contains: "venture" } },
          { role: { contains: "investor" } },
          { role: { contains: "partner" } },
        ],
      },
    }),
    prisma.contact.count({
      where: {
        category: "professional",
        interactionCount: { gte: 3 },
        lastContactAt: { lte: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) },
      },
    }),
    prisma.contact.count({
      where: { createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } },
    }),
  ]);

  const autoLists = [
    { name: "Startup Founders", count: founders, filter: "founder" },
    { name: "Investors & VCs", count: investors, filter: "investor" },
    { name: "Going Cold (60+ days)", count: goingCold, filter: "cold" },
    { name: "Recently Met", count: recentlyMet, filter: "recent" },
  ];

  return (
    <div className="p-6 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Lists</h1>
          <p className="text-muted-foreground">Organize your contacts into groups</p>
        </div>
        <CreateListButton />
      </div>

      {/* Auto Lists */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Smart Lists
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {autoLists.map((list) => (
            <Link
              key={list.name}
              href={`/contacts?filter=${list.filter}`}
              className="flex items-center justify-between rounded-xl border bg-card px-5 py-4 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex items-center gap-3">
                <List className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{list.name}</span>
              </div>
              <span className="text-sm text-muted-foreground">{list.count}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Custom Lists */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Custom Lists
        </h2>
        {lists.length === 0 ? (
          <div className="rounded-xl border bg-card p-6 text-center text-muted-foreground">
            No custom lists yet. Create one to organize your contacts.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {lists.map((list) => (
              <div
                key={list.id}
                className="flex items-center justify-between rounded-xl border bg-card px-5 py-4 shadow-sm"
              >
                <div>
                  <p className="font-medium">{list.name}</p>
                  {list.description && (
                    <p className="text-sm text-muted-foreground">{list.description}</p>
                  )}
                </div>
                <span className="text-sm text-muted-foreground">
                  {list._count.members} contacts
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
