// Dev/standalone fallback proxy: forwards /api/* to the FastAPI backend at API_ORIGIN.
// In production Caddy routes /api/* straight to FastAPI and this handler is never reached.
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

const PASS_REQ = ["accept", "content-type", "cookie", "authorization", "x-requested-with", "idempotency-key", "x-admin-token", "accept-language", "user-agent"];
const DROP_RES = new Set(["content-encoding", "content-length", "transfer-encoding", "connection", "keep-alive"]);

async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const origin = process.env.API_ORIGIN;
  if (!origin) {
    return Response.json({ error: { code: "feature_disabled", message: "API_ORIGIN is not configured" } }, { status: 503 });
  }
  const { path } = await ctx.params;
  const url = new URL(`/api/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`, origin);
  const headers = new Headers();
  for (const h of PASS_REQ) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set("x-forwarded-host", req.headers.get("host") ?? "");
  headers.set("x-forwarded-proto", req.nextUrl.protocol.replace(":", ""));
  const hasBody = !["GET", "HEAD"].includes(req.method);
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      method: req.method,
      headers,
      body: hasBody ? req.body : undefined,
      redirect: "manual",
      cache: "no-store",
      // @ts-expect-error -- Node fetch needs duplex for streamed request bodies
      duplex: hasBody ? "half" : undefined,
    });
  } catch {
    return Response.json({ error: { code: "upstream_unreachable", message: "Backend unreachable" } }, { status: 502 });
  }
  const out = new Headers();
  upstream.headers.forEach((v, k) => { if (!DROP_RES.has(k) && k !== "set-cookie") out.set(k, v); });
  for (const c of upstream.headers.getSetCookie()) out.append("set-cookie", c);
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
