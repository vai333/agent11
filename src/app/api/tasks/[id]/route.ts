import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Full detail for one call, including the transcript. Loaded when a card is expanded. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const task = await prisma.callTask.findUnique({
    where: { id },
    select: { id: true, transcriptJson: true, objective: true, firstMessage: true, contact: { select: { name: true } } },
  });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ task });
}
