import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Env } from "./env";

const jwksCache = new Map<string, JWTVerifyGetKey>();

function remoteJwks(teamDomain: string): JWTVerifyGetKey {
  let jwks = jwksCache.get(teamDomain);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
    jwksCache.set(teamDomain, jwks);
  }
  return jwks;
}

export async function authorize(
  request: Request,
  env: Env,
  jwks?: JWTVerifyGetKey,
): Promise<{ email: string } | null> {
  const { hostname } = new URL(request.url);
  if (
    env.DEV_AUTH_BYPASS === "1" &&
    (hostname === "localhost" || hostname === "127.0.0.1")
  ) {
    return { email: "dev@localhost" };
  }

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, jwks ?? remoteJwks(env.ACCESS_TEAM_DOMAIN), {
      issuer: `https://${env.ACCESS_TEAM_DOMAIN}`,
      audience: env.ACCESS_AUD,
    });
    return typeof payload.email === "string" && payload.email
      ? { email: payload.email }
      : null;
  } catch {
    return null;
  }
}
