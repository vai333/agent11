import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/server/prisma";
import { env } from "@/lib/server/env";
import { applyBolna } from "@/lib/server/calls";
import type { BolnaExecution } from "@/lib/server/bolna";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Bolna POSTs the execution payload here. Auth: a secret token in the URL (?token=...). */
export async function POST(req: Request) {
  const expected = env.bolnaWebhookToken();
  const given = new URL(req.url).searchParams.get("token") ?? "";
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  if (!expected || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ex = (await req.json().catch(() => null)) as BolnaExecution | null;
  const id = ex?.id;
  const task = id ? await prisma.callTask.findUnique({ where: { conversationId: id } }) : null;
  if (task && ex) await applyBolna(task, ex).catch(() => null);
  return NextResponse.json({ received: true });
}
