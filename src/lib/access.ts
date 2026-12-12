/**
 * Optional access lock. When AGENT11_ACCESS_CODE is set (production), the app screens and API need a cookie
 * proving the code was entered. The landing page and provider webhooks stay public.
 * Uses Web Crypto so it runs in both the Edge middleware and Node routes.
 */
export const ACCESS_COOKIE = "a11_access";

export async function accessToken(code: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("agent11-access-v1"));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
