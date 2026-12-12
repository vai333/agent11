import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { ContactInput } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const contacts = await prisma.contact.findMany({ orderBy: { createdAt: "asc" }, include: { _count: { select: { callTasks: true } } } });
  return NextResponse.json({ contacts });
}

export async function POST(req: Request) {
  const parsed = ContactInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message, field: parsed.error.issues[0]?.path[0] }, { status: 400 });
  const contact = await prisma.contact.create({ data: parsed.data });
  return NextResponse.json({ contact });
}
