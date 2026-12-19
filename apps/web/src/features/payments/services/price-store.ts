import { z } from "zod";

import { routedFetch } from "@/features/network";

import type { TokenSymbol } from "../types";

const REFRESH_MS = 60_000;
const pricesSchema = z.record(z.string(), z.number());
const listeners = new Set<() => void>();
const EMPTY: Record<string, number> = {};
let prices = EMPTY;
let loadedAt = 0;
let loading: Promise<void> | undefined;

function load() {
  loading ??= routedFetch("/api/prices")
    .then((response) => response.json())
    .then((body: unknown) => {
      prices = pricesSchema.parse(body);
      loadedAt = Date.now();
      listeners.forEach((listener) => listener());
    })
    .catch(() => undefined)
    .finally(() => {
      loading = undefined;
    });
  return loading;
}

export function subscribePrices(listener: () => void) {
  listeners.add(listener);
  if (Date.now() - loadedAt > REFRESH_MS) {
    void load();
  }
  const timer = window.setInterval(() => void load(), REFRESH_MS);
  return () => {
    listeners.delete(listener);
    window.clearInterval(timer);
  };
}

export function getPrices() {
  return prices;
}

export function getServerPrices() {
  return EMPTY;
}

export function priceOf(symbol: TokenSymbol) {
  return prices[symbol] ?? 0;
}
