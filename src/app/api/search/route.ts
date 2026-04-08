import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q") || "";
  if (!query.trim()) {
    return NextResponse.json({ contacts: [] });
  }

  const contacts = await prisma.contact.findMany({
    where: {
      OR: [
        { name: { contains: query } },
        { email: { contains: query } },
        { company: { contains: query } },
        { role: { contains: query } },
        { industry: { contains: query } },
        { notes: { contains: query } },
      ],
    },
    orderBy: { interactionCount: "desc" },
    take: 20,
  });

  return NextResponse.json({ contacts });
}
