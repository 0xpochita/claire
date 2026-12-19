"use client";

import { useEffect, useState } from "react";
import { erc20Abi, formatUnits } from "viem";

import { NATIVE_TOKEN } from "@/config/networks";
import { useNetwork } from "@/features/network";
import { getPublicClient, useWallet } from "@/features/wallet";

import type { ChainId, TokenSymbol } from "../types";

type BalanceState = {
  key: string;
  value: number;
};

export function useTokenBalance(chainId: ChainId, symbol: TokenSymbol) {
  const network = useNetwork();
  const wallet = useWallet();
  const [state, setState] = useState<BalanceState>({ key: "", value: 0 });

  const account = wallet.account;
  const hasToken = network.chains[chainId]?.tokens[symbol] !== undefined;
  const key = account && hasToken ? `${network.name}|${chainId}|${symbol}|${account}` : "";

  useEffect(() => {
    const chainConfig = network.chains[chainId];
    const token = chainConfig?.tokens[symbol];
    if (!account || !chainConfig || !token) {
      return;
    }
    const requestKey = `${network.name}|${chainId}|${symbol}|${account}`;
    let active = true;
    const client = getPublicClient(chainConfig.chain);
    const read =
      token.address === NATIVE_TOKEN
        ? client.getBalance({ address: account })
        : client.readContract({
            address: token.address,
            abi: erc20Abi,
            functionName: "balanceOf",
            args: [account],
          });
    read
      .then((raw) => {
        if (active) {
          setState({ key: requestKey, value: Number(formatUnits(raw, token.decimals)) });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [network, chainId, symbol, account]);

  return state.key === key ? state.value : 0;
}
