import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from "jose";
import { describe, expect, it } from "vitest";
import { authorize } from "../src/worker/auth";
import type { Env } from "../src/worker/env";

const TEAM = "test.cloudflareaccess.com";
const AUD = "my-aud";

function env(patch: Partial<Env> = {}): Env {
  return {
    ACCESS_AUD: AUD,
    ACCESS_TEAM_DOMAIN: TEAM,
    ...patch,
  } as Env;
}

async function keys() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "test-key";
  return { privateKey, jwks: createLocalJWKSet({ keys: [jwk] }) };
}

async function sign(
  privateKey: CryptoKey,
  claims: Record<string, unknown> = { email: "a@example.com" },
  opts: { iss?: string; aud?: string; exp?: number } = {},
) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(opts.iss ?? `https://${TEAM}`)
    .setAudience(opts.aud ?? AUD)
    .setExpirationTime(opts.exp ?? Math.floor(Date.now() / 1000) + 3600)
    .sign(privateKey);
}

function request(token?: string, url = "https://files.example.com/") {
  return new Request(
    url,
    token ? { headers: { "Cf-Access-Jwt-Assertion": token } } : undefined,
  );
}

describe("authorize", () => {
  it("valid token → email", async () => {
    const { privateKey, jwks } = await keys();
    const token = await sign(privateKey);
    await expect(authorize(request(token), env(), jwks)).resolves.toEqual({
      email: "a@example.com",
    });
  });

  it("wrong aud → null", async () => {
    const { privateKey, jwks } = await keys();
    const token = await sign(privateKey, {}, { aud: "wrong" });
    await expect(authorize(request(token), env(), jwks)).resolves.toBeNull();
  });

  it("wrong iss → null", async () => {
    const { privateKey, jwks } = await keys();
    const token = await sign(privateKey, {}, { iss: "https://evil.example.com" });
    await expect(authorize(request(token), env(), jwks)).resolves.toBeNull();
  });

  it("expired → null", async () => {
    const { privateKey, jwks } = await keys();
    const token = await sign(privateKey, {}, { exp: Math.floor(Date.now() / 1000) - 60 });
    await expect(authorize(request(token), env(), jwks)).resolves.toBeNull();
  });

  it("missing header → null", async () => {
    const { jwks } = await keys();
    await expect(authorize(request(), env(), jwks)).resolves.toBeNull();
  });

  it("signed by another key → null", async () => {
    const { jwks } = await keys();
    const other = await keys();
    const token = await sign(other.privateKey);
    await expect(authorize(request(token), env(), jwks)).resolves.toBeNull();
  });

  it("valid signature but no email claim → null", async () => {
    const { privateKey, jwks } = await keys();
    const token = await sign(privateKey, {});
    await expect(authorize(request(token), env(), jwks)).resolves.toBeNull();
  });

  it("dev bypass on localhost → dev@localhost", async () => {
    await expect(
      authorize(request(undefined, "http://localhost/"), env({ DEV_AUTH_BYPASS: "1" })),
    ).resolves.toEqual({ email: "dev@localhost" });
  });

  it("dev bypass flag on non-localhost → null", async () => {
    await expect(
      authorize(
        request(undefined, "https://files.example.com/"),
        env({ DEV_AUTH_BYPASS: "1" }),
      ),
    ).resolves.toBeNull();
  });

  it("no bypass flag on localhost → null", async () => {
    await expect(
      authorize(request(undefined, "http://localhost/"), env()),
    ).resolves.toBeNull();
  });
});
