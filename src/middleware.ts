import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessToken, safeEqual } from "@/lib/access";

export async function middleware(req: NextRequest) {
  const code = process.env.AGENT11_ACCESS_CODE;
  if (!code) return NextResponse.next(); // lock is off (local development)

  const cookie = req.cookies.get(ACCESS_COOKIE)?.value ?? "";
  if (cookie && safeEqual(cookie, await accessToken(code))) return NextResponse.next();

  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Locked. Enter the access code first." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/unlock";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

// Protected: the app screens and its API. Public: landing page, /unlock, /api/unlock, provider webhooks, static files.
export const config = {
  matcher: ["/command/:path*", "/briefings/:path*", "/insights/:path*", "/contacts/:path*", "/setup/:path*", "/api/((?!webhooks|unlock).*)"],
};
