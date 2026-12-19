import type { BrandName } from "@/components/brand-logo";

export type ChainId = "ethereum" | "bnb" | "base" | "arc";

export type TokenSymbol = "USDC" | "USDT" | "ETH" | "BNB";

export type PaymentKind = "send" | "swap" | "shield" | "unshield" | "yield";

export type SendKind = Exclude<PaymentKind, "swap" | "yield">;

export type YieldMode = "deposit" | "withdraw";

export type YieldVault = {
  id: string;
  symbol: string;
  asset: TokenSymbol;
  chainId: ChainId;
  underlying: string;
  apy: number;
  tvlUsd: number;
  feeBps: number;
};

export type RecipientKind = "address" | "link";

export type Hidden = "sender" | "receiver" | "amount" | "balance";

export type Chain = {
  id: ChainId;
  name: string;
  logo: BrandName;
};

export type Token = {
  symbol: TokenSymbol;
  name: string;
  logo: BrandName;
  priceUsd: number;
};

export type SwapSupport = {
  venue: string;
  chains: ChainId[];
  feeBps: number;
  etaSeconds: { min: number; max: number };
};

export type Route = {
  id: string;
  name: string;
  logo: BrandName;
  chains: ChainId[];
  tokens: TokenSymbol[];
  feeBps: number;
  etaSeconds: { min: number; max: number };
  hides: Hidden[];
  leaks: string[];
  trust: string[];
  swap?: SwapSupport;
};

export type QuoteRequest = {
  kind: PaymentKind;
  chainId: ChainId;
  token: TokenSymbol;
  amount: number;
};

export type SwapRequest = {
  chainId: ChainId;
  from: TokenSymbol;
  to: TokenSymbol;
  amount: number;
};

export type ReadyQuote = {
  status: "ready";
  route: Route;
  etaSeconds: { min: number; max: number };
  receive: number;
  receiveUsd: number;
  feeUsd: number;
  score: number;
  deltaPercent: number;
  best: boolean;
};

export type FailedQuote = {
  status: "failed";
  route: Route;
  reason: string;
};

export type Quote = ReadyQuote | FailedQuote;

export type Receipt = {
  kind: PaymentKind;
  route: Route;
  chain: Chain;
  token: Token;
  amount: number;
  recipient: string;
  txHash: string;
  viaMixnet: boolean;
  createdAt: string;
  output?: { token: Token; amount: number };
  action?: string;
};

export type ReceiptDraft = Omit<Receipt, "txHash" | "createdAt">;

export type ShieldedHolding = {
  routeId: string;
  chainId: ChainId;
  token: TokenSymbol;
  amount: number;
};

export type PendingClaim = {
  id: string;
  from: string;
  routeId: string;
  chainId: ChainId;
  token: TokenSymbol;
  amount: number;
  expiresInHours: number;
};
