import type { Env } from "./env";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === "/api/health") {
      return new Response("ok");
    }
    return env.ASSETS.fetch(request);
  },
};
