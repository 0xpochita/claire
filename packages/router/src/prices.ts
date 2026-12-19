import { z } from "zod";

const SOURCES = [
  { symbol: "BNB", blockchain: "bsc" },
  { symbol: "USDT", blockchain: "bsc" },
  { symbol: "USDC", blockchain: "bsc" },
  { symbol: "ETH", blockchain: "eth" },
];

const tokensSchema = z.array(
  z.object({ symbol: z.string(), blockchain: z.string(), price: z.coerce.number() }),
);

const pricesSchema = z.record(z.string(), z.number());

export type Prices = Record<string, number>;

export function pricesFromTokens(body: unknown): Prices {
  const tokens = tokensSchema.parse(body);
  return Object.fromEntries(
    SOURCES.flatMap(({ symbol, blockchain }) => {
      const match = tokens.find(
        (token) => token.symbol === symbol && token.blockchain === blockchain && token.price > 0,
      );
      return match ? [[symbol, match.price]] : [];
    }),
  );
}

export function parsePrices(body: unknown): Prices {
  return pricesSchema.parse(body);
}
