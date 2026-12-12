import { NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { env } from "@/lib/server/env";
import { verifyWebhook, type XiConversation } from "@/lib/server/elevenlabs";
import { applyConversation } from "@/lib/server/calls";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const raw = await req.text();
  const secret = env.webhookSecret();
  if (!secret || !verifyWebhook(raw, req.headers.get("elevenlabs-signature"), secret))
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });

  let evt: { type?: string; data?: XiConversation & { failure_reason?: string; metadata?: { body?: { error_reason?: string } } } };
  try {
    evt = JSON.parse(raw);
  } catch {
    return NextResponse.json({ received: true });
  }
  const convId = evt.data?.conversation_id;
  const task = convId ? await prisma.callTask.findUnique({ where: { conversationId: convId } }) : null;
  if (!task) return NextResponse.json({ received: true });

  if (evt.type === "post_call_transcription" && task.status !== "COMPLETED") {
    await applyConversation(task, evt.data!).catch(() => null);
  } else if (evt.type === "call_initiation_failure") {
    const reason = evt.data?.failure_reason || evt.data?.metadata?.body?.error_reason || "Call could not be placed";
    await prisma.callTask.update({
      where: { id: task.id },
      data: { status: /no.?answer|busy|voicemail/i.test(reason) ? "NO_ANSWER" : "FAILED", errorMessage: reason },
    });
  }
  return NextResponse.json({ received: true });
}
