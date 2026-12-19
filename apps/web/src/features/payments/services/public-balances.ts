import { type Address, erc20Abi, formatUnits } from "viem";

import {
  type ChainId,
  NATIVE_TOKEN,
  type NetworkConfig,
  type TokenSymbol,
} from "@/config/networks";
import { getPublicClient } from "@/features/wallet";

export type PublicBalance = {
  chainId: ChainId;
  token: TokenSymbol;
  amount: number;
};

async function readChain(network: NetworkConfig, chainId: ChainId, account: Address) {
  const config = network.chains[chainId];
  if (!config) {
    return [];
  }
  const client = getPublicClient(config.chain);
  const entries = Object.entries(config.tokens) as [
    TokenSymbol,
    { address: Address; decimals: number },
  ][];
  const amounts = await Promise.all(
    entries.map(([, token]) =>
      token.address === NATIVE_TOKEN
        ? client.getBalance({ address: account })
        : client.readContract({
            address: token.address,
            abi: erc20Abi,
            functionName: "balanceOf",
            args: [account],
          }),
    ),
  );
  return entries.map(([symbol, token], index) => ({
    chainId,
    token: symbol,
    amount: Number(formatUnits(amounts[index] ?? 0n, token.decimals)),
  }));
}

export async function readPublicBalances(network: NetworkConfig, account: Address) {
  const chainIds = Object.keys(network.chains) as ChainId[];
  const results = await Promise.allSettled(
    chainIds.map((chainId) => readChain(network, chainId, account)),
  );
  return results.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
}
