import "server-only";

import { NETWORKS } from "@claire/router/networks";

import { SERVER_ENV } from "@/config/server-env";

import { depositSchema, quoteRequestSchema, statusQuerySchema } from "../schemas/one-click";

const BASE_URL = NETWORKS.mainnet.nearIntents?.baseUrl;
const CONFIDENTIAL_RETRY_MS = 600_000;

let confidentialBlockedUntil = 0;

function reject(message: string, status: number) {
  return Response.json({ message }, { status });
}

async function callOneClick(path: string, init?: RequestInit) {
  if (!BASE_URL) {
    return reject("NEAR Intents is unavailable", 503);
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(SERVER_ENV.ONE_CLICK_JWT ? { "X-API-Key": SERVER_ENV.ONE_CLICK_JWT } : {}),
    },
    cache: "no-store",
  }).catch(() => null);
  if (!response) {
    return reject("NEAR Intents is unreachable", 502);
  }
  return new Response(response.body, {
    status: response.status >= 500 ? 502 : response.status,
    headers: { "Content-Type": "application/json" },
  });
}

export async function requestQuote(body: unknown) {
  const request = quoteRequestSchema.safeParse(body);
  if (!request.success) {
    return reject("Invalid quote request", 400);
  }
  const confidential = request.data.confidentiality !== undefined;
  if (confidential && Date.now() < confidentialBlockedUntil) {
    return reject("Confidential quotes are unavailable", 403);
  }
  const response = await callOneClick("/v0/quote", {
    method: "POST",
    body: JSON.stringify(request.data),
  });
  if (confidential && (response.status === 401 || response.status === 403)) {
    confidentialBlockedUntil = Date.now() + CONFIDENTIAL_RETRY_MS;
  }
  return response;
}

export function getSwapStatus(searchParams: URLSearchParams) {
  const query = statusQuerySchema.safeParse(Object.fromEntries(searchParams));
  if (!query.success) {
    return reject("Invalid deposit address", 400);
  }
  return callOneClick(`/v0/status?${new URLSearchParams(query.data)}`);
}

export function submitDeposit(body: unknown) {
  const deposit = depositSchema.safeParse(body);
  if (!deposit.success) {
    return reject("Invalid deposit", 400);
  }
  return callOneClick("/v0/deposit/submit", {
    method: "POST",
    body: JSON.stringify(deposit.data),
  });
}
