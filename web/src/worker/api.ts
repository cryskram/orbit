import type { Env } from "./env";
import { validKey, validPrefix } from "./keys";
import { MAX_SHARE_HOURS, signShare } from "./share";

const MAX_UPLOAD_BYTES = 104857600;
const INLINE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

function isKeep(key: string): boolean {
  return key === ".keep" || key.endsWith("/.keep");
}

export function fileResponse(key: string, obj: R2ObjectBody): Response {
  const type = obj.httpMetadata?.contentType ?? "application/octet-stream";
  const base = key.slice(key.lastIndexOf("/") + 1);
  const disposition = INLINE_TYPES.has(type) ? "inline" : "attachment";
  return new Response(obj.body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition":
        `${disposition}; filename*=UTF-8''${encodeURIComponent(base)}`,
      "Content-Length": String(obj.size),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}

function requireOrbit(request: Request): Response | null {
  return request.headers.get("X-Orbit") === "1"
    ? null
    : new Response(null, { status: 403 });
}

export async function handleApi(
  request: Request,
  env: Env,
): Promise<Response> {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return new Response(null, { status: 400 });
  }
  const params = url.searchParams;

  if (url.pathname === "/api/list" && request.method === "GET") {
    const prefix = params.get("prefix") ?? "";
    if (!validPrefix(prefix)) {
      return new Response(null, { status: 400 });
    }
    const cursor = params.get("cursor") ?? undefined;
    const page = await env.BUCKET.list({
      prefix,
      delimiter: "/",
      cursor,
      limit: 1000,
      include: ["httpMetadata"],
    });
    const body: {
      folders: string[];
      files: { key: string; size: number; uploaded: string; type: string }[];
      cursor?: string;
    } = {
      folders: page.delimitedPrefixes,
      files: page.objects
        .filter((obj) => !isKeep(obj.key))
        .map((obj) => ({
          key: obj.key,
          size: obj.size,
          uploaded: obj.uploaded.toISOString(),
          type: obj.httpMetadata?.contentType ?? "application/octet-stream",
        })),
    };
    if (page.truncated) {
      body.cursor = page.cursor;
    }
    return Response.json(body);
  }

  if (url.pathname === "/api/file") {
    if (request.method === "PUT") {
      const denied = requireOrbit(request);
      if (denied) return denied;
      const key = params.get("key") ?? "";
      if (!validKey(key)) {
        return new Response(null, { status: 400 });
      }
      const length = Number(request.headers.get("Content-Length") ?? NaN);
      if (!Number.isSafeInteger(length) || length < 0) {
        return new Response(null, { status: 411 });
      }
      if (length > MAX_UPLOAD_BYTES) {
        return new Response(null, { status: 413 });
      }
      const contentType =
        request.headers.get("Content-Type") ?? "application/octet-stream";
      await env.BUCKET.put(key, request.body ?? "", {
        httpMetadata: { contentType },
      });
      return new Response(null, { status: 201 });
    }

    if (request.method === "GET") {
      const key = params.get("key") ?? "";
      if (!validKey(key)) {
        return new Response(null, { status: 400 });
      }
      const obj = await env.BUCKET.get(key);
      if (obj === null) {
        return new Response(null, { status: 404 });
      }
      return fileResponse(key, obj);
    }

    if (request.method === "DELETE") {
      const denied = requireOrbit(request);
      if (denied) return denied;
      const key = params.get("key") ?? "";
      if (!validKey(key)) {
        return new Response(null, { status: 400 });
      }
      await env.BUCKET.delete(key);
      return new Response(null, { status: 204 });
    }

    return new Response(null, { status: 404 });
  }

  if (url.pathname === "/api/folder") {
    if (request.method === "POST") {
      const denied = requireOrbit(request);
      if (denied) return denied;
      const prefix = params.get("prefix") ?? "";
      if (prefix === "" || !validPrefix(prefix)) {
        return new Response(null, { status: 400 });
      }
      await env.BUCKET.put(`${prefix}.keep`, "");
      return new Response(null, { status: 201 });
    }

    if (request.method === "DELETE") {
      const denied = requireOrbit(request);
      if (denied) return denied;
      const prefix = params.get("prefix") ?? "";
      if (prefix === "" || !validPrefix(prefix)) {
        return new Response(null, { status: 400 });
      }
      const keepKey = `${prefix}.keep`;
      let cursor: string | undefined;
      do {
        const page = await env.BUCKET.list({
          prefix,
          cursor,
          limit: 1000,
        });
        if (page.objects.some((obj) => obj.key !== keepKey)) {
          return new Response(null, { status: 409 });
        }
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor !== undefined);
      await env.BUCKET.delete(keepKey);
      return new Response(null, { status: 204 });
    }

    return new Response(null, { status: 404 });
  }

  if (url.pathname === "/api/share" && request.method === "POST") {
    const denied = requireOrbit(request);
    if (denied) return denied;
    const key = params.get("key") ?? "";
    if (!validKey(key)) {
      return new Response(null, { status: 400 });
    }
    const rawHours = params.get("hours") ?? "";
    if (!/^\d+$/.test(rawHours)) {
      return new Response(null, { status: 400 });
    }
    const hours = Number(rawHours);
    if (!Number.isInteger(hours) || hours < 1 || hours > MAX_SHARE_HOURS) {
      return new Response(null, { status: 400 });
    }
    const obj = await env.BUCKET.get(key);
    if (obj === null) {
      return new Response(null, { status: 404 });
    }
    const expiresAt = Math.floor(Date.now() / 1000) + hours * 3600;
    const token = await signShare(key, expiresAt, env.SHARE_SECRET);
    return Response.json(
      {
        url: `${new URL(request.url).origin}/s/${token}`,
        expires: new Date(expiresAt * 1000).toISOString(),
      },
      { status: 201 },
    );
  }

  return new Response(null, { status: 404 });
}
