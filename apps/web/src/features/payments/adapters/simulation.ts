import { type Address, type Chain, erc20Abi, formatUnits, type Hex, keccak256, toHex } from "viem";

import { NATIVE_TOKEN, type TokenConfig } from "@/config/networks";
import { getPublicClient } from "@/features/wallet";

export type SimulatedCall = {
  label: string;
  to: Address;
  data?: Hex;
  value?: bigint;
};

export class SimulationError extends Error {}

export async function requireBalance(
  chain: Chain,
  account: Address,
  token: TokenConfig,
  amount: bigint,
  symbol: string,
) {
  const client = getPublicClient(chain);
  const balance =
    token.address === NATIVE_TOKEN
      ? await client.getBalance({ address: account })
      : await client.readContract({
          address: token.address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [account],
        });
  if (balance < amount) {
    throw new SimulationError(
      `Insufficient ${symbol}: ${formatUnits(balance, token.decimals)} available, ${formatUnits(amount, token.decimals)} needed`,
    );
  }
  return `${symbol} balance covers ${formatUnits(amount, token.decimals)}`;
}

export async function simulateTransactions(chain: Chain, account: Address, calls: SimulatedCall[]) {
  const client = getPublicClient(chain);
  const { results } = await client.simulateCalls({
    account,
    calls: calls.map(({ to, data, value }) => ({ to, data, value })),
  });
  return results.map((result, index) => {
    const label = calls[index]?.label ?? `Call ${index + 1}`;
    if (result.status !== "success") {
      throw new SimulationError(
        `${label} would revert: ${result.error?.message.split("\n")[0] ?? "unknown reason"}`,
      );
    }
    return `${label} succeeds using ${result.gasUsed} gas`;
  });
}

export function simulatedTxHash(seed: string): Hex {
  return keccak256(toHex(`claire-simulation:${seed}:${Date.now()}`));
}
