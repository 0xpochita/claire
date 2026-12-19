import "server-only";

import { z } from "zod";

import { SERVER_ENV } from "@/config/server-env";

const LIFI_API_URL = "https://li.quest/v1";
const ALLOWED_ROOTS = ["quote", "status", "tools", "tokens", "chains"] as const;

const pathSchema = z
  .array(z.string().regex(/^[A-Za-z0-9-]+$/))
  .min(1)
  .max(3)
  .refine(([root]) => ALLOWED_ROOTS.some((allowed) => allowed === root));

const bodySchema = z.record(z.string(), z.unknown());

function upstreamHeaders() {
  const headers = new Headers({
    Accept: "application/json",
    "x-lifi-integrator": SERVER_ENV.LIFI_INTEGRATOR,
  });
  if (SERVER_ENV.LIFI_API_KEY) {
    headers.set("x-lifi-api-key", SERVER_ENV.LIFI_API_KEY);
  }
  return headers;
}

async function upstreamBody(request: Request) {
  if (request.method !== "POST") {
    return { ok: true, body: undefined } as const;
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return { ok: false } as const;
  }
  const body =
    "integrator" in parsed.data
      ? { ...parsed.data, integrator: SERVER_ENV.LIFI_INTEGRATOR }
      : parsed.data;
  return { ok: true, body: JSON.stringify(body) } as const;
}

export async function proxyLifi(request: Request, path: unknown) {
  const segments = pathSchema.safeParse(path);
  if (!segments.success) {
    return Response.json({ error: "Path not allowed" }, { status: 404 });
  }
  const payload = await upstreamBody(request);
  if (!payload.ok) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const target = new URL(`${LIFI_API_URL}/${segments.data.join("/")}`);
  new URL(request.url).searchParams.forEach((value, key) => {
    target.searchParams.set(key, key === "integrator" ? SERVER_ENV.LIFI_INTEGRATOR : value);
  });
  const headers = upstreamHeaders();
  if (payload.body) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(target, {
    method: request.method,
    headers,
    body: payload.body,
    cache: "no-store",
  });
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "application/json" },
  });
}
