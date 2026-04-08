import { NextRequest, NextResponse } from "next/server";
import { getAdapter } from "@/lib/adapters/registry";
import { runSync } from "@/lib/sync/engine";
import { prisma } from "@/lib/db";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ sourceType: string }> }
) {
  const { sourceType } = await params;
  const adapter = getAdapter(sourceType);
  if (!adapter) {
    return NextResponse.json(
      { error: `Unknown source: ${sourceType}` },
      { status: 404 }
    );
  }

  const result = await runSync(adapter);
  return NextResponse.json(result);
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ sourceType: string }> }
) {
  const { sourceType } = await params;
  const lastSync = await prisma.syncLog.findFirst({
    where: { sourceType },
    orderBy: { startedAt: "desc" },
  });

  return NextResponse.json({ lastSync });
}
