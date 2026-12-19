import "server-only";

import { type Prices, pricesFromTokens } from "@claire/router/prices";

const TOKENS_URL = "https://1click.chaindefuser.com/v0/tokens";
const CACHE_MS = 60_000;

let cached: { at: number; prices: Prices } | undefined;

async function fetchPrices() {
  const response = await fetch(TOKENS_URL, { cache: "no-store" });
  return pricesFromTokens(await response.json());
}

export async function getPrices() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    try {
      cached = { at: Date.now(), prices: await fetchPrices() };
    } catch {
      return Response.json({ error: "Prices unavailable" }, { status: 502 });
    }
  }
  return Response.json(cached.prices, { headers: { "Cache-Control": "public, max-age=30" } });
}
