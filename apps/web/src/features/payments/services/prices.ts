import "server-only";

import { z } from "zod";

const TOKENS_URL = "https://1click.chaindefuser.com/v0/tokens";
const CACHE_MS = 60_000;
const SOURCES = [
  { symbol: "BNB", blockchain: "bsc" },
  { symbol: "USDT", blockchain: "bsc" },
  { symbol: "USDC", blockchain: "bsc" },
  { symbol: "ETH", blockchain: "eth" },
];

const tokensSchema = z.array(
  z.object({ symbol: z.string(), blockchain: z.string(), price: z.coerce.number() }),
);

let cached: { at: number; prices: Record<string, number> } | undefined;

async function fetchPrices() {
  const response = await fetch(TOKENS_URL, { cache: "no-store" });
  const tokens = tokensSchema.parse(await response.json());
  return Object.fromEntries(
    SOURCES.flatMap(({ symbol, blockchain }) => {
      const match = tokens.find(
        (token) => token.symbol === symbol && token.blockchain === blockchain && token.price > 0,
      );
      return match ? [[symbol, match.price]] : [];
    }),
  );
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
