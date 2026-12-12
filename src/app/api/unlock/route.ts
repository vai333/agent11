import { NextResponse } from "next/server";
import { ACCESS_COOKIE, accessToken, safeEqual } from "@/lib/access";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const expected = process.env.AGENT11_ACCESS_CODE;
  if (!expected) return NextResponse.json({ ok: true });
  const { code } = (await req.json().catch(() => ({}))) as { code?: string };
  if (!code || !safeEqual(await accessToken(code.trim()), await accessToken(expected))) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return NextResponse.json({ error: "That code isn't right." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACCESS_COOKIE, await accessToken(expected), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
