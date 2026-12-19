import type { Address, EIP1193Provider, Hex } from "viem";

import type { ChainId, NetworkName, TokenSymbol } from "./networks";

export type PaymentKind = "send" | "swap" | "shield" | "unshield" | "yield";

export type Hidden = "sender" | "receiver" | "amount" | "balance";

export type RouteId = "privacy-pools" | "anomapay" | "zama" | "hinkal" | "near";

export type RouteInfo = {
  id: RouteId;
  name: string;
  hides: Hidden[];
  leaks: string[];
  trust: string[];
};

export type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export type RouterEndpoints = {
  rpc?: (chainId: number) => string;
  lifi?: string;
  ipfs?: string;
  oneClick?: string;
  prices?: string;
};

export type AnomaPayOptions = {
  backendUrl?: string;
  indexerUrl?: string;
  envioUrl?: string;
};

export type RouterOptions = {
  network: NetworkName;
  provider?: EIP1193Provider;
  fetch?: Fetch;
  simulate?: boolean;
  endpoints?: RouterEndpoints;
  anomaPay?: AnomaPayOptions;
};

export type QuoteRequest = {
  kind: PaymentKind;
  chain: ChainId;
  token: TokenSymbol;
  outputToken?: TokenSymbol;
  amount: bigint;
  recipient?: string;
  account?: Address;
  signal?: AbortSignal;
};

export type RouteQuote = {
  id: string;
  route: RouteInfo;
  status: "ready" | "unavailable";
  reason?: string;
  receive: bigint;
  receiveToken: TokenSymbol;
  receiveDecimals: number;
  feeUsd: number;
  etaSeconds: { min: number; max: number };
  score: number;
  best: boolean;
  expiresAt: number;
};

export type ExecutionStep = {
  id: "approve" | "sign" | "prove" | "relay" | "confirm";
  label: string;
};

export type ExecuteOptions = {
  account: Address;
  signal?: AbortSignal;
};

export type SendOptions = ExecuteOptions & {
  onStep?: (step: ExecutionStep) => void;
};

export type PrivacyReceipt = {
  route: RouteId;
  kind: PaymentKind;
  chain: ChainId;
  token: TokenSymbol;
  amount: bigint;
  txHash: Hex;
  simulated: boolean;
  hides: Hidden[];
  leaks: string[];
  trust: string[];
  checks: string[];
  createdAt: string;
};

export type Router = {
  routes: RouteInfo[];
  quote: (request: QuoteRequest) => Promise<RouteQuote[]>;
  execute: (
    quote: RouteQuote,
    options: ExecuteOptions,
  ) => AsyncGenerator<ExecutionStep, PrivacyReceipt>;
  send: (quote: RouteQuote, options: SendOptions) => Promise<PrivacyReceipt>;
};
