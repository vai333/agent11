import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { ContactInput } from "@/lib/validators";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = ContactInput.partial().safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message, field: parsed.error.issues[0]?.path[0] }, { status: 400 });
  try {
    const contact = await prisma.contact.update({ where: { id }, data: parsed.data });
    return NextResponse.json({ contact });
  } catch {
    return NextResponse.json({ error: "Contact not found" }, { status: 404 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await prisma.contact.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
