import type { ChainId, PaymentKind, RouteInfo, RouteQuote, TokenSymbol } from "@claire/router";

import type { BrandName } from "@/components/brand-logo";

export type { ChainId, PaymentKind, TokenSymbol } from "@claire/router";

export type SendKind = Exclude<PaymentKind, "swap" | "yield">;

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

export type Route = RouteInfo & {
  logo: BrandName;
};

export type ReadyQuote = {
  status: "ready";
  route: Route;
  etaSeconds: { min: number; max: number };
  receive: number;
  receiveUsd: number;
  feeUsd: number;
  deltaPercent: number;
  best: boolean;
  live: RouteQuote;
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
