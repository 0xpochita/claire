import type {
  Chain,
  ChainId,
  PendingClaim,
  Receipt,
  Route,
  ShieldedHolding,
  Token,
  TokenSymbol,
  YieldVault,
} from "../types";

export const CHAINS: Chain[] = [
  { id: "ethereum", name: "Ethereum", logo: "Ethereum" },
  { id: "bnb", name: "BNB Chain", logo: "BNB Chain" },
  { id: "base", name: "Base", logo: "Base" },
  { id: "arc", name: "Arc", logo: "Arc" },
];

export const TOKENS: Token[] = [
  { symbol: "USDC", name: "USD Coin", logo: "USDC", priceUsd: 1 },
  { symbol: "USDT", name: "Tether USD", logo: "USDT", priceUsd: 1 },
  { symbol: "ETH", name: "Ether", logo: "Ethereum", priceUsd: 3200 },
  { symbol: "BNB", name: "BNB", logo: "BNB Chain", priceUsd: 640 },
];

export const ROUTES: Route[] = [
  {
    id: "privacy-pools",
    name: "Privacy Pools",
    logo: "Privacy Pools",
    chains: ["ethereum", "bnb"],
    tokens: ["USDC", "USDT", "ETH", "BNB"],
    feeBps: 30,
    etaSeconds: { min: 600, max: 3600 },
    hides: ["sender", "receiver"],
    leaks: ["Deposit into the pool"],
    trust: ["ASP approval"],
    swap: {
      venue: "LiFi",
      chains: ["ethereum", "bnb"],
      feeBps: 35,
      etaSeconds: { min: 600, max: 3600 },
    },
  },
  {
    id: "anomapay",
    name: "AnomaPay",
    logo: "AnomaPay",
    chains: ["ethereum", "base", "bnb"],
    tokens: ["USDC", "USDT"],
    feeBps: 20,
    etaSeconds: { min: 60, max: 180 },
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: ["Prover backend builds the proof"],
    swap: {
      venue: "Bebop RFQ",
      chains: ["ethereum", "base", "bnb"],
      feeBps: 25,
      etaSeconds: { min: 60, max: 180 },
    },
  },
  {
    id: "zama",
    name: "Zama",
    logo: "Zama",
    chains: ["bnb", "ethereum"],
    tokens: ["USDC", "USDT"],
    feeBps: 10,
    etaSeconds: { min: 15, max: 40 },
    hides: ["amount", "balance"],
    leaks: ["Sender and receiver addresses"],
    trust: [],
  },
  {
    id: "hinkal",
    name: "Hinkal",
    logo: "Hinkal",
    chains: ["bnb", "arc"],
    tokens: ["USDC", "USDT"],
    feeBps: 25,
    etaSeconds: { min: 30, max: 90 },
    hides: ["sender", "receiver", "amount"],
    leaks: ["Deposit into the pool"],
    trust: [],
  },
  {
    id: "near",
    name: "NEAR Intents",
    logo: "NEAR Intents",
    chains: ["bnb"],
    tokens: ["USDC", "USDT"],
    feeBps: 15,
    etaSeconds: { min: 20, max: 60 },
    hides: ["sender", "receiver", "amount"],
    leaks: ["Entry into the private shard"],
    trust: ["TEE operator"],
    swap: {
      venue: "Confidential intents",
      chains: ["ethereum", "bnb", "base", "arc"],
      feeBps: 20,
      etaSeconds: { min: 20, max: 60 },
    },
  },
];

export const BALANCES: Record<ChainId, Partial<Record<TokenSymbol, number>>> = {
  ethereum: { USDC: 1240, USDT: 310, ETH: 0.82 },
  bnb: { USDC: 420, USDT: 860, BNB: 3.4 },
  base: { USDC: 300, ETH: 0.15 },
  arc: { USDC: 95 },
};

export const WALLET_ADDRESS = "0x3BB2c4e9A1F07d5E8b2A6c9D4f1E7a0B5c3d05FC";

export function findChain(id: ChainId) {
  return CHAINS.find((chain) => chain.id === id) ?? CHAINS[0]!;
}

export function findToken(symbol: TokenSymbol) {
  return TOKENS.find((token) => token.symbol === symbol) ?? TOKENS[0]!;
}

export function findRoute(id: string) {
  return ROUTES.find((route) => route.id === id) ?? ROUTES[0]!;
}

export function getBalance(chainId: ChainId, symbol: TokenSymbol) {
  return BALANCES[chainId][symbol] ?? 0;
}

export const SHIELDED_HOLDINGS: ShieldedHolding[] = [
  { routeId: "zama", chainId: "bnb", token: "USDT", amount: 640 },
  { routeId: "hinkal", chainId: "bnb", token: "USDC", amount: 215 },
  { routeId: "privacy-pools", chainId: "ethereum", token: "ETH", amount: 0.4 },
  { routeId: "privacy-pools", chainId: "ethereum", token: "USDC", amount: 520 },
  { routeId: "anomapay", chainId: "base", token: "USDC", amount: 180 },
  { routeId: "hinkal", chainId: "arc", token: "USDC", amount: 60 },
];

export const SHIELDED_ADDRESSES: Record<string, string> = {
  "privacy-pools": "0x7c4f8e2a9b1d3f60c5e2a7b9d4f1c8e3a6b2d905",
  anomapay: "anoma1q9x4k2m8w7v3z6n5p0r4t8y2u6i1o3e7a9s5d",
  zama: "0x2e9b6c1f4a8d7e3b0c5f9a2d6e1b8c4f7a3d0e62",
  hinkal: "hinkal1v8c3n6m2k9x4z7b1q5w0e3r8t2y6u4i9o1p7",
  near: "claire-user.near",
};

