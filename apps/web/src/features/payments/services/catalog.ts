import { type RouteId, ROUTES as ROUTE_INFO } from "@claire/router";

import type { BrandName } from "@/components/brand-logo";

import type { Chain, ChainId, Route, Token, TokenSymbol } from "../types";

export const CHAINS: Chain[] = [
  { id: "bnb", name: "BNB Chain", logo: "BNB Chain" },
  { id: "ethereum", name: "Ethereum", logo: "Ethereum" },
  { id: "base", name: "Base", logo: "Base" },
  { id: "arc", name: "Arc", logo: "Arc" },
];

export const TOKENS: Token[] = [
  { symbol: "USDT", name: "Tether USD", logo: "USDT" },
  { symbol: "USDC", name: "USD Coin", logo: "USDC" },
  { symbol: "BNB", name: "BNB", logo: "BNB Chain" },
  { symbol: "ETH", name: "Ether", logo: "Ethereum" },
];

const ROUTE_LOGOS: Record<RouteId, BrandName> = {
  "privacy-pools": "Privacy Pools",
  anomapay: "AnomaPay",
  zama: "Zama",
  hinkal: "Hinkal",
  near: "NEAR Intents",
};

export const ROUTES: Route[] = ROUTE_INFO.map((route) => ({
  ...route,
  logo: ROUTE_LOGOS[route.id],
}));

export function findChain(id: ChainId) {
  return CHAINS.find((chain) => chain.id === id) ?? CHAINS[0]!;
}

export function findToken(symbol: TokenSymbol) {
  return TOKENS.find((token) => token.symbol === symbol) ?? TOKENS[0]!;
}

export function findRoute(id: RouteId) {
  return ROUTES.find((route) => route.id === id) ?? ROUTES[0]!;
}
