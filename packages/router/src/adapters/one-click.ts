import type { Address, Hex } from "viem";
import { z } from "zod";

import type { RouterRuntime } from "../runtime";
import { RouteUnavailableError } from "./route-adapter";

export const ONE_CLICK_ASSETS = {
  BNB: "nep141:bnb.omdep.near",
  USDT: "nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near",
  USDC: "nep141:bnb-0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d.omdep.near",
} as const;

const SLIPPAGE_BPS = 100;
const CONFIDENTIAL_RETRY_MS = 600_000;

export type QuoteParams = {
  dry: boolean;
  originAsset: string;
  destinationAsset: string;
  amount: string;
  refundTo: Address;
  recipient: Address;
  deadline: string;
};

const quoteSchema = z.object({
  quote: z.object({
    depositAddress: z.string().optional(),
    amountOut: z.string().regex(/^\d+$/),
    amountInUsd: z.coerce.number(),
    amountOutUsd: z.coerce.number(),
    timeEstimate: z.number(),
  }),
});

const statusSchema = z.object({
  status: z.enum([
    "PENDING_DEPOSIT",
    "KNOWN_DEPOSIT_TX",
    "PROCESSING",
    "SUCCESS",
    "INCOMPLETE_DEPOSIT",
    "REFUNDED",
    "FAILED",
  ]),
  swapDetails: z
    .object({
      destinationChainTxHashes: z
        .array(z.object({ hash: z.string(), explorerUrl: z.string() }))
        .default([]),
      refundReason: z.string().nullish(),
    })
    .optional(),
});

export type OneClickStatus = z.infer<typeof statusSchema>;

const errorSchema = z.object({ message: z.union([z.string(), z.array(z.string())]) });

const confidentialBlockedUntil = new WeakMap<object, number>();

function post(runtime: RouterRuntime, path: string, body: unknown, signal: AbortSignal) {
  return runtime.fetch(`${runtime.endpoints.oneClick}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

async function readBody(response: Response) {
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = errorSchema.safeParse(data);
    throw new RouteUnavailableError(
      parsed.success ? [parsed.data.message].flat().join(", ") : "NEAR Intents failed",
    );
  }
  return data;
}

function isAuthFailure(response: Response) {
  return response.status === 401 || response.status === 403;
}

export async function requestQuote(
  runtime: RouterRuntime,
  params: QuoteParams,
  signal: AbortSignal,
) {
  const request = {
    ...params,
    swapType: "EXACT_INPUT",
    slippageTolerance: SLIPPAGE_BPS,
    depositType: "ORIGIN_CHAIN",
    refundType: "ORIGIN_CHAIN",
    recipientType: "DESTINATION_CHAIN",
  };
  const blockedUntil = confidentialBlockedUntil.get(runtime.cacheScope) ?? 0;
  if (Date.now() >= blockedUntil) {
    const response = await post(
      runtime,
      "/v0/quote",
      { ...request, confidentiality: "basic" },
      signal,
    );
    if (!isAuthFailure(response)) {
      return { ...quoteSchema.parse(await readBody(response)), confidential: true };
    }
    confidentialBlockedUntil.set(runtime.cacheScope, Date.now() + CONFIDENTIAL_RETRY_MS);
  }
  const response = await post(runtime, "/v0/quote", request, signal);
  return { ...quoteSchema.parse(await readBody(response)), confidential: false };
}

export async function fetchStatus(
  runtime: RouterRuntime,
  depositAddress: Address,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ depositAddress });
  const response = await runtime.fetch(`${runtime.endpoints.oneClick}/v0/status?${query}`, {
    signal,
  });
  return statusSchema.parse(await readBody(response));
}

export async function submitDeposit(
  runtime: RouterRuntime,
  txHash: Hex,
  depositAddress: Address,
  signal: AbortSignal,
) {
  await readBody(await post(runtime, "/v0/deposit/submit", { txHash, depositAddress }, signal));
}
