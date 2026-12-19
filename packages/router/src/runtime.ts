import {
  type Account,
  type Address,
  type Chain,
  createPublicClient,
  createWalletClient,
  custom,
  type EIP1193Provider,
  http,
  numberToHex,
  type PublicClient,
  type Transport,
  type WalletClient,
} from "viem";

import { findChainConfigById, type NetworkConfig, NETWORKS } from "./networks";
import type { AnomaPayOptions, Fetch, RouterOptions } from "./types";

const DEFAULT_LIFI = "https://li.quest/v1";
const DEFAULT_IPFS = "https://gateway.pinata.cloud/ipfs";
const DEFAULT_ONE_CLICK = "https://1click.chaindefuser.com";
const RPC_TIMEOUT_MS = 60_000;

export type RouterRuntime = {
  network: NetworkConfig;
  cacheScope: object;
  fetch: Fetch;
  simulate: boolean;
  endpoints: {
    rpc: (chainId: number) => string;
    lifi: string;
    ipfs: string;
    oneClick: string;
    prices?: string;
  };
  anomaPay?: AnomaPayOptions;
  provider?: EIP1193Provider;
  publicClient: (chain: Chain) => PublicClient;
  walletClient: (chain: Chain, account: Address) => WalletClient<Transport, Chain, Account>;
  switchChain: (chain: Chain) => Promise<void>;
};

function trimSlash(url: string) {
  return url.replace(/\/+$/, "");
}

function publicRpc(chainId: number) {
  const config = findChainConfigById(chainId);
  if (!config) {
    throw new Error(`No RPC configured for chain ${chainId}`);
  }
  return config.publicRpc;
}

function requireProvider(provider: EIP1193Provider | undefined) {
  if (!provider) {
    throw new Error("No browser wallet found");
  }
  return provider;
}

export async function switchChain(provider: EIP1193Provider, chain: Chain) {
  const chainId = numberToHex(chain.id);
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch {
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: [...chain.rpcUrls.default.http],
          blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : undefined,
        },
      ],
    });
  }
}

export function createRuntime(options: RouterOptions): RouterRuntime {
  const fetcher: Fetch = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const endpoints = options.endpoints ?? {};
  const rpc = endpoints.rpc ?? publicRpc;
  const clients = new Map<number, PublicClient>();
  const { provider } = options;

  return {
    network: NETWORKS[options.network],
    cacheScope: {},
    fetch: fetcher,
    simulate: options.simulate ?? false,
    endpoints: {
      rpc,
      lifi: trimSlash(endpoints.lifi ?? DEFAULT_LIFI),
      ipfs: trimSlash(endpoints.ipfs ?? DEFAULT_IPFS),
      oneClick: trimSlash(
        endpoints.oneClick ?? NETWORKS.mainnet.nearIntents?.baseUrl ?? DEFAULT_ONE_CLICK,
      ),
      prices: endpoints.prices,
    },
    anomaPay: options.anomaPay,
    provider,
    publicClient(chain) {
      const cached = clients.get(chain.id);
      if (cached) {
        return cached;
      }
      const client = createPublicClient({
        chain,
        batch: { multicall: true },
        transport: http(rpc(chain.id), {
          fetchFn: fetcher,
          timeout: RPC_TIMEOUT_MS,
          batch: true,
        }),
      });
      clients.set(chain.id, client);
      return client;
    },
    walletClient(chain, account) {
      return createWalletClient({
        account,
        chain,
        transport: custom(requireProvider(provider)),
      });
    },
    switchChain(chain) {
      return switchChain(requireProvider(provider), chain);
    },
  };
}
