import "server-only";

import { z } from "zod";

import { NETWORKS } from "@/config/networks";
import { SERVER_ENV } from "@/config/server-env";

import {
  depositSchema,
  oneClickQuoteSchema,
  quoteParamsSchema,
  statusQuerySchema,
  statusSchema,
} from "../schemas/one-click";

const BASE_URL = NETWORKS.mainnet.nearIntents?.baseUrl;
const SLIPPAGE_BPS = 100;

const upstreamErrorSchema = z.object({ message: z.union([z.string(), z.array(z.string())]) });

function reject(error: string, status: number) {
  return Response.json({ error }, { status });
}

function callOneClick(path: string, init?: RequestInit) {
  if (!BASE_URL) {
    return Promise.resolve(reject("NEAR Intents is unavailable", 503));
  }
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(SERVER_ENV.ONE_CLICK_JWT ? { "X-API-Key": SERVER_ENV.ONE_CLICK_JWT } : {}),
    },
    cache: "no-store",
  });
}

async function relayFailure(response: Response) {
  const parsed = upstreamErrorSchema.safeParse(await response.json().catch(() => null));
  const message = parsed.success
    ? [parsed.data.message].flat().join(", ")
    : "NEAR Intents request failed";
  return reject(message, response.status >= 500 ? 502 : response.status);
}

function postQuote(body: Record<string, unknown>) {
  return callOneClick("/v0/quote", { method: "POST", body: JSON.stringify(body) });
}

const CONFIDENTIAL_RETRY_MS = 600_000;
let confidentialBlockedUntil = 0;

async function postPreferConfidential(request: Record<string, unknown>) {
  if (Date.now() >= confidentialBlockedUntil) {
    const response = await postQuote({ ...request, confidentiality: "basic" });
    if (response.status !== 401 && response.status !== 403) {
      return { response, confidential: true };
    }
    confidentialBlockedUntil = Date.now() + CONFIDENTIAL_RETRY_MS;
  }
  return { response: await postQuote(request), confidential: false };
}

export async function requestQuote(body: unknown) {
  const params = quoteParamsSchema.safeParse(body);
  if (!params.success) {
    return reject("Invalid quote request", 400);
  }
  const request = {
    ...params.data,
    swapType: "EXACT_INPUT",
    slippageTolerance: SLIPPAGE_BPS,
    depositType: "ORIGIN_CHAIN",
    refundType: "ORIGIN_CHAIN",
    recipientType: "DESTINATION_CHAIN",
  };
  const { response, confidential } = await postPreferConfidential(request);
  if (!response.ok) {
    return relayFailure(response);
  }
  const quote = oneClickQuoteSchema.safeParse(await response.json().catch(() => null));
  if (!quote.success) {
    return reject("Unexpected NEAR Intents quote", 502);
  }
  return Response.json({ ...quote.data, confidential });
}

export async function getSwapStatus(searchParams: URLSearchParams) {
  const query = statusQuerySchema.safeParse(Object.fromEntries(searchParams));
  if (!query.success) {
    return reject("Invalid deposit address", 400);
  }
  const response = await callOneClick(`/v0/status?${new URLSearchParams(query.data)}`);
  if (!response.ok) {
    return relayFailure(response);
  }
  const status = statusSchema.safeParse(await response.json().catch(() => null));
  if (!status.success) {
    return reject("Unexpected NEAR Intents status", 502);
  }
  return Response.json(status.data);
}

export async function submitDeposit(body: unknown) {
  const deposit = depositSchema.safeParse(body);
  if (!deposit.success) {
    return reject("Invalid deposit", 400);
  }
  const response = await callOneClick("/v0/deposit/submit", {
    method: "POST",
    body: JSON.stringify(deposit.data),
  });
  return response.ok ? new Response(null, { status: 204 }) : relayFailure(response);
}