export const PENDING_CLAIMS: PendingClaim[] = [
  {
    id: "claim-1",
    from: "0x8a2f…41c9",
    routeId: "privacy-pools",
    chainId: "ethereum",
    token: "USDC",
    amount: 50,
    expiresInHours: 46,
  },
  {
    id: "claim-2",
    from: "0x5e71…b3a0",
    routeId: "zama",
    chainId: "bnb",
    token: "USDT",
    amount: 120,
    expiresInHours: 12,
  },
];

export const RECEIPT_HISTORY: Receipt[] = [
  {
    kind: "send",
    route: findRoute("zama"),
    chain: findChain("bnb"),
    token: findToken("USDT"),
    amount: 250,
    recipient: "0x2d4b8e1f6a9c3e7b0d5f2a8c4e1b9d6f3a7c0e58",
    txHash: "0x9f3ac21e7b4d8a60c5e2f19b3d7a4c8e6b1f0d92a5c3e7b8d4f6a1c09e2b5d7f",
    viaMixnet: true,
    createdAt: "2026-12-18T14:32:00Z",
  },
  {
    kind: "swap",
    route: findRoute("near"),
    chain: findChain("bnb"),
    token: findToken("USDT"),
    amount: 300,
    output: { token: findToken("BNB"), amount: 0.4677 },
    recipient: "your shielded balance",
    txHash: "0x6c2e9a4f1d7b3e8c0a5f2d9b6e3c1a8f4d0b7e2c9a5f1d6b3e8c0a4f7d2b9e5c",
    viaMixnet: true,
    createdAt: "2026-12-18T10:02:00Z",
  },
  {
    kind: "shield",
    route: findRoute("privacy-pools"),
    chain: findChain("ethereum"),
    token: findToken("USDC"),
    amount: 520,
    recipient: "your shielded balance",
    txHash: "0x4b7e1d9c3a6f8e20b5d4c7a1e9f3b6d8c2a5e0f7b4d1c9a6e3f8b2d5c7a0e4f1",
    viaMixnet: true,
    createdAt: "2026-12-17T09:05:00Z",
  },
  {
    kind: "yield",
    action: "Deposit to yield",
    route: findRoute("privacy-pools"),
    chain: findChain("bnb"),
    token: findToken("USDT"),
    amount: 380,
    recipient: "your private ppUSDT position",
    txHash: "0x3a9e5c1f7d2b8e4a0c6f3d9b5e1a7c4f8d2b6e0a3c9f5d1b7e4a8c2f6d0b3e9a",
    viaMixnet: true,
    createdAt: "2026-12-16T13:40:00Z",
  },
  {
    kind: "send",
    route: findRoute("hinkal"),
    chain: findChain("bnb"),
    token: findToken("USDC"),
    amount: 75,
    recipient: "a new claim link",
    txHash: "0xd2a8f5c1e7b3d9a604c8e2f6b1d5a9c3e7f0b4d8a2c6e1f9b5d3a7c0e8f2b6d4",
    viaMixnet: true,
    createdAt: "2026-12-15T18:47:00Z",
  },
  {
    kind: "unshield",
    route: findRoute("anomapay"),
    chain: findChain("base"),
    token: findToken("USDC"),
    amount: 90,
    recipient: "0x51c9e3a7b2d4f6e8a0c1b3d5e7f9a2c4b6d8e0f2",
    txHash: "0x8e3c6a0f2d9b5e1c7a4f8d2b6e0c3a9f5d1b7e4c8a2f6d0b3e9c5a1f7d4b8e2c",
    viaMixnet: false,
    createdAt: "2026-12-12T11:20:00Z",
  },
  {
    kind: "shield",
    route: findRoute("zama"),
    chain: findChain("bnb"),
    token: findToken("USDT"),
    amount: 640,
    recipient: "your shielded balance",
    txHash: "0x1f6d9b3e7a0c4f8d2b5e9a1c6f3d8b0e4a7c2f5d9b1e6a3c8f0d4b7e2a5c9f3d",
    viaMixnet: true,
    createdAt: "2026-12-10T08:14:00Z",
  },
];

export const YIELD_VAULTS: YieldVault[] = [
  {
    id: "bnb-ppusdt",
    symbol: "ppUSDT",
    asset: "USDT",
    chainId: "bnb",
    underlying: "Aave v3 aBnbUSDT",
    apy: 4.82,
    tvlUsd: 2_418_300,
    feeBps: 2000,
  },
  {
    id: "eth-ppusdc",
    symbol: "ppUSDC",
    asset: "USDC",
    chainId: "ethereum",
    underlying: "Aave v3 aEthUSDC",
    apy: 4.36,
    tvlUsd: 6_902_750,
    feeBps: 2000,
  },
  {
    id: "eth-ppusdt",
    symbol: "ppUSDT",
    asset: "USDT",
    chainId: "ethereum",
    underlying: "Aave v3 aEthUSDT",
    apy: 4.11,
    tvlUsd: 3_157_400,
    feeBps: 2000,
  },
  {
    id: "eth-ppeth",
    symbol: "ppETH",
    asset: "ETH",
    chainId: "ethereum",
    underlying: "Aave v3 aEthWETH",
    apy: 1.94,
    tvlUsd: 4_630_900,
    feeBps: 2000,
  },
];

export const YIELD_POSITIONS: Record<string, number> = {
  "bnb-ppusdt": 380,
  "eth-ppusdc": 150,
};

export function findVault(id: string) {
  return YIELD_VAULTS.find((vault) => vault.id === id) ?? YIELD_VAULTS[0]!;
}
