import type { Address, Hex } from "viem";

import type { ChainConfig, NetworkConfig } from "@/config/networks";

import type { ChainId, PaymentKind, TokenSymbol } from "../types";

export type RouteId = "privacy-pools" | "anomapay" | "zama" | "hinkal" | "near";

export type PaymentIntent = {
  kind: PaymentKind;
  chainId: ChainId;
  token: TokenSymbol;
  outputToken?: TokenSymbol;
  amount: bigint;
  recipient?: string;
  account?: Address;
};

export type AdapterContext = {
  network: NetworkConfig;
  signal: AbortSignal;
};

export type ExecutionMode = "live" | "simulate";

export type ExecutionContext = AdapterContext & {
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

export type ExecutionStep = {
  id: "approve" | "sign" | "prove" | "relay" | "confirm";
  label: string;
};

export type ExecutionResult = {
  txHash: Hex;
  simulated?: boolean;
  checks?: string[];
};

export type RouteAdapter = {
  id: RouteId;
  quoteTimeoutMs?: number;
  unsupportedReason: (intent: PaymentIntent, network: NetworkConfig) => string | null;
  quote: (intent: PaymentIntent, context: AdapterContext) => Promise<AdapterQuote>;
  execute: (
    intent: PaymentIntent,
    quote: AdapterQuote,
    context: ExecutionContext,
  ) => AsyncGenerator<ExecutionStep, ExecutionResult>;
};

export class RouteUnavailableError extends Error {}
