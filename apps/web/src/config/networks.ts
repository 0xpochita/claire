import type { Address, Chain as ViemChain } from "viem";
import { base, baseSepolia, bsc, bscTestnet, mainnet, sepolia } from "viem/chains";

import { type NetworkName, PUBLIC_ENV } from "./env";

export type { NetworkName };

export type ChainId = "ethereum" | "bnb" | "base" | "arc";

export type TokenSymbol = "USDC" | "USDT" | "ETH" | "BNB";

export const NATIVE_TOKEN: Address = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";

export type TokenConfig = {
  address: Address;
  decimals: number;
};

export type ChainConfig = {
  chain: ViemChain;
  publicRpc: string;
  tokens: Partial<Record<TokenSymbol, TokenConfig>>;
};

export type PrivacyPoolsConfig = {
  chainId: ChainId;
  aspUrl: string;
  relayerUrl: string;
  deploymentBlock?: bigint;
  deployment?: {
    poolAddress: Address;
    entrypointAddress: Address;
    keystoreAddress: Address;
    aspRegistryAddress: Address;
    relaySwapsAddress: Address;
  };
  swaps: boolean;
  yield: boolean;
};

export type YieldVaultConfig = {
  id: string;
  symbol: string;
  asset: TokenSymbol;
  chainId: ChainId;
  share: Address;
  underlying: Address;
  aavePool: Address;
  source: string;
  feeBps: number;
};

export type NetworkConfig = {
  name: NetworkName;
  chains: Partial<Record<ChainId, ChainConfig>>;
  privacyPools?: PrivacyPoolsConfig;
  hinkal?: { chainId: ChainId };
  nearIntents?: { chainId: ChainId; baseUrl: string };
  anomaPay?: { chainId: ChainId; network: string };
  zama: { chainId: ChainId };
  yieldVaults: YieldVaultConfig[];
};

const BNB_MAINNET: ChainConfig = {
  chain: bsc,
  publicRpc: "https://bsc-dataseed.bnbchain.org",
  tokens: {
    BNB: { address: NATIVE_TOKEN, decimals: 18 },
    USDT: { address: "0x55d398326f99059fF775485246999027B3197955", decimals: 18 },
    USDC: { address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18 },
  },
};

const BNB_TESTNET: ChainConfig = {
  chain: bscTestnet,
  publicRpc: "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
  tokens: {
    BNB: { address: NATIVE_TOKEN, decimals: 18 },
    USDC: { address: "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC", decimals: 6 },
  },
};

export const NETWORKS: Record<NetworkName, NetworkConfig> = {
  testnet: {
    name: "testnet",
    chains: {
      bnb: BNB_TESTNET,
      ethereum: {
        chain: sepolia,
        publicRpc: "https://ethereum-sepolia-rpc.publicnode.com",
        tokens: {
          ETH: { address: NATIVE_TOKEN, decimals: 18 },
          USDC: { address: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238", decimals: 6 },
        },
      },
      base: {
        chain: baseSepolia,
        publicRpc: "https://sepolia.base.org",
        tokens: {
          ETH: { address: NATIVE_TOKEN, decimals: 18 },
          USDC: { address: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", decimals: 6 },
        },
      },
    },
    privacyPools: {
      chainId: "ethereum",
      aspUrl: "https://api-dev.0xbow.io",
      relayerUrl: "https://relayer-v2-staging-149184580131.us-east1.run.app",
      swaps: false,
      yield: false,
    },
    anomaPay: { chainId: "base", network: "base-sepolia" },
    zama: { chainId: "bnb" },
    yieldVaults: [],
  },
  mainnet: {
    name: "mainnet",
    chains: {
      bnb: BNB_MAINNET,
      ethereum: {
        chain: mainnet,
        publicRpc: "https://ethereum-rpc.publicnode.com",
        tokens: {
          ETH: { address: NATIVE_TOKEN, decimals: 18 },
          USDC: { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
          USDT: { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
        },
      },
      base: {
        chain: base,
        publicRpc: "https://mainnet.base.org",
        tokens: {
          ETH: { address: NATIVE_TOKEN, decimals: 18 },
          USDC: { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
        },
      },
    },
    privacyPools: {
      chainId: "bnb",
      aspUrl: "https://api-v2.0xbow.io",
      relayerUrl: "https://relayer-v2-prod-149184580131.us-east1.run.app",
      deploymentBlock: 119401440n,
      deployment: {
        poolAddress: "0x0Eb42804BF897662aF851370eaeAdcDBEC1b97ed",
        entrypointAddress: "0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3",
        keystoreAddress: "0x6E463391c79b7e1A88eF26E0B023f9A6C9938a71",
        aspRegistryAddress: "0x259C0BEa1d783c202509BD3b2688d23b8AEf58B0",
        relaySwapsAddress: "0xd0395c08DD8eA7671a7A65bDca8E473e8E8260a8",
      },
      swaps: true,
      yield: true,
    },
    hinkal: { chainId: "bnb" },
    nearIntents: { chainId: "bnb", baseUrl: "https://1click.chaindefuser.com" },
    anomaPay: { chainId: "bnb", network: "bsc" },
    zama: { chainId: "bnb" },
    yieldVaults: [
      {
        id: "bnb-ppusdt",
        symbol: "ppUSDT",
        asset: "USDT",
        chainId: "bnb",
        share: "0x6C17bE9c864254CA4b2d36223f31AdE94B4d64c2",
        underlying: "0x55d398326f99059fF775485246999027B3197955",
        aavePool: "0x6807dc923806fE8Fd134338EABCA509979a7e0cB",
        source: "Aave v3 aBnbUSDT",
        feeBps: 2000,
      },
      {
        id: "eth-ppusdc",
        symbol: "ppUSDC",
        asset: "USDC",
        chainId: "ethereum",
        share: "0xC246aFb23482fF9596E9cee5f1f678eFe0EB1ad6",
        underlying: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
        aavePool: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2",
        source: "Aave v3 aEthUSDC",
        feeBps: 2000,
      },
      {
        id: "eth-ppusdt",
        symbol: "ppUSDT",
        asset: "USDT",
        chainId: "ethereum",
        share: "0xA4cF419558Ef36CC6FfB666195684dC963910426",
        underlying: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
        aavePool: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2",
        source: "Aave v3 aEthUSDT",
        feeBps: 2000,
      },
      {
        id: "eth-ppeth",
        symbol: "ppETH",
        asset: "ETH",
        chainId: "ethereum",
        share: "0x66051920D25af4E3596A8a46309F4D045F9D83B7",
        underlying: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
        aavePool: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2",
        source: "Aave v3 aEthWETH",
        feeBps: 2000,
      },
    ],
  },
};

export const DEFAULT_NETWORK: NetworkName = PUBLIC_ENV.NEXT_PUBLIC_NETWORK;

export const NETWORK_NAMES: NetworkName[] = ["testnet", "mainnet"];

export const ZAMA_CHAIN: ChainConfig = BNB_TESTNET;

export function getChainConfig(network: NetworkName, chainId: ChainId) {
  return NETWORKS[network].chains[chainId];
}

export function getTokenConfig(network: NetworkName, chainId: ChainId, symbol: TokenSymbol) {
  return NETWORKS[network].chains[chainId]?.tokens[symbol];
}

export function findChainConfigById(id: number) {
  return NETWORK_NAMES.flatMap((name) => Object.values(NETWORKS[name].chains)).find(
    (config) => config.chain.id === id,
  );
}
