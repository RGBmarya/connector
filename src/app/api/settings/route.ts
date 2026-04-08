import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAvailableAdapters } from "@/lib/adapters/registry";

export async function GET() {
  const adapters = getAvailableAdapters().map((a) => ({
    id: a.id,
    name: a.name,
    icon: a.icon,
    description: a.description,
    authType: a.authType,
    setupInstructions: a.setupInstructions,
    platform: a.platform,
  }));

  const aiConfigSetting = await prisma.setting.findUnique({
    where: { key: "ai_config" },
  });
  const aiConfig = aiConfigSetting ? JSON.parse(aiConfigSetting.value) : null;

  return NextResponse.json({ adapters, aiConfig });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { key, value } = body;

  await prisma.setting.upsert({
    where: { key },
    update: { value: JSON.stringify(value) },
    create: { key, value: JSON.stringify(value) },
  });

  return NextResponse.json({ ok: true });
}
