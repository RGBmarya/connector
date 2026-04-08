import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(req: NextRequest) {
  const body = await req.json();
  const list = await prisma.contactList.create({
    data: {
      name: body.name,
      description: body.description || null,
      rules: body.rules ? JSON.stringify(body.rules) : null,
      isAuto: body.isAuto || false,
    },
  });
  return NextResponse.json(list, { status: 201 });
}
