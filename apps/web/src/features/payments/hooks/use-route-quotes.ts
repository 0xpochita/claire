"use client";

import { getTokenConfig, type RouteQuote } from "@claire/router";
import { useEffect, useState } from "react";
import { formatUnits, parseUnits } from "viem";

import { useNetwork, useSimulation } from "@/features/network";
import { useWallet } from "@/features/wallet";

import { findRoute } from "../services/catalog";
import { getPrices } from "../services/price-store";
import { getRouter } from "../services/private-router";
import type { ChainId, PaymentKind, Quote, TokenSymbol } from "../types";

const DEBOUNCE_MS = 350;

type RouteRequest = {
  kind: PaymentKind;
  chainId: ChainId;
  token: TokenSymbol;
  outputToken?: TokenSymbol;
  amount: string;
  recipient?: string;
};

type LiveState = {
  key: string;
  quotes: Quote[];
};

function toUnits(amount: string, decimals: number) {
  try {
    const units = parseUnits(amount, decimals);
    return units > 0n ? units : null;
  } catch {
    return null;
  }
}

function toQuotes(quotes: RouteQuote[]): Quote[] {
  const prices = getPrices();
  const amountOf = (quote: RouteQuote) => Number(formatUnits(quote.receive, quote.receiveDecimals));
  const best = quotes.find((quote) => quote.best);
  const bestReceive = best ? amountOf(best) : 0;
  return quotes.map((quote) => {
    const route = findRoute(quote.route.id);
    if (quote.status !== "ready") {
      return { status: "failed", route, reason: quote.reason ?? "Quote unavailable" };
    }
    const receive = amountOf(quote);
    return {
      status: "ready",
      route,
      etaSeconds: quote.etaSeconds,
      receive,
      receiveUsd: receive * (prices[quote.receiveToken] ?? 0),
      feeUsd: quote.feeUsd,
      deltaPercent: bestReceive > 0 ? ((receive - bestReceive) / bestReceive) * 100 : 0,
      best: quote.best,
      live: quote,
    };
  });
}

export function useRouteQuotes(request: RouteRequest) {
  const network = useNetwork();
  const simulation = useSimulation();
  const { account } = useWallet();
  const [live, setLive] = useState<LiveState>({ key: "", quotes: [] });
  const { kind, chainId, token, outputToken, amount, recipient } = request;
  const simulate = simulation.active;
  const decimals = getTokenConfig(network.name, chainId, token)?.decimals ?? 18;
  const units = account ? toUnits(amount, decimals) : null;
  const key =
    units === null
      ? ""
      : [network.name, simulate, account, kind, chainId, token, outputToken, units, recipient].join(
          "|",
        );

  useEffect(() => {
    if (!account || units === null) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getRouter(network.name, simulate)
        .quote({
          kind,
          chain: chainId,
          token,
          outputToken,
          amount: units,
          recipient,
          account,
          signal: controller.signal,
        })
        .then((quotes) => {
          if (!controller.signal.aborted) {
            setLive({ key, quotes: toQuotes(quotes) });
          }
        })
        .catch(() => undefined);
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [key, network.name, simulate, account, kind, chainId, token, outputToken, units, recipient]);

  if (!key) {
    return { quotes: [], loading: false };
  }
  return { quotes: live.key === key ? live.quotes : [], loading: live.key !== key };
}
