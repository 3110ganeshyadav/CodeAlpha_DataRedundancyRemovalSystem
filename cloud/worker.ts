/**
 * Standalone, single-owner Worker for a separate deployment.
 * The hosted classroom edition instead receives the owner's platform identity.
 */
import { workspaceRequest } from "../core/cloud";
// DOM declarations shared by the UI omit this Workers method.
declare global {
  interface SubtleCrypto {
    timingSafeEqual(a: ArrayBufferView, b: ArrayBufferView): boolean;
  }
}

interface Environment {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_PASSWORD?: string;
}
export default {
  async fetch(req: Request, env: Environment): Promise<Response> {
    const password = env.APP_PASSWORD;
    if (!password || !/^[\x21-\x7e]{16,128}$/.test(password)) {
      return new Response(
        "Configure the APP_PASSWORD secret before opening the app.",
        { status: 503 },
      );
    }
    const encoder = new TextEncoder();
    const expected = encoder.encode("Basic " + btoa("owner:" + password));
    const supplied = encoder.encode(req.headers.get("Authorization") ?? "");
    if (
      expected.length !== supplied.length ||
      !crypto.subtle.timingSafeEqual(expected, supplied)
    ) {
      return new Response("Private ClearSift workspace", {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Basic realm="ClearSift", charset="UTF-8"',
          "Cache-Control": "no-store",
        },
      });
    }
    const url = new URL(req.url);
    if (url.pathname === "/api/workspace")
      return workspaceRequest(req, env.DB, "owner");
    if (url.pathname !== "/" && url.pathname !== "/index.html")
      return new Response("Not found", { status: 404 });
    if (req.method !== "GET" && req.method !== "HEAD")
      return new Response("Method not allowed", { status: 405 });
    const asset = await env.ASSETS.fetch(
      new Request(new URL("/", url), { method: req.method }),
    );
    const response = new Response(asset.body, asset);
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  },
};
