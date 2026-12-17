import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { handleApi } from "../src/worker/api";
import type { Env } from "../src/worker/env";

const testEnv = env as unknown as Env;
const BASE = "http://localhost";
const X_ORBIT = { "X-Orbit": "1" };

type ListBody = {
  folders: string[];
  files: { key: string; size: number; uploaded: string; type: string }[];
  cursor?: string;
};

function url(path: string, param: string, value: string): string {
  return `${BASE}${path}?${param}=${encodeURIComponent(value)}`;
}

async function putFile(
  key: string,
  body: string | ReadableStream,
  type = "text/plain",
): Promise<Response> {
  return handleApi(
    new Request(url("/api/file", "key", key), {
      method: "PUT",
      headers: {
        ...X_ORBIT,
        "Content-Type": type,
        ...(typeof body === "string"
          ? { "Content-Length": String(new TextEncoder().encode(body).length) }
          : {}),
      },
      body,
    }),
    testEnv,
  );
}

async function list(prefix = "", cursor?: string): Promise<ListBody> {
  const suffix =
    cursor === undefined ? "" : `&cursor=${encodeURIComponent(cursor)}`;
  const res = await handleApi(
    new Request(`${url("/api/list", "prefix", prefix)}${suffix}`),
    testEnv,
  );
  expect(res.status).toBe(200);
  return (await res.json()) as ListBody;
}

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

