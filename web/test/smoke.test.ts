import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import worker from "../src/worker/index";
import type { Env } from "../src/worker/env";

// .dev.vars may enable the bypass locally; tests must not depend on it.
const testEnv = { ...(env as unknown as Env), DEV_AUTH_BYPASS: undefined };

describe("worker gate", () => {
  it("serves /api/health to an authorized dev request", async () => {
    const res = await worker.fetch(
      new Request("http://localhost/api/health"),
      { ...testEnv, DEV_AUTH_BYPASS: "1" },
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  it("refuses API and pages without an Access token", async () => {
    for (const path of ["/api/list", "/api/health", "/"]) {
      const res = await worker.fetch(
        new Request(`https://files.example.com${path}`),
        testEnv,
      );
      expect(res.status).toBe(403);
    }
  });

  it("refuses localhost without the bypass flag", async () => {
    const res = await worker.fetch(new Request("http://localhost/api/list"), testEnv);
    expect(res.status).toBe(403);
  });
});
