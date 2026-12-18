import { handleApi } from "./api";
import { authorize } from "./auth";
import type { Env } from "./env";
import { handleShare } from "./share";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/s/")) {
      return handleShare(request, env);
    }
    if (!(await authorize(request, env))) {
      return new Response("Forbidden", { status: 403 });
    }
    if (pathname === "/api/health") {
      return new Response("ok");
    }
    if (pathname.startsWith("/api/")) {
      return handleApi(request, env);
    }
    return env.ASSETS.fetch(request);
  },
};
