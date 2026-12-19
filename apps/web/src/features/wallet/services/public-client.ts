import { type Chain, createPublicClient, http, type PublicClient } from "viem";

import { routedFetch } from "@/features/network";

const clients = new Map<number, PublicClient>();

export function getPublicClient(chain: Chain): PublicClient {
  const cached = clients.get(chain.id);
  if (cached) {
    return cached;
  }
  const client = createPublicClient({
    chain,
    batch: { multicall: true },
    transport: http(`${window.location.origin}/api/rpc/${chain.id}`, {
      fetchFn: routedFetch,
      timeout: 60_000,
      batch: true,
    }),
  });
  clients.set(chain.id, client);
  return client;
}
