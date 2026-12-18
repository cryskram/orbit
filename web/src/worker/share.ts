import { fileResponse } from "./api";
import type { Env } from "./env";
import { validKey } from "./keys";

export const MAX_SHARE_HOURS = 72;

const encoder = new TextEncoder();

function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function b64urlDecode(segment: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) throw new Error("bad base64url");
  const b64 = segment.replaceAll("-", "+").replaceAll("_", "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signShare(
  key: string,
  expiresAt: number,
  secret: string,
): Promise<string> {
  const payload = b64urlEncode(
    encoder.encode(JSON.stringify({ k: key, e: expiresAt })),
  );
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${b64urlEncode(new Uint8Array(sig))}`;
}

export async function verifyShare(
  token: string,
  secret: string,
  now: number,
): Promise<string | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts as [string, string];
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      b64urlDecode(sig) as BufferSource,
      encoder.encode(payload),
    );
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(b64urlDecode(payload))) as {
      k?: unknown;
      e?: unknown;
    };
    if (typeof data.k !== "string" || typeof data.e !== "number") return null;
    if (!validKey(data.k)) return null;
    if (!(data.e > now) || data.e > now + MAX_SHARE_HOURS * 3600 + 60) return null;
    return data.k;
  } catch {
    return null;
  }
}

export async function handleShare(request: Request, env: Env): Promise<Response> {
  const invalid = () =>
    new Response("This link has expired or is invalid.", { status: 403 });
  if (request.method !== "GET" && request.method !== "HEAD") return invalid();
  let token: string;
  try {
    token = new URL(request.url).pathname.slice("/s/".length);
  } catch {
    return invalid();
  }
  const now = Math.floor(Date.now() / 1000);
  const key = await verifyShare(token, env.SHARE_SECRET, now);
  if (key === null) return invalid();
  const obj = await env.BUCKET.get(key);
  if (obj === null) {
    return new Response("This file no longer exists.", { status: 404 });
  }
  const res = fileResponse(key, obj);
  res.headers.set("Cache-Control", "private, no-store");
  if (request.method === "HEAD") {
    return new Response(null, { status: res.status, headers: res.headers });
  }
  return res;
}
