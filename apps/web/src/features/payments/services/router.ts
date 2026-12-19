import { formatUnits, parseUnits } from "viem";

import { getTokenConfig, type NetworkConfig } from "@/config/networks";

import { ADAPTERS } from "../adapters/registry";
import type { PaymentIntent, RouteAdapter } from "../adapters/route-adapter";
import type { ChainId, PaymentKind, Quote, ReadyQuote, TokenSymbol } from "../types";
import { findRoute } from "./catalog";
import { priceOf } from "./price-store";
import { rankQuotes, scoreRoute } from "./scoring";

const QUOTE_TIMEOUT_MS = 8000;

export type RouteRequest = {
  kind: PaymentKind;
  chainId: ChainId;
  token: TokenSymbol;
  outputToken?: TokenSymbol;
  amount: string;
  recipient?: string;
  account?: `0x${string}`;
};

export function toIntent(request: RouteRequest, network: NetworkConfig): PaymentIntent | null {
  const decimals = getTokenConfig(network.name, request.chainId, request.token)?.decimals ?? 18;
  try {
    const amount = parseUnits(request.amount, decimals);
    if (amount <= 0n) {
      return null;
    }
    return {
      kind: request.kind,
      chainId: request.chainId,
      token: request.token,
      outputToken: request.outputToken,
      amount,
      recipient: request.recipient?.trim() || undefined,
      account: request.account,
    };
  } catch {
    return null;
  }
}

function errorReason(error: unknown) {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "Quote timed out";
  }
  return error instanceof Error && error.message ? error.message : "Quote unavailable";
}

async function quoteWith(
  adapter: RouteAdapter,
  intent: PaymentIntent,
  network: NetworkConfig,
  signal: AbortSignal,
): Promise<Quote> {
  const route = findRoute(adapter.id);
  const reason = adapter.unsupportedReason(intent, network);
  if (reason) {
    return { status: "failed", route, reason };
  }
  try {
    const quote = await adapter.quote(intent, {
      network,
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(adapter.quoteTimeoutMs ?? QUOTE_TIMEOUT_MS),
      ]),
    });
    const receive = Number(formatUnits(quote.receive, quote.receiveDecimals));
    const inputDecimals = getTokenConfig(network.name, intent.chainId, intent.token)?.decimals;
    const inputUsd =
      Number(formatUnits(intent.amount, inputDecimals ?? 18)) * priceOf(intent.token);
    const feeBps = inputUsd > 0 ? (quote.feeUsd / inputUsd) * 10000 : 0;
    return {
      status: "ready",
      route,
      etaSeconds: quote.etaSeconds,
      receive,
      receiveUsd: receive * priceOf(quote.receiveToken),
      feeUsd: quote.feeUsd,
      score: scoreRoute(route, { feeBps, etaSeconds: quote.etaSeconds }),
      deltaPercent: 0,
      best: false,
      live: { intent, quote },
    } satisfies ReadyQuote;
  } catch (error) {
    return { status: "failed", route, reason: errorReason(error) };
  }
}

export async function getLiveQuotes(
  intent: PaymentIntent,
  network: NetworkConfig,
  signal: AbortSignal,
) {
  const quotes = await Promise.all(
    ADAPTERS.map((adapter) => quoteWith(adapter, intent, network, signal)),
  );
  return rankQuotes(quotes);
}
