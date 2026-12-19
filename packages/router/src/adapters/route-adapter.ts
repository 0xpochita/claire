import type { Address, Hex } from "viem";

import type { ChainConfig, ChainId, TokenSymbol } from "../networks";
import type { RouterRuntime } from "../runtime";
import type { ExecutionStep, PaymentKind, RouteId } from "../types";

export type PaymentIntent = {
  kind: PaymentKind;
  chainId: ChainId;
  token: TokenSymbol;
  outputToken?: TokenSymbol;
  amount: bigint;
  recipient?: string;
  account?: Address;
};

export type AdapterContext = RouterRuntime & {
  signal: AbortSignal;
  priceOf: (symbol: TokenSymbol) => number;
};

export type ExecutionMode = "live" | "simulate";

export type ExecutionContext = RouterRuntime & {
  signal: AbortSignal;
  account: Address;
  mode: ExecutionMode;
};

export type AdapterQuote = {
  receive: bigint;
  receiveToken: TokenSymbol;
  receiveDecimals: number;
  feeUsd: number;
  etaSeconds: { min: number; max: number };
  expiresAt: number;
  chain: ChainConfig;
  payload?: unknown;
};

export type ExecutionResult = {
  txHash: Hex;
  simulated?: boolean;
  checks?: string[];
};

export type RouteAdapter = {
  id: RouteId;
  quoteTimeoutMs?: number;
  unsupportedReason: (intent: PaymentIntent, runtime: RouterRuntime) => string | null;
  quote: (intent: PaymentIntent, context: AdapterContext) => Promise<AdapterQuote>;
  execute: (
    intent: PaymentIntent,
    quote: AdapterQuote,
    context: ExecutionContext,
  ) => AsyncGenerator<ExecutionStep, ExecutionResult>;
};

export class RouteUnavailableError extends Error {}

export function scopedCache<T>() {
  const scopes = new WeakMap<object, Map<string, Promise<T>>>();
  return (runtime: RouterRuntime, key: string, create: () => Promise<T>) => {
    const entries = scopes.get(runtime.cacheScope) ?? new Map<string, Promise<T>>();
    scopes.set(runtime.cacheScope, entries);
    const cached = entries.get(key);
    if (cached) {
      return cached;
    }
    const created = create().catch((error: unknown) => {
      entries.delete(key);
      throw error;
    });
    entries.set(key, created);
    return created;
  };
}
