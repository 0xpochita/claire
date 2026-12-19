import { createRouter, type NetworkName, type Router } from "@claire/router";
import type { EIP1193Provider } from "viem";

import { PUBLIC_ENV } from "@/config/env";
import { routedFetch } from "@/features/network";
import { getProvider } from "@/features/wallet";

type Entry = { provider: EIP1193Provider | undefined; router: Router };

const routers = new Map<string, Entry>();

function build(network: NetworkName, simulate: boolean, provider: EIP1193Provider | undefined) {
  const origin = window.location.origin;
  return createRouter({
    network,
    provider,
    simulate,
    fetch: routedFetch,
    endpoints: {
      rpc: (chainId) => `${origin}/api/rpc/${chainId}`,
      lifi: `${origin}/api/lifi`,
      ipfs: `${origin}/api/ipfs`,
      oneClick: `${origin}/api/one-click`,
      prices: `${origin}/api/prices`,
    },
    anomaPay: {
      backendUrl: PUBLIC_ENV.NEXT_PUBLIC_ANOMA_BACKEND_URL,
      indexerUrl: PUBLIC_ENV.NEXT_PUBLIC_ANOMA_INDEXER_URL,
      envioUrl: PUBLIC_ENV.NEXT_PUBLIC_ANOMA_ENVIO_URL,
    },
  });
}

export function getRouter(network: NetworkName, simulate: boolean) {
  const key = `${network}:${simulate}`;
  const provider = getProvider();
  const cached = routers.get(key);
  if (cached && cached.provider === provider) {
    return cached.router;
  }
  const router = build(network, simulate, provider);
  routers.set(key, { provider, router });
  return router;
}
