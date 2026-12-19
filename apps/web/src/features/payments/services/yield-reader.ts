import { encodeFunctionData, formatUnits, type Hex, hexToBigInt, parseAbi, slice } from "viem";

import type { NetworkConfig, YieldVaultConfig } from "@/config/networks";
import { getPublicClient } from "@/features/wallet";

const RAY = 1e27;
const SECONDS_PER_YEAR = 31_536_000;
const POOL_ABI = parseAbi(["function getReserveData(address asset)"]);
const SHARE_ABI = parseAbi(["function totalAssets() view returns (uint256)"]);

export type LiveVault = {
  config: YieldVaultConfig;
  apy: number;
  netApy: number;
  tvl: number;
};

function liquidityRate(data: Hex) {
  return Number(hexToBigInt(slice(data, 64, 96))) / RAY;
}

async function readVault(network: NetworkConfig, vault: YieldVaultConfig): Promise<LiveVault> {
  const chainConfig = network.chains[vault.chainId];
  const decimals = chainConfig?.tokens[vault.asset]?.decimals;
  if (!chainConfig || decimals === undefined) {
    throw new Error(`Missing chain config for ${vault.id}`);
  }
  const client = getPublicClient(chainConfig.chain);
  const [reserve, assets] = await Promise.all([
    client.call({
      to: vault.aavePool,
      data: encodeFunctionData({
        abi: POOL_ABI,
        functionName: "getReserveData",
        args: [vault.underlying],
      }),
    }),
    client.readContract({ address: vault.share, abi: SHARE_ABI, functionName: "totalAssets" }),
  ]);
  const rate = reserve.data ? liquidityRate(reserve.data) : 0;
  const apy = ((1 + rate / SECONDS_PER_YEAR) ** SECONDS_PER_YEAR - 1) * 100;
  return {
    config: vault,
    apy,
    netApy: apy * (1 - vault.feeBps / 10000),
    tvl: Number(formatUnits(assets, decimals)),
  };
}

export async function readVaults(network: NetworkConfig) {
  const results = await Promise.allSettled(
    network.yieldVaults.map((vault) => readVault(network, vault)),
  );
  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}
