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

export const ROUTES: Route[] = [
  {
    id: "privacy-pools",
    name: "Privacy Pools",
    logo: "Privacy Pools",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: ["ASP approval"],
  },
  {
    id: "anomapay",
    name: "AnomaPay",
    logo: "AnomaPay",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: ["Prover backend builds the proof"],
  },
  {
    id: "zama",
    name: "Zama",
    logo: "Zama",
    hides: ["amount", "balance"],
    leaks: ["Sender and receiver addresses"],
    trust: [],
  },
  {
    id: "hinkal",
    name: "Hinkal",
    logo: "Hinkal",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: ["Proving enclave"],
  },
  {
    id: "near",
    name: "NEAR Intents",
    logo: "NEAR Intents",
    hides: ["sender", "receiver", "amount"],
    leaks: ["Origin deposit and destination payout"],
    trust: ["Permissioned private shard"],
  },
];

export function findChain(id: ChainId) {
  return CHAINS.find((chain) => chain.id === id) ?? CHAINS[0]!;
}

export function findToken(symbol: TokenSymbol) {
  return TOKENS.find((token) => token.symbol === symbol) ?? TOKENS[0]!;
}

export function findRoute(id: string) {
  return ROUTES.find((route) => route.id === id) ?? ROUTES[0]!;
}