describe("file round-trip", () => {
  it("round-trips a key with spaces, #, ?, % and unicode", async () => {
    const key = "dir/a b#?%ü.txt";
    expect((await putFile(key, "hello ü")).status).toBe(201);

    const listed = await list("dir/");
    expect(listed.files.map((f) => f.key)).toEqual([key]);
    expect(listed.files[0]?.size).toBe(new TextEncoder().encode("hello ü").length);
    expect(listed.files[0]?.type).toBe("text/plain");
    expect(typeof listed.files[0]?.uploaded).toBe("string");

    const got = await handleApi(
      new Request(url("/api/file", "key", key)),
      testEnv,
    );
    expect(got.status).toBe(200);
    expect(await got.text()).toBe("hello ü");

    const deleted = await handleApi(
      new Request(url("/api/file", "key", key), {
        method: "DELETE",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    expect(deleted.status).toBe(204);
    expect((await list("dir/")).files).toEqual([]);
  });

  it("rejects a PUT with no Content-Length with 411", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("streamed"));
        controller.close();
      },
    });
    const res = await putFile("streamed.txt", stream);
    expect(res.status).toBe(411);
  });

  it("rejects folder create and delete on the root prefix", async () => {
    for (const method of ["POST", "DELETE"]) {
      const res = await handleApi(
        new Request(url("/api/folder", "prefix", ""), {
          method,
          headers: X_ORBIT,
        }),
        testEnv,
      );
      expect(res.status).toBe(400);
    }
  });

  it("returns 404 for a missing file and 204 deleting a missing file", async () => {
    const got = await handleApi(
      new Request(url("/api/file", "key", "nope.txt")),
      testEnv,
    );
    expect(got.status).toBe(404);

    const deleted = await handleApi(
      new Request(url("/api/file", "key", "nope.txt"), {
        method: "DELETE",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    expect(deleted.status).toBe(204);
  });
});

describe("download headers", () => {
  it("serves html as attachment with nosniff and sandbox CSP", async () => {
    await putFile("x.html", "<script>alert(1)</script>", "text/html");
    const got = await handleApi(
      new Request(url("/api/file", "key", "x.html")),
      testEnv,
    );
    expect(got.headers.get("Content-Type")).toContain("text/html");
    expect(got.headers.get("Content-Disposition")).toBe(
      "attachment; filename*=UTF-8''x.html",
    );
    expect(got.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(got.headers.get("Content-Security-Policy")).toBe("sandbox");
  });

  it("serves svg as attachment but png inline, with RFC 6266 filenames", async () => {
    await putFile("pic.svg", "<svg/>", "image/svg+xml");
    await putFile("my pic ü.png", "pngbytes", "image/png");

    const svg = await handleApi(
      new Request(url("/api/file", "key", "pic.svg")),
      testEnv,
    );
    expect(svg.headers.get("Content-Disposition")).toBe(
      "attachment; filename*=UTF-8''pic.svg",
    );

    const png = await handleApi(
      new Request(url("/api/file", "key", "my pic ü.png")),
      testEnv,
    );
    expect(png.headers.get("Content-Type")).toContain("image/png");
    expect(png.headers.get("Content-Disposition")).toBe(
      `inline; filename*=UTF-8''${encodeURIComponent("my pic ü.png")}`,
    );
    expect(png.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(png.headers.get("Content-Security-Policy")).toBe("sandbox");
  });

  it("defaults Content-Type to application/octet-stream when none was stored", async () => {
    await testEnv.BUCKET.put("raw.bin", "raw");
    const got = await handleApi(
      new Request(url("/api/file", "key", "raw.bin")),
      testEnv,
    );
    expect(got.headers.get("Content-Type")).toContain(
      "application/octet-stream",
    );
    expect(got.headers.get("Content-Disposition")).toBe(
      "attachment; filename*=UTF-8''raw.bin",
    );
  });
});

describe("guards", () => {
  it("rejects mutating calls without X-Orbit: 1 with 403", async () => {
    const put = await handleApi(
      new Request(url("/api/file", "key", "a.txt"), {
        method: "PUT",
        body: "x",
      }),
      testEnv,
    );
    expect(put.status).toBe(403);

    const del = await handleApi(
      new Request(url("/api/file", "key", "a.txt"), { method: "DELETE" }),
      testEnv,
    );
    expect(del.status).toBe(403);

    const post = await handleApi(
      new Request(url("/api/folder", "prefix", "dir/"), { method: "POST" }),
      testEnv,
    );
    expect(post.status).toBe(403);

    const delFolder = await handleApi(
      new Request(url("/api/folder", "prefix", "dir/"), { method: "DELETE" }),
      testEnv,
    );
    expect(delFolder.status).toBe(403);
  });

  it("sends no CORS headers", async () => {
    await putFile("a.txt", "x");
    const listed = await handleApi(
      new Request(url("/api/list", "prefix", "")),
      testEnv,
    );
    expect(listed.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(listed.headers.get("Access-Control-Allow-Methods")).toBeNull();

    const got = await handleApi(
      new Request(url("/api/file", "key", "a.txt")),
      testEnv,
    );
    expect(got.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("rejects invalid keys and prefixes with 400", async () => {
    expect(
      (
        await handleApi(
          new Request(url("/api/file", "key", "../x")),
          testEnv,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleApi(
          new Request(url("/api/file", "key", "../x"), {
            method: "PUT",
            headers: X_ORBIT,
            body: "x",
          }),
          testEnv,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleApi(
          new Request(url("/api/list", "prefix", "../")),
          testEnv,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleApi(
          new Request(url("/api/list", "prefix", "no-slash")),
          testEnv,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleApi(
          new Request(url("/api/folder", "prefix", "no-slash"), {
            method: "POST",
            headers: X_ORBIT,
          }),
          testEnv,
        )
      ).status,
    ).toBe(400);
  });

  it("rejects Content-Length over 104857600 with 413", async () => {
    const res = await handleApi(
      new Request(url("/api/file", "key", "big.bin"), {
        method: "PUT",
        headers: { ...X_ORBIT, "Content-Length": "104857601" },
        body: "x",
      }),
      testEnv,
    );
    expect(res.status).toBe(413);
  });

  it("returns 404 for unknown routes", async () => {
    const res = await handleApi(
      new Request(`${BASE}/api/nope`),
      testEnv,
    );
    expect(res.status).toBe(404);

    const badMethod = await handleApi(
      new Request(`${BASE}/api/list`, { method: "POST", headers: X_ORBIT }),
      testEnv,
    );
    expect(badMethod.status).toBe(404);
  });
});

describe("folders", () => {
  it("creates a folder that appears in the parent, hiding .keep files", async () => {
    const created = await handleApi(
      new Request(url("/api/folder", "prefix", "dir/"), {
        method: "POST",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    expect(created.status).toBe(201);

    const listed = await list("");
    expect(listed.folders).toEqual(["dir/"]);
    expect(listed.files).toEqual([]);

    const inside = await list("dir/");
    expect(inside.folders).toEqual([]);
    expect(inside.files).toEqual([]);
  });

  it("hides a .keep at the root", async () => {
    await testEnv.BUCKET.put(".keep", "");
    const listed = await list("");
    expect(listed.files).toEqual([]);
    expect(listed.folders).toEqual([]);
  });

  it("refuses to delete a non-empty folder with 409 and deletes an empty one with 204", async () => {
    await handleApi(
      new Request(url("/api/folder", "prefix", "dir/"), {
        method: "POST",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    await putFile("dir/a.txt", "x");

    const refused = await handleApi(
      new Request(url("/api/folder", "prefix", "dir/"), {
        method: "DELETE",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    expect(refused.status).toBe(409);

    await handleApi(
      new Request(url("/api/file", "key", "dir/a.txt"), {
        method: "DELETE",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    const removed = await handleApi(
      new Request(url("/api/folder", "prefix", "dir/"), {
        method: "DELETE",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    expect(removed.status).toBe(204);
    expect((await list("")).folders).toEqual([]);
  });

  it("refuses to delete a folder containing only a subfolder", async () => {
    await handleApi(
      new Request(url("/api/folder", "prefix", "dir/sub/"), {
        method: "POST",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    const res = await handleApi(
      new Request(url("/api/folder", "prefix", "dir/"), {
        method: "DELETE",
        headers: X_ORBIT,
      }),
      testEnv,
    );
    expect(res.status).toBe(409);
  });
});

describe("list pagination", () => {
  it("lists more than 1000 files across pages", async () => {
    for (let i = 0; i < 1001; i += 100) {
      await Promise.all(
        Array.from({ length: Math.min(100, 1001 - i) }, (_, j) =>
          testEnv.BUCKET.put(
            `many/f${String(i + j).padStart(4, "0")}.txt`,
            "x",
          ),
        ),
      );
    }

    const first = await list("many/");
    expect(first.files.length).toBeGreaterThan(0);
    expect(first.files.length).toBeLessThan(1001);
    expect(first.cursor).toBeTruthy();

    const keys = first.files.map((f) => f.key);
    let cursor = first.cursor;
    let pages = 1;
    while (cursor !== undefined && pages <= 20) {
      const page = await list("many/", cursor);
      keys.push(...page.files.map((f) => f.key));
      cursor = page.cursor;
      pages += 1;
    }
    expect(cursor).toBeUndefined();
    expect(keys).toHaveLength(1001);
    expect(new Set(keys).size).toBe(1001);
    expect(keys).toContain("many/f1000.txt");
  }, 30000);
});
