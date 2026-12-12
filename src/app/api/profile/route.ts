import { NextResponse } from "next/server";
import { prisma, getProfile } from "@/lib/server/prisma";
import { integrationStatus, env } from "@/lib/server/env";
import { ProfileInput } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function payload() {
  const profile = await getProfile();
  return { profile, integrations: integrationStatus(profile), webhookUrl: `${env.appUrl()}/api/webhooks/elevenlabs` };
}

export async function GET() {
  return NextResponse.json(await payload());
}

export async function PUT(req: Request) {
  const parsed = ProfileInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  const d = parsed.data;
  const blank = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() ? v.trim() : null);
  await getProfile();
  await prisma.userProfile.update({
    where: { id: "default_owner" },
    data: { ...d, voiceId: blank(d.voiceId), agentId: blank(d.agentId), phoneNumberId: blank(d.phoneNumberId) },
  });
  return NextResponse.json(await payload());
}
