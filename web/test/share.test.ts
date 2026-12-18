import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi } from "../src/worker/api";
import type { Env } from "../src/worker/env";
import worker from "../src/worker/index";
import { MAX_SHARE_HOURS, signShare, verifyShare } from "../src/worker/share";

const SECRET = "test-share-secret";
const BASE = "http://localhost";
const X_ORBIT = { "X-Orbit": "1" };
const testEnv = {
  ...(env as unknown as Env),
  SHARE_SECRET: SECRET,
  DEV_AUTH_BYPASS: undefined,
};

async function clearBucket(): Promise<void> {
  let cursor: string | undefined;
  do {
    const page = await testEnv.BUCKET.list({ limit: 1000, cursor });
    if (page.objects.length > 0) {
      await testEnv.BUCKET.delete(page.objects.map((o) => o.key));
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor !== undefined);
}

beforeEach(clearBucket);

function flip(segment: string): string {
  const c = segment[0] === "A" ? "B" : "A";
  return c + segment.slice(1);
}

describe("sign/verify roundtrip", () => {
  it("round-trips a key with unicode and spaces", async () => {
    const now = Math.floor(Date.now() / 1000);
    const key = "dir/a b ü.txt";
    const token = await signShare(key, now + 3600, SECRET);
    expect(token.split(".")).toHaveLength(2);
    await expect(verifyShare(token, SECRET, now)).resolves.toBe(key);
  });

  it("accepts expiry exactly at the cap plus 60s grace", async () => {
    const now = 1_700_000_000;
    const token = await signShare("a.txt", now + MAX_SHARE_HOURS * 3600 + 60, SECRET);
    await expect(verifyShare(token, SECRET, now)).resolves.toBe("a.txt");
  });
});

describe("verifyShare rejects", () => {
  const now = 1_700_000_000;
  const sign = (key = "a.txt", exp = now + 3600, secret = SECRET) =>
    signShare(key, exp, secret);

  it("tampered payload", async () => {
    const [p, s] = (await sign()).split(".") as [string, string];
    await expect(verifyShare(`${flip(p)}.${s}`, SECRET, now)).resolves.toBeNull();
  });

  it("tampered signature", async () => {
    const [p, s] = (await sign()).split(".") as [string, string];
    await expect(verifyShare(`${p}.${flip(s)}`, SECRET, now)).resolves.toBeNull();
  });

  it("wrong secret", async () => {
    const token = await sign("a.txt", now + 3600, "other-secret");
    await expect(verifyShare(token, SECRET, now)).resolves.toBeNull();
  });

  it("expired", async () => {
    await expect(verifyShare(await sign("a.txt", now - 1), SECRET, now)).resolves.toBeNull();
    await expect(verifyShare(await sign("a.txt", now), SECRET, now)).resolves.toBeNull();
  });

  it("expiry too far in the future (now + 73h)", async () => {
    const token = await sign("a.txt", now + 73 * 3600);
    await expect(verifyShare(token, SECRET, now)).resolves.toBeNull();
  });

  it("invalid key in a correctly signed token", async () => {
    const token = await sign("../a.txt");
    await expect(verifyShare(token, SECRET, now)).resolves.toBeNull();
  });

  it.each(["", "a", "a.b.c", "!!!.@@@", ".", "a."])("malformed token %j → null, never throws", async (token) => {
    await expect(verifyShare(token, SECRET, now)).resolves.toBeNull();
  });
});

describe("POST /api/share", () => {
  async function postShare(query: string, headers: Record<string, string> = X_ORBIT) {
    return handleApi(
      new Request(`${BASE}/api/share?${query}`, { method: "POST", headers }),
      testEnv,
    );
  }

  it("rejects hours 0, 73, 1.5, abc and missing with 400", async () => {
    await testEnv.BUCKET.put("a.txt", "hi");
    for (const hours of ["0", "73", "1.5", "abc"]) {
      const res = await postShare(`key=a.txt&hours=${hours}`);
      expect(res.status, `hours=${hours}`).toBe(400);
    }
    expect((await postShare("key=a.txt")).status).toBe(400);
  });

  it("rejects invalid key with 400", async () => {
    const res = await postShare(`key=${encodeURIComponent("../x")}&hours=1`);
    expect(res.status).toBe(400);
  });

  it("requires X-Orbit with 403", async () => {
    await testEnv.BUCKET.put("a.txt", "hi");
    const res = await postShare("key=a.txt&hours=1", {});
    expect(res.status).toBe(403);
  });

  it("missing file → 404", async () => {
    const res = await postShare("key=nope.txt&hours=1");
    expect(res.status).toBe(404);
  });

  it("ok → 201 with localhost /s/ url and ISO expiry", async () => {
    await testEnv.BUCKET.put("a.txt", "hi");
    const before = Date.now();
    const res = await postShare("key=a.txt&hours=2");
    expect(res.status).toBe(201);
    const body = (await res.json()) as { url: string; expires: string };
    expect(body.url.startsWith("http://localhost/s/")).toBe(true);
    const exp = Date.parse(body.expires);
    expect(exp).toBeGreaterThanOrEqual(before + 2 * 3600 * 1000 - 5000);
    expect(exp).toBeLessThanOrEqual(Date.now() + 2 * 3600 * 1000 + 5000);
  });
});

describe("GET /s/<token> via worker (no auth)", () => {
  async function makeShare(key: string, body: string, type: string, hours = 1) {
    await testEnv.BUCKET.put(key, body, { httpMetadata: { contentType: type } });
    const res = await handleApi(
      new Request(`${BASE}/api/share?key=${encodeURIComponent(key)}&hours=${hours}`, {
        method: "POST",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    expect(res.status).toBe(201);
    return ((await res.json()) as { url: string }).url;
  }

  it("serves same bytes without auth, html as attachment + nosniff + sandbox + no-store", async () => {
    const url = await makeShare("x.html", "<script>alert(1)</script>", "text/html");
    const res = await worker.fetch(new Request(url), testEnv);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<script>alert(1)</script>");
    expect(res.headers.get("Content-Disposition")).toBe(
      "attachment; filename*=UTF-8''x.html",
    );
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Security-Policy")).toBe("sandbox");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("supports HEAD with headers and no body", async () => {
    const url = await makeShare("a.txt", "hello", "text/plain");
    const res = await worker.fetch(new Request(url, { method: "HEAD" }), testEnv);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Length")).toBe("5");
    expect(await res.text()).toBe("");
  });

  it("deleted object → 404 with plain-text body", async () => {
    const url = await makeShare("gone.txt", "bye", "text/plain");
    await testEnv.BUCKET.delete("gone.txt");
    const res = await worker.fetch(new Request(url), testEnv);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("This file no longer exists.");
  });

  it("expired token → 403 with plain-text body", async () => {
    await testEnv.BUCKET.put("a.txt", "hi");
    const token = await signShare("a.txt", Math.floor(Date.now() / 1000) - 10, SECRET);
    const res = await worker.fetch(new Request(`${BASE}/s/${token}`), testEnv);
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("This link has expired or is invalid.");
  });

  it("invalid token → 403", async () => {
    const res = await worker.fetch(new Request(`${BASE}/s/not-a-token`), testEnv);
    expect(res.status).toBe(403);
    expect(await res.text()).toBe("This link has expired or is invalid.");
  });

  it("/s/ paths never reach other routes (/s/x/../api/list → 403)", async () => {
    const res = await worker.fetch(
      new Request(`${BASE}/s/x/../api/list`),
      testEnv,
    );
    expect(res.status).toBe(403);
  });
});
