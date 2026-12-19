import type { BrandName } from "@/components/brand-logo";
import type { ChainId, TokenSymbol } from "@/config/networks";

import type { AdapterQuote, PaymentIntent } from "./adapters/route-adapter";

export type { ChainId, TokenSymbol } from "@/config/networks";

export type PaymentKind = "send" | "swap" | "shield" | "unshield" | "yield";

export type SendKind = Exclude<PaymentKind, "swap" | "yield">;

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
};

export type Route = {
  id: string;
  name: string;
  logo: BrandName;
  hides: Hidden[];
  leaks: string[];
  trust: string[];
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
  live?: { intent: PaymentIntent; quote: AdapterQuote };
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
  simulated?: boolean;
  checks?: string[];
};

export type ReceiptDraft = Omit<Receipt, "txHash" | "createdAt" | "simulated" | "checks">;
